import assert from 'node:assert/strict';
import { Cube, parseMoves } from '../cube.mjs';
import { createPieces, cuts, isOuterTurn, isSolved, projectPieces, turnPieces } from './model.mjs';
import { solveMirror } from './solver.mjs';

const positioned = createPieces();
const canonical = structuredClone(positioned);
const apply = (pieces, move) => turnPieces(pieces, move.axis, move.layer, move.turns);
assert.ok(isSolved(projectPieces(positioned)));
assert.throws(() => turnPieces(positioned, 1, 1, 1), /outer face turns/);
const EPS = 1e-10;
const outerWidths = [];
for (const [lo, innerLo, innerHi, hi] of cuts) {
  assert.ok(Math.abs(hi - lo - 2) < EPS, 'the assembled puzzle remains a cube');
  assert.equal(innerLo, -1/3);
  assert.equal(innerHi, 1/3);
  outerWidths.push(innerLo - lo, hi - innerHi);
}
assert.equal(new Set(outerWidths).size, 6, 'the outer widths distinguish the six face directions');
assert.ok(Math.min(...outerWidths) > .17, 'keep the thinnest layer usable');
assert.ok(Math.max(...outerWidths) / Math.min(...outerWidths) > 6, 'thick versus thin must stand out');

function assertCutClearance(pieces) {
  for (const {cell, faces} of pieces) for (const {points} of faces) for (const point of points) {
    for (const [axis, layer] of cell.entries()) {
      if (layer > 0) assert.ok(point[axis] > cuts[axis][layer]);
      if (layer < 2) assert.ok(point[axis] < cuts[axis][layer + 1]);
    }
  }
}
assertCutClearance(positioned);
const moves = parseMoves("U L' B2 R D2 F R' D L2 F' B", 3);
const oracle = new Cube(3);
for (const move of moves) {
  apply(positioned, move);
  oracle.apply(move);
  assertCutClearance(positioned);
  const projected = projectPieces(positioned);
  assert.deepEqual(projected.faces, oracle.faces);
  assert.deepEqual(projected.orientations, oracle.orientations);
}

const centerOnly = createPieces();
for (const move of parseMoves(Array(5).fill("R U R' U").join(' '), 3)) apply(centerOnly, move);
assert.ok(projectPieces(centerOnly).isSolved(), 'ordinary colors overlook this geometric center twist');
assert.ok(isSolved(projectPieces(centerOnly)), 'unmarked square center spin does not change the shape');

async function testReplay(pieces) {
  const snapshot = projectPieces(pieces);
  const before = structuredClone(pieces);
  const solution = await solveMirror(snapshot);
  assert.deepEqual(pieces, before);
  assert.ok(solution.every(isOuterTurn));
  for (const move of solution) apply(pieces, move);
  assert.ok(isSolved(projectPieces(pieces)));
  // Check all physical vertex coordinates and orientations; do not just check sticker colors.
  const normalize = value => value.map(({cell, faces}) => ({
    cell: cell.join(','),
    faces: faces.map(({points, homeFace}) => [homeFace, ...points.map(point => point.join(',')).sort()].join(':')).sort(),
  }));
  assert.deepEqual(normalize(pieces), normalize(canonical));
}
await testReplay(centerOnly);
for (let seed = 1; seed <= 30; seed++) {
  let random = seed;
  const next = () => (random = (Math.imul(random, 1664525) + 1013904223) >>> 0);
  const pieces = createPieces();
  for (let i = 0; i < seed * 2; i++) {
    const axis = next() % 3, layer = next() >>> 30 < 2 ? 0 : 2;
    turnPieces(pieces, axis, layer, [-1, 1, 2][next() % 3]);
  }
  assertCutClearance(pieces);
  await testReplay(pieces);
}
console.log('Mirror Cube projection matches Cube Lab moves; 31 exact geometric replays solved.');
