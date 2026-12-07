import assert from 'node:assert/strict';
import {parseMoves} from "../cube.mjs";
import {createPieces, formatMove, fromNotation, fuse, isSolved, projectPieces, toWorld, turnPieces} from './model.mjs';
import {solveFused} from './solver.mjs';

const home = createPieces();
assert(isSolved(home));
assert.deepEqual(solveFused(home), []);
assert.equal(new Set([...home, fuse].map(({core,cell}) => toWorld(cell.map(x=>x/2),core).join())).size, 15);
assert.deepEqual(toWorld([-.5,-.5,-.5],0), toWorld([-.5,-.5,-.5],1));

const all = ['U','U2',"U'",'R','R2',"R'",'F','F2',"F'"];
const starter = projectPieces(home);
for (const core of [0,1]) for (const notation of all) {
  const move = fromNotation(core, notation);
  assert.equal(formatMove(move), `${core?'B':'A'}:${notation}`);
  const pieces = createPieces();
  turnPieces(pieces, move);
  const projected = projectPieces(pieces);
  const expected = starter[core].clone();
  expected.apply(parseMoves(notation,2)[0]);
  assert.deepEqual(projected[core].faces, expected.faces);
  assert.deepEqual(projected[1-core].faces, starter[1-core].faces);
  turnPieces(pieces, {...move, turns:-move.turns});
  assert(isSolved(pieces));
}
let seed=0x37f002;
const rand=n => (seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n;
for (let i=0;i<100;i++) {
  const pieces=createPieces();
  let theCore=i%2;
  for (let j=0;j<30+i;j++) {
    turnPieces(pieces,fromNotation(theCore,all[rand(all.length)]));
    theCore=rand(32)>15?1:0;
  }
  const snapshot=JSON.parse(JSON.stringify(pieces));
  const before=structuredClone(snapshot);
  const progress=[];
  const sol=solveFused(snapshot,p=>progress.push(p));
  assert.deepEqual(snapshot,before);
  assert.deepEqual(progress,[.05,.55,.9,1]);
  assert(sol.length<=22);
  for (const move of sol) turnPieces(pieces,move);
  assert(isSolved(pieces));
}
assert.throws(() => turnPieces(home,{core:0,axis:0,turns:0}),/outside/);
let malformed=createPieces();
malformed[0]=structuredClone(malformed[1]);
assert.throws(() => solveFused(malformed),/Multiple/);
malformed=createPieces();
[malformed[0].stickers[0].normal,malformed[0].stickers[1].normal]=
  [malformed[0].stickers[1].normal,malformed[0].stickers[0].normal];
assert.throws(() => solveFused(malformed),/invalid/i);
console.log('Fused 2×2: all 18 turns match pocket cube; 100 snapshot-only solves replayed.');
