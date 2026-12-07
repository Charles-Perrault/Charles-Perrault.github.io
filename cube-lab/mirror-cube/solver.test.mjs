import assert from 'node:assert/strict';
import { Cube, parseMoves } from '../cube.mjs';
import { createPieces, isOuterTurn, isSolved, projectPieces, turnPieces } from './model.mjs';
import { solveMirror } from './solver.mjs';

const positioned = createPieces();
const canonical = structuredClone(positioned);
const apply = (pieces, move) => turnPieces(pieces, move.axis, move.layer, move.turns);
assert.ok(isSolved(projectPieces(positioned)));
assert.throws(() => turnPieces(positioned, 1, 1, 1), /outer face turns/);
const moves = parseMoves("U L' B2 R D2 F R' D L2 F' B", 3);
const oracle = new Cube(3);
for (const move of moves) {
  apply(positioned, move);
  oracle.apply(move);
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
  await testReplay(pieces);
}
console.log('Mirror Cube projection matches Cube Lab moves; 31 exact geometric replays solved.');
