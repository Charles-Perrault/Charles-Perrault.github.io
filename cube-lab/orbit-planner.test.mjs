import assert from 'node:assert/strict';
import test from 'node:test';
import { Cube, parseMoves, scrambleMoves } from './cube.mjs';
import { OrbitTurns } from './orbit-turns.mjs';
import { PackedTurns } from './packed-turns.mjs';

test('efficient worker streams snapshot solutions that replay with random access', async () => {
  let messages;
  globalThis.self = {
    postMessage(message, transfer = []) {
      messages.push(structuredClone(message, { transfer }));
    },
  };
  await import('./solver-worker.mjs');
  let seed = 1;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  for (const size of [4, 5, 8, 9, 61, 96]) {
    const cube = new Cube(size);
    for (const move of [...parseMoves('x y R', size), ...scrambleMoves(size, random, size * 3)]) cube.apply(move);
    const snapshot = cube.clone();
    messages = [];
    await self.onmessage({ data: { size, faces: snapshot.faces, orientations: snapshot.orientations, center: 'blind', efficient: true } });
    assert.deepEqual(snapshot.faces, cube.faces);
    assert.deepEqual(snapshot.orientations, cube.orientations);
    assert.deepEqual(messages.at(-1), { streamEnd: true });
    const opening = new PackedTurns();
    const batches = messages.flatMap(message => {
      if (message.batch) opening.appendWords(message.batch);
      return message.orbitBatch ? [message.orbitBatch] : [];
    });
    assert.ok(batches.length >= (size >= 61 ? 2 : 1));
    const moves = new OrbitTurns(size - 1, opening);
    for (const batch of batches) moves.append(batch);
    const shortcut = snapshot.clone();
    let fastTurns = 0;
    for (let i = 0; i < moves.length;) {
      const shot = moves.applyShot(shortcut, undefined, i, 1, Number.MAX_SAFE_INTEGER);
      if (!shot) {
        const move = moves.at(i++);
        cube.apply(move);
        shortcut.apply(move);
        continue;
      }
      fastTurns += shot;
      const end = i + shot;
      while (i < end) cube.apply(moves.at(i++));
    }
    assert.ok(fastTurns > 0);
    assert.ok(shortcut.isSolved(), `Order ${size} shortcut replay`);
    assert.ok(cube.isSolved(), `Order ${size} replay`);
    for (let cursor = moves.length; cursor > 0;) {
      const shot = Math.max(0, moves.applyShot(shortcut, undefined, cursor, -1, 20));
      const end = cursor - (shot || 1);
      while (cursor > end) {
        const move = moves.at(--cursor);
        const reverse = { ...move, turns: move.turns === 2 ? 2 : -move.turns };
        cube.apply(reverse);
        if (!shot) shortcut.apply(reverse);
      }
    }
    for (let face = 0; face < 6; face++) for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
      assert.equal(cube.stickerAt(face, row, col), snapshot.stickerAt(face, row, col));
      assert.equal(shortcut.stickerAt(face, row, col), snapshot.stickerAt(face, row, col));
    }
  }
});
