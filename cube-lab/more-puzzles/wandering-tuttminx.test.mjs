import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { spatialPuzzle } from './model.mjs';
import solids from './solids.mjs';
const build = async () => {
  const url = new URL('./wandering-tuttminx.mjs', import.meta.url);
  assert.ok(fs.existsSync(url), 'missing Wandering gear model');
  return (await import(url)).wanderingTuttminx();
};

test('32 shell turns and 32 independent centers follow the photo witnesses', async () => {
  const p = await build();
  const f = p.moves.find(x => x.order === 5), h = p.moves.find(x => x.order === 3);
  assert.equal(p.moves.length, 64);
  for (const row of p.neighbors) assert.ok(row.length >= 5 && row.length <= 6);
  p.turn(f, 1);
  assert.equal(p.gearPhases[f.face], 2);
  assert.equal(p.gearPhases[p.neighbors[f.face][0]], 10);
  p.turn(f, -1);
  p.turn(h, 1);
  assert.equal(p.gearPhases[h.face], 4);
  for (const i of p.neighbors[h.face]) {
    assert.equal(p.gearPhases[i], p.gearTeeth[i] === 10 ? 4 : 8);
  }
  p.reset();
  const gear = p.moves.find(x => x.gear && x.face === f.face);
  p.turn(gear, 1);
  assert.deepEqual(p.state, p.home);
  assert.equal(p.isSolved(), false);
  assert.equal(p.gearPhases.filter(Boolean).length, 1);
  p.turn(gear, -1);
  assert.equal(p.isSolved(), true);
});

test('shell sticker permutation matches native Tuttminx and both directions reverse 1000 mixed turns', async () => {
  const p = await build(), native = spatialPuzzle('tuttminx', 2);
  const baseline = p.snapshot(), entries = [];
  let seed = 3842380;
  for (let j = 0; j < 1000; j++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const move = p.moves[(seed >>> 16) % p.moves.length], d = seed >>> 31 ? 1 : -1;
    entries.push([move, d]); p.turn(move, d);
    if (!move.gear) native.turn(native.moves[move.face], d);
    assert.deepEqual(p.state.slice(0, native.state.length), native.state);
  }
  assert.equal(p.isSolved(), false);
  assert.ok(p.gearPhases.some(Boolean));
  for (const [move, d] of entries.reverse()) p.turn(move, -d);
  assert.deepEqual(p.snapshot(), baseline);
});

test('all 60 radial pegs are anchored at true vertices and move with the right shells', async () => {
  const p = await build(), faces = solids.tuttminx, pegs = p.stickers.filter(t => t.peg);
  const vertices = faces.flatMap(([, , verts]) => verts);
  const radius = Math.max(...vertices.map(v => Math.hypot(...v)));
  const norm = v => v.map(x => x / radius);
  const key = v => v.map(x => Math.round(x * 1e7)).join(',');
  const at = new Set(vertices.map(v => key(norm(v))));
  const byFace = faces.map(([, , v]) => new Set(v.map(x => key(norm(x)))));
  const centroid = points => points.reduce((a, v) => a.map((x, i) => x + v[i] / points.length), [0,0,0]);
  const near = (a,b) => Math.hypot(...a.map((x,i) => x-b[i])) < 1e-8;
  assert.equal(at.size,60);
  assert.equal(pegs.length,60);
  const seen = new Set();
  for (const t of pegs) {
    const base = centroid(t.peg.shaft[0]), tip = centroid(t.peg.shaft[1]);
    const k = key(base);
    assert.ok(at.has(k),'shaft must start at a three-face junction');
    assert.ok(!seen.has(k),'exactly one stem per vertex'); seen.add(k);
    assert.ok(near(tip,base.map(x => 1.104*x)),'stem points radially out');
    assert.equal(t.peg.teeth.length,3);
    for (const [foot, top] of t.peg.teeth) {
      assert.equal(foot.length,top.length);
      assert.ok(Math.hypot(...centroid(top).map((x,i)=>x-centroid(foot)[i])) > .035);
    }
    for (const m of p.moves.filter(m => !m.gear)) {
      assert.equal(p.affected(t,m),byFace[m.face].has(k),'shared peg follows all three incident layers');
      assert.ok(at.has(key(p.transformFor(t,m,1)(base))), 'full turn lands on a physical vertex');
    }
  }
});

test('each center has a closed, raised pointer mesh and one raised mark per neighbor', async () => {
  const p = await build();
  const gears = p.stickers.filter(t => t.pointerMesh);
  assert.equal(gears.length, 32, 'one solid gear outline per center, not a flat decal');
  for (const t of gears) {
    const {top, bottom, walls} = t.pointerMesh;
    const n = p.gearTeeth[t.face];
    assert.equal(top.length, 8 * n, 'each tooth has its molded outline');
    assert.equal(bottom.length, top.length);
    assert.equal(walls.length, 2 * top.length, 'both the vertical wall and bevel are closed');
    assert.ok(top.every((v,i) => v.reduce((s,x,k) => s+(x-bottom[i][k])*t.normal[k],0) > .06));
    const marks = p.stickers.filter(s => s.face === t.face && s.pointerMark);
    assert.equal(marks.length,n/2);
    const projection = point => point.reduce((sum, value, axis) => sum + value * t.normal[axis], 0);
    const shell = p.stickers.find(s => s.face === t.face && !s.rotor);
    const drum = p.stickers.find(s => s.face === t.face && s.drum);
    assert.ok(projection(top[0]) - projection(shell.center) > .06);
    assert.ok(projection(drum.center) > projection(top[0]));
    for (const mark of marks) {
      assert.equal(mark.polygon.length, n === 12 ? 3 : 8);
      for (const point of mark.polygon) {
        assert.ok(Math.abs(projection(point) - projection(top[0]) - .0005) < 1e-8);
      }
      if (n === 12) {
        const radius = point => Math.hypot(...point.map((value, axis) => value - projection(point) * t.normal[axis]));
        const [left, tip, right] = mark.polygon;
        assert.ok(Math.abs(radius(left) - radius(right)) < 1e-8);
        assert.ok(radius(tip) > 1.45 * radius(left));
      }
    }
    assert.deepEqual(marks.map(m => p.home[p.stickers.indexOf(m)]).sort((a,b)=>a-b),
      [...p.neighbors[t.face]].sort((a,b)=>a-b));
    const move = p.moves.find(m => m.gear && m.face === t.face);
    const atEnd = p.transformFor(t,move,1)(top[0]);
    p.turn(move,1);
    const next = p.transformFor(t)(top[0]);
    assert.ok(Math.hypot(...atEnd.map((x,i)=>x-next[i])) < 1e-9);
    p.turn(move,-1);
  }
});
