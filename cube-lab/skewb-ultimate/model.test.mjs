import assert from 'node:assert/strict';
import test from 'node:test';
import { axes, stickers, pieces, home, apply } from './model.mjs';

test('dodecahedral skewb has eight corner pieces and six orientable centers', () => {
  assert.equal(axes.length, 4);
  assert.equal(stickers.length, 48);
  assert.equal(pieces.filter(piece => piece.length === 3).length, 8);
  assert.equal(pieces.filter(piece => piece.length === 4).length, 6);
  for (const piece of pieces) assert.equal(new Set(piece.map(i => home[i])).size, piece.length);
});

test('each facelet move is a bijective 120-degree half turn', () => {
  const labels = Uint8Array.from(home, (_, i) => i);
  for (let axis = 0; axis < 4; axis++) {
    const after = apply(labels, axis, 1);
    assert.equal(new Set(after).size, labels.length);
    assert.equal(after.filter((v, i) => v !== i).length, 24);
    assert.deepEqual(apply(after, axis, -1), labels);
    assert.deepEqual(apply(apply(after, axis, 1), axis, 1), labels);
  }
});
