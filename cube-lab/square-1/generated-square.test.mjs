import assert from 'node:assert/strict';
import test from 'node:test';
import * as geometry from './puzzle.mjs';
import { solveSquareStack } from './stack-solver.mjs';

const { Square1 } = geometry;
const snapshot = puzzle => JSON.parse(JSON.stringify({
  variant: puzzle.variant, layers: puzzle.layers, rings: puzzle.rings, flipped: puzzle.flipped,
}));
const apply = (puzzle, move) => move.slash ? puzzle.slash()
  : move.turns ? puzzle.turnLayers(move.turns) : puzzle.turn(move.top, move.bottom);

test('retains standard Square-1/2/3/4 wedges and generates exact mixed widths at higher orders', () => {
  const widths = order => {
    const p = new Square1(false, 3, order);
    return p.pieces.slice(0, order + 1).map(piece => piece.width);
  };
  assert.deepEqual([1,2,3,4].map(widths), [[2,1],[1,1,1],[2,2,1,1],[4,4,4,3,3]]);
  assert.deepEqual(widths(11), [2,2,2,2,2,2,1,1,1,1,1,1]);
  assert.equal(new Square1(false, 3, 70).slots, 7560);
});

test('computes legal alignments from the current wedge boundaries (not only the home pattern)', () => {
  let state = 7307;
  const rng = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2**32;
  for (const [order, layers] of [[1,3],[2,4],[4,5],[11,8],[70,3]]) {
    const p = new Square1(false,layers,order);
    for (const move of p.planScramble(5,rng)) {
      assert.equal(apply(p,move),true);
      for (const ring of p.rings) {
        const brute = [];
        for (let s=1-ring.length/2; s<=ring.length/2; s++) {
          const i = ((-s % ring.length) + ring.length) % ring.length;
          const j = (i + ring.length/2) % ring.length;
          if (ring[(i+ring.length-1)%ring.length]!==ring[i] &&
              ring[(j+ring.length-1)%ring.length]!==ring[j]) brute.push(s);
        }
        assert.deepEqual(geometry.legalCutTurns?.(ring),brute);
      }
    }
  }
});

test('avoids consecutive inverse slashes even with a random source that always picks zero', () => {
  const p = new Square1(false, 8, 11);
  // A random stream is allowed to repeatedly select the same coordinate.
  let rnd = 0;
  const firstMove = p.planScramble(1, () => rnd)[0];
  const width = p.slots / 2;
  for(let i=0;i<width*2;i++){
    rnd=(i+.5)/(width*2);
    const word=p.planScramble(6,()=>rnd);
    assert.ok(word.filter(move=>move.turns).every(move=>move.turns.some(Boolean)),
      'each setup must do at least one nonzero rotation');
    for(const move of word) assert.ok(apply(p,move));
    p.reset();
  }
  assert.ok(firstMove.turns.some(Boolean));
});

test('preserves exact modular rotations at high order and large safe move magnitudes', () => {
  const a = new Square1(false,3,70), b = new Square1(false,3,70);
  const large = Number.MAX_SAFE_INTEGER;
  assert.equal(a.turn(-large,large),true);
  assert.equal(b.turn(-large%a.slots,large%a.slots),true);
  assert.deepEqual(a.rings,b.rings);
  assert.equal(a.turn(Number.MAX_SAFE_INTEGER+1,0),false);
});

test('solves high orders and arbitrary stack heights from serialized one-slice states before any search budget', () => {
  for (const [order,layers] of [[8,2],[11,4],[33,7],[70,3]]) {
    const p = new Square1(false,layers,order);
    const legal = p.planScramble(1,()=>.77);
    for (const move of legal) assert.ok(apply(p,move));
    assert.ok(p.turnLayers(p.rings.map((_,i)=>i*2+3)));
    const fresh = snapshot(p);
    const stages = solveSquareStack(fresh, undefined, 0);
    for (const {moves} of stages) for (const move of moves) assert.ok(apply(p,move));
    assert.equal(p.solved,true);
  }
});
