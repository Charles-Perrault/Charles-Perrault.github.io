import assert from 'node:assert/strict';
import test from 'node:test';
import { Cube } from './cube.mjs';
import { PackedTurns, TurnTape } from './packed-turns.mjs';
import { CubeRenderer } from './renderer.mjs';

test('sparse uploads preserve all sticker bytes across distant slices and face rotations', () => {
  const n = 96, cube = new Cube(n);
  const renderer = Object.create(CubeRenderer.prototype);
  const textures = cube.faces.map(face => face.slice());
  let bound, stride = 0, uploaded = 0;
  Object.assign(renderer, {
    uploadedCube: cube, uploadedSize: n, uploadedRevision: cube.revision,
    dirtyPatches: new Int32Array(96), dirtySpans: new Int32Array(24), dirtyStrips: Array.from({ length: 12 }, () => new Uint8Array(n)),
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

  uploaded = 0;
  const slots = [[0, 15, 20], [1, 40, 45], [3, 65, 70]];
  renderer.recordCenterCycle(cube, slots);
  cube.cycleCenterStickers(slots);
  renderer.upload(cube);
  assert.deepEqual(textures, cube.faces);
  assert.equal(uploaded, 3);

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

test('turn tape joins forward spans and appends exact inverse spans', () => {
  const opening = new PackedTurns();
  opening.append({ axis: 0, layer: 7, turns: 1 });
  const plan = [
    { axis: 1, layer: 8, turns: -1 },
    { axis: 2, layer: 9, turns: 2 },
  ];
  const history = new TurnTape(opening);
  history.appendSpan(plan, 0, 1, 1);
  history.appendSpan(plan, 1, 1, 1);
  history.appendSpan(plan, 1, 2, -1);
  history.append({ axis: 2, layer: 3, turns: 1 });
  assert.deepEqual([...history], [
    opening.at(0), ...plan, plan[1], { ...plan[0], turns: 1 }, { axis: 2, layer: 3, turns: 1 },
  ]);
  assert.equal(history.parts.length, 4);
});
