import assert from 'node:assert/strict';
import test from 'node:test';
import {solutionFrame} from './solution-playback.mjs';
import {scramblePlayback} from '../reverse-scramble.mjs';

test('the playback limits are the same at the start, middle, and end', () => {
  for (const cursor of [0, 10, 60_000, 119_999]) {
    assert.deepEqual(solutionFrame({cursor, total:120_000, direction:1, rate:1_000_000}),
      {rate:24, maxMoves:1, maxCredit:1});
  }
  assert.deepEqual(solutionFrame({direction:-1, rate:-10}), {rate:-10, maxMoves:1, maxCredit:1});
});

test('each packed turn gets its own committed render, even with slow callbacks', () => {
  let id = 0, clock = 1, ticks = 0;
  const callbacks = new Map(), applied = [], rendered = [];
  globalThis.window = {addEventListener() {}};
  globalThis.requestAnimationFrame = cb => (callbacks.set(++id, cb), id);
  globalThis.cancelAnimationFrame = id => callbacks.delete(id);
  const tape = scramblePlayback({
    apply(move) {applied.push([ticks, move]);},
    invert: move => move,
    render: () => rendered.push([ticks, tape.cursor]),
    speed: () => 1_000_000,
    framePolicy: solutionFrame,
  });
  const turns = Uint32Array.from({length:1_000}, (_, i) => i);
  const frame = () => {
    const [id, tick] = callbacks.entries().next().value;
    callbacks.delete(id);
    clock += ++ticks % 2 ? 100 : 300;
    tick(clock);
  };
  tape.start(turns, false, true);
  while (callbacks.size && ticks < 1_050) frame();
  assert.deepEqual(applied.map(([,move]) => move), [...turns]);
  assert.equal(new Set(applied.map(([tick]) => tick)).size, turns.length);
  assert.deepEqual(rendered, applied.map(([tick,move]) => [tick,move+1]));

  tape.start(turns, false, true);
  frame();
  frame();
  const count = applied.length;
  tape.stop();
  assert.equal(callbacks.size, 0);
  assert.equal(applied.length, count);

  rendered.length = 0;
  tape.start(turns, true);
  assert.equal(callbacks.size, 0);
  assert.deepEqual(rendered, [[ticks, turns.length]]);
});
