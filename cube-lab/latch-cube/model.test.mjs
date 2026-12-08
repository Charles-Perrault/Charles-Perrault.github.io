import test from 'node:test';
import assert from 'node:assert/strict';
import { applyQuarter, arrowAt, arrowKey, arrowMask, faceNames, home, isSolved, legalQuarters,
  routeArrows, scramble, undoQuarter } from './model.mjs';
import { Cube, parseMoves } from '../cube.mjs';

test('the production 6H layout has two opposite marked edge stickers per face', () => {
  assert.equal(faceNames, 'URFDLB');
  for (let f = 0; f < 6; f++) {
    const found = [...Array(9).keys()].filter(i => arrowAt(home(), f, i));
    assert.deepEqual(found, f % 3 === 2 ? [1, 7] : [3, 5]);
    assert.equal(arrowMask(home(), f), f < 3 ? 1 : 2);
  }
});

test('one-way turns do not permit an inverse quarter but do allow three forward quarters', () => {
  const s = applyQuarter(home(), 0, 1);
  assert.throws(() => applyQuarter(s, 0, -1), /latched/);
  const undo = undoQuarter(s, 0, 1);
  assert.deepEqual(undo, [1, 1, 1]);
  assert.ok(isSolved(undo.reduce((p, sign) => applyQuarter(p, 0, sign), s)));
});

test('legal scramble contains locked and two-way faces, not merely restriction by home face', () => {
  const rng = seeded(517);
  let state = home(), saw = new Set();
  for (const { face, direction } of scramble(state, 70, rng)) {
    state = applyQuarter(state, face, direction);
    for (let f = 0; f < 6; f++) saw.add(arrowMask(state, f));
  }
  assert.deepEqual([...saw].sort(), [0, 1, 2, 3]);
});

test('turns match Cube Lab’s conventional clockwise sticker moves', () => {
  let s = home();
  const cube = new Cube(3, Array.from({length: 6}, (_, f) => Uint8Array.from({length: 9}, (_, i) => f * 9 + i)));
  for (const { face, direction } of scramble(s, 70, seeded(1))) {
    s = applyQuarter(s, face, direction);
    cube.apply(parseMoves(faceNames[face] + (direction < 0 ? "'" : ''), 3)[0]);
  }
  assert.deepEqual([...s], [...Array(54).keys()].map(i => cube.stickerAt(Math.floor(i / 9), Math.floor(i % 9 / 3), i % 3)));
});

test('the exact arrow table reaches 1,886,816 layouts and routes serialized scrambles back to 6H', () => {
  const target = arrowKey(home());
  for (let seed = 0; seed < 16; seed++) {
    let s = home();
    for (const m of scramble(s, 90, seeded(seed))) s = applyQuarter(s, m.face, m.direction);
    s = Uint8Array.from(JSON.parse(JSON.stringify([...s])));
    const { moves, reached } = routeArrows(s);
    assert.equal(reached, 1886816);
    for (const m of moves) {
      assert.ok(legalQuarters(s).some(n => n.face === m.face && n.direction === m.direction));
      s = applyQuarter(s, m.face, m.direction);
    }
    assert.equal(arrowKey(s), target);
  }
});

function seeded(seed) {
  let s = seed;
  return () => ((s = Math.imul(1664525,s) + 1013904223 >>> 0) / 2 ** 32);
}
