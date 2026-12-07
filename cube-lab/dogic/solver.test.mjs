import assert from 'node:assert/strict';
import test from 'node:test';
import { createState, faces, inLayer, inverseId, isSolved, moves, rotate, scramble, stickers, sub, turn, vertices, dot } from './model.mjs';
import { orbitSizes, solveDogic } from './solver.mjs';

const randomFor=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
function shuffled(p,random){
  for(let i=p.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));[p[i],p[j]]=[p[j],p[i]];
  }
  return p;
}
function fullSnapshot(random) {
  const p=shuffled(faces.map((_,i)=>i),random);
  let parity=0;
  for(let i=0;i<20;i++)for(let j=i+1;j<20;j++)parity^=Number(p[i]>p[j]);
  if(parity)[p[0],p[1]]=[p[1],p[0]];
  const twists=Array.from({length:19},()=>Math.floor(random()*3));
  twists.push((60-twists.reduce((a,b)=>a+b,0))%3);
  const tips=shuffled(Array.from(createState().slice(0,60)),random);
  return Uint8Array.from([...tips,...p.flatMap((f,i)=>[0,1,2].map(j=>faces[f][(j+twists[i])%3]))]);
}

test('96 legal cap and tip turns move exactly the stated geometry',()=>{
  assert.equal(faces.length,20);
  assert.equal(stickers.length,120);
  for(const [id,m] of moves.entries()){
    assert.equal(new Set(m.map).size,120);
    assert.equal(m.map.filter((dst,src)=>dst!==src).length,m.tip?5:30);
    for(let src=0;src<120;src++){
      const dst=m.map[src], tile=stickers[src];
      assert.equal(inLayer(tile,m),dst!==src);
      assert.equal(moves[inverseId(id)].map[dst],src);
      if(src!==dst)for(const point of tile.polygon){
        const v=rotate(point,vertices[m.axis],-m.direction*2*Math.PI/5);
        assert.ok(stickers[dst].polygon.some(w=>dot(sub(v,w),sub(v,w))<1e-20));
      }
    }
  }
});

test('all valid ordered local triples are covered for centers and tips',()=>{
  assert.deepEqual(orbitSizes(),[184680,205320]);
});

test('all 300 independent scrambles and arbitrary color snapshots replay exactly',()=>{
  let maximum=0;
  for(let seed=1;seed<=300;seed++){
    const random=randomFor(seed);
    const state=seed<=200?createState():fullSnapshot(random);
    if(seed<=200)for(const m of scramble(random,seed%90+1))assert.ok(turn(state,m));
    const solution=solveDogic(Array.from(state));
    maximum=Math.max(maximum,solution.length);
    for(const m of solution)assert.ok(turn(state,m));
    assert.deepEqual(state,createState(),'seed '+seed);
  }
  assert.ok(maximum<1300);
});

test('single center twist, odd center exchange and wrong tip inventory are rejected',()=>{
  const a=createState();
  [a[60],a[61],a[62]]=[a[61],a[62],a[60]];
  assert.throws(()=>solveDogic(a),/Unreachable/);
  const b=createState();
  for(let i=0;i<3;i++)[b[60+i],b[63+i]]=[b[63+i],b[60+i]];
  assert.throws(()=>solveDogic(b),/Unreachable/);
  const c=createState();c[0]=(c[0]+1)%12;
  assert.throws(()=>solveDogic(c),/counts/);
  assert.ok(isSolved(createState()));
  assert.deepEqual(solveDogic(createState()),[]);
});
