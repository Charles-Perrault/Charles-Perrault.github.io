import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fisher, axis } from './fisher-axis.mjs';

const epsilon = 1e-8;
const oneThird = 1 / 3;
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const cross = ([a, b, c], [x, y, z]) => [b*z - c*y, c*x - a*z, a*y - b*x];
const near = (a, b) => Math.abs(a - b) < epsilon;
const equalPoint = (a, b) => a.every((v, i) => near(v, b[i]));

function cardinal(index, sign) {
  return [0, 1, 2].map(i => i === index ? sign : 0);
}

// Independent plane-intersection oracle: enumerate vertices rather than
// sharing the display engine's polygon clipper.
function polytopeVertices(planes) {
  const vertices = [];
  for (let i = 0; i < planes.length; i++) for (let j = i + 1; j < planes.length; j++) {
    for (let k = j + 1; k < planes.length; k++) {
      const [a, b, c] = [planes[i], planes[j], planes[k]];
      const [bc, ca, ab] = [cross(b.normal, c.normal), cross(c.normal, a.normal), cross(a.normal, b.normal)];
      const determinant = dot(a.normal, bc);
      if (Math.abs(determinant) < epsilon) continue;
      const point = bc.map((v, l) => (a.offset*v + b.offset*ca[l] + c.offset*ab[l]) / determinant);
      if (planes.every(p => dot(p.normal, point) <= p.offset + epsilon) &&
          !vertices.some(v => equalPoint(v, point))) vertices.push(point);
    }
  }
  return vertices;
}

function occupiedSlots(shell) {
  const pieces = [];
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
    const cell = [x, y, z];
    if (cell.every(v => v === 0)) continue;
    const slabs = cell.flatMap((index, i) => [
      ...(index <= 0 ? [{normal: cardinal(i, 1), offset: index === 0 ? oneThird : -oneThird}] : []),
      ...(index >= 0 ? [{normal: cardinal(i, -1), offset: index === 0 ? oneThird : -oneThird}] : []),
    ]);
    pieces.push({ cell, vertices: polytopeVertices([...shell, ...slabs]) });
  }
  return pieces;
}

function rotate(point, index, sign) {
  const result = point.slice();
  const first = (index + 1) % 3;
  const second = (index + 2) % 3;
  result[first] = -point[second] * sign;
  result[second] = point[first] * sign;
  return result;
}

function turn(pieces, index, layer, sign) {
  return pieces.map(piece => piece.cell[index] !== layer ? piece : {
    cell: rotate(piece.cell, index, sign),
    vertices: piece.vertices.map(vertex => rotate(vertex, index, sign)),
  });
}

function verifySlots(pieces) {
  assert.equal(new Set(pieces.map(({cell}) => cell.join(','))).size, 26, 'one rigid cubie per non-core slot');
  for (const {cell, vertices} of pieces) {
    assert.ok(vertices.length >= 4, 'no missing piece');
    for (const point of vertices) for (const [i, layer] of cell.entries()) {
      if (layer >= 0) assert.ok(point[i] >= (layer === 0 ? -oneThird : oneThird) - epsilon);
      if (layer <= 0) assert.ok(point[i] <= (layer === 0 ? oneThird : -oneThird) + epsilon);
    }
  }
}

function exteriorPolygons(shell, pieces) {
  return shell.map(plane => pieces.map(({vertices}) =>
    vertices.filter(v => near(dot(v, plane.normal), plane.offset)).length,
  ).filter(n => n >= 3).sort((a, b) => a - b));
}

for (const variant of [fisher, axis]) test(variant.name + ': cubical home and collision-free 3×3 turns', () => {
  const {shell} = variant;
  assert.equal(shell.length, 6);
  const corners = polytopeVertices(shell);
  assert.equal(corners.length, 8);
  for (const a of corners) {
    const distances = corners.filter(b => b !== a).map(b => Math.hypot(...b.map((v, i) => v - a[i])));
    assert.equal(distances.filter(d => near(d, 2)).length, 3, 'each corner has three unit-cube edges');
    assert.equal(distances.filter(d => near(d, 2 * Math.SQRT2)).length, 3);
    assert.equal(distances.filter(d => near(d, 2 * Math.sqrt(3))).length, 1);
  }

  const home = occupiedSlots(shell);
  verifySlots(home);
  const patterns = exteriorPolygons(shell, home);
  if (variant === fisher) {
    const horizontal = [3, 3, 3, 3, 4, 5, 5, 5, 5];
    const side = [4, 4, 4, 4, 4, 4, 4, 4, 4];
    assert.deepEqual(patterns, [side, side, horizontal, horizontal, side, side]);
  } else {
    assert.ok(patterns.every(p => p.includes(3)), 'the real Axis cut has triangles on all six sides');
    assert.ok(patterns.every(p => p.join(',') === patterns[0].join(',')), 'the Axis pattern is the same on every side');
  }

  let pieces = home;
  const word = [];
  let seed = 2153;
  for (let i = 0; i < 84; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const index = seed % 3, layer = seed & 8 ? 1 : -1, sign = seed & 64 ? 1 : -1;
    word.push([index, layer, sign]);
    pieces = turn(pieces, index, layer, sign);
    verifySlots(pieces);
  }
  assert.ok(pieces.some(({vertices}) => vertices.some(p =>
    shell.some(plane => dot(plane.normal, p) > plane.offset + epsilon),
  )), 'scrambled pieces protrude past the home shell');
  for (const [index, layer, sign] of word.reverse()) pieces = turn(pieces, index, layer, -sign);
  for (const [i, piece] of pieces.entries()) {
    assert.ok(equalPoint(piece.cell, home[i].cell));
    assert.ok(piece.vertices.every((p, j) => equalPoint(p, home[i].vertices[j])));
  }
});
