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
    for (let i = 0; i < moves.length; i++) cube.apply(moves.at(i));
    assert.ok(cube.isSolved(), `Order ${size} replay`);
    for (let i = moves.length - 1; i >= 0; i--) {
      const move = moves.at(i);
      cube.apply({ ...move, turns: move.turns === 2 ? 2 : -move.turns });
    }
    for (let face = 0; face < 6; face++) for (let row = 0; row < size; row++) for (let col = 0; col < size; col++) {
      assert.equal(cube.stickerAt(face, row, col), snapshot.stickerAt(face, row, col));
    }
  }
});
