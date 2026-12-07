import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Cube, parseMoves, solvedColors } from '../cube.mjs';
import { applyMove, cells, colorFrames, home, isSolved, legalMove, scrambleMoves } from './model.mjs';
import { inferFrame, solveVoid } from './solver.mjs';

const visible = cube => cube.faces.flatMap((_,f) => [0,1,2,3,5,6,7,8].map(i => cube.stickerAt(f, Math.floor(i/3), i%3)));

test('center-free state and exact geometric moves agree with Cube Lab', () => {
  assert.equal(colorFrames.length,24);
  assert.equal(cells.length,20);
  assert.equal(home.length,48);
  assert.ok(cells.every(cell => cell.filter(Boolean).length >= 2),'all three tunnels must stay open');
  const cube = new Cube(3);
  let state = home;
  for (const move of parseMoves("R U 1m' B2 1e 1s' Rw' D F x 1m2 y z' L",3)) {
    assert.ok(legalMove(move));
    cube.apply(move);
    state = applyMove(state,move);
    assert.deepEqual(state,visible(cube));
  }
  assert.ok(isSolved(applyMove(home,{axis:0,layer:0,endLayer:2,turns:-1})));
  assert.ok(!isSolved(applyMove(home,parseMoves('1m',3)[0])));
});

test('odd Void parity infers a different center frame and solves from the 48 stickers', async () => {
  const sliceParity = parseMoves("1m", 3).reduce(applyMove,home);
  // A seemingly solved puzzle except for swapped UR and UF is also valid:
  // their U stickers are identical, so swap just the two colored sides.
  const twoEdgeParity = home.slice();
  [twoEdgeParity[9],twoEdgeParity[17]] = [twoEdgeParity[17],twoEdgeParity[9]];
  for (const parity of [sliceParity,twoEdgeParity]) {
    assert.notDeepEqual(inferFrame(parity).frame, solvedColors);
    const result = await solveVoid(Uint8Array.from(parity));
    assert.ok(result.length > 0);
    assert.ok(isSolved(result.reduce(applyMove,parity)));
  }
});

test('state-only solver replays deep slice-inclusive scrambles', async () => {
  assert.deepEqual(await solveVoid(home),[]);
  for (let seed = 1; seed <= 30; seed++) {
    let value = seed;
    const random = () => (value = (Math.imul(1664525,value) + 1013904223) >>> 0)/4294967296;
    const moves = scrambleMoves(random,seed + 28);
    assert.ok(moves.some(move => move.layer === 1));
    const state = moves.reduce(applyMove,home);
    const solution = await solveVoid(structuredClone(state));
    assert.ok(solution.every(legalMove));
    assert.ok(isSolved(solution.reduce(applyMove,state)), 'seed ' + seed);
  }
});

test('rejects an isolated edge flip even without visible centers', async () => {
  const state = home.slice();
  // U-right belongs to the same mechanism edge as the R-top sticker.
  [state[4],state[9]] = [state[9],state[4]];
  await assert.rejects(solveVoid(state),/No legal center frame/);
});
