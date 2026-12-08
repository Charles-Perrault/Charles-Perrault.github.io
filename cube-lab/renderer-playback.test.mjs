import assert from 'node:assert/strict';
import test from 'node:test';
import { Cube } from './cube.mjs';
import { PackedTurns } from './packed-turns.mjs';
import { CubeRenderer } from './renderer.mjs';

test('sparse uploads preserve all sticker bytes across distant slices and face rotations', () => {
  const n = 96, cube = new Cube(n);
  const renderer = Object.create(CubeRenderer.prototype);
  const textures = cube.faces.map(face => face.slice());
  let bound, stride = 0, uploaded = 0;
  Object.assign(renderer, {
    uploadedCube: cube, uploadedSize: n, uploadedRevision: cube.revision,
    dirtySpans: new Int32Array(24), dirtyStrips: Array.from({ length: 12 }, () => new Uint8Array(n)),
    textures,
    gl: {
      activeTexture() {},
      bindTexture(_target, data) { bound = data; },
      pixelStorei(_name, length) { stride = length; },
      texSubImage2D(_target, _level, x, y, width, height, _format, _type, source, offset = 0) {
        uploaded += width * height;
        for (let row = 0; row < height; row++) {
          const start = offset + row * (stride || width);
          bound.set(source.subarray(start, start + width), (y + row) * n + x);
        }
      },
    },
  });
  const record = move => {
    renderer.recordTurn(cube, move);
    cube.apply(move);
  };

  record({ axis: 0, layer: 0, turns: 1 });
  for (let i = 0; i < 20; i++) record({ axis: i % 3, layer: (37 * i + 1) % n, turns: i % 2 ? -1 : 2 });
  renderer.upload(cube);
  assert.deepEqual(textures, cube.faces);
  assert.ok(uploaded <= 21 * 4 * n);
  assert.equal(stride, 0);

  record({ axis: 2, layer: 0, endLayer: n - 1, turns: -1 });
  renderer.upload(cube);
  assert.deepEqual(textures, cube.faces);
  cube.reset(); // Untagged writes trigger a full refresh.
  renderer.upload(cube);
  assert.deepEqual(textures, cube.faces);
});

test('playback history preserves same-layer turns and their inverse boundaries', () => {
  const history = new PackedTurns();
  const turn = { axis: 0, layer: 25, turns: 1 };
  const inverse = { ...turn, turns: -1 };
  history.appendExact(turn);
  history.appendExact(turn);
  history.appendExact(inverse);
  assert.deepEqual([...history], [turn, turn, inverse]);
});
