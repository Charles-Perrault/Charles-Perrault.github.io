import assert from 'node:assert/strict';
import {test} from 'node:test';
import {IvyCube, ivyCorners, ivyNormals, ivyMoves, ivySurfaces, ivyFaceMoves, ivyRotate, isEvenIvyPermutation} from './model.mjs';
import {solveIvy, ivyDistance, ivyStateCount} from './solver.mjs';

const key=point=>point.map(n=>Math.round(n*1e8)||0).join(',');
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const area=(points,normal)=>points.reduce((sum,p,i)=>sum+dot(normal,cross(p,points[(i+1)%points.length])),0)/2;

test('Ivy shell partitions six faces into centered leaves and alternating corner caps',()=>{
  assert.equal(ivySurfaces.length,18);
  assert.equal(ivyCorners.length,4);
  for(let face=0;face<6;face++){
    const surfaces=ivySurfaces.filter(s=>s.face===face);
    assert.equal(surfaces.length,3);
    assert.equal(surfaces.filter(s=>s.corner===null).length,1);
    let total=0;
    for(const {normal,vertices} of surfaces){
      assert.ok(vertices.every(p=>Math.abs(dot(p,normal)-1)<1e-12));
      const a=area(vertices,normal);assert.ok(a>0);
      total+=a;
    }
    assert.ok(Math.abs(total-4)<1e-12,`face ${face}: polygon area ${total}`);
  }
});

test('eight turns exactly rotate the affected leaf and cap surfaces',()=>{
  for(const {corner,direction} of ivyMoves){
    const model=new IvyCube(), before=model.faces;
    assert.ok(model.turn({corner,direction}));
    assert.equal(model.solved,false);
    const after=model.faces;
    for(const {corner:c,face,normal,color,vertices} of before){
      const moving=c===null?ivyFaceMoves(face,corner):c===corner;
      const transformed=p=>moving?ivyRotate(p,corner,direction):p;
      const dst=ivyNormals.findIndex(n=>key(n)===key(transformed(normal)));
      const target=after.find(s=>s.corner===c&&s.face===dst);
      assert.equal(target.color,color);
      assert.deepEqual(vertices.map(p=>key(transformed(p))).sort(),target.vertices.map(key).sort());
    }
    assert.ok(model.turn({corner,direction:-direction}));
    assert.ok(model.solved);
    for(let i=0;i<3;i++)assert.ok(model.turn({corner,direction}));
    assert.ok(model.solved);
  }
});

function* permutations(items){
  if(!items.length){yield [];return;}
  for(const item of items) for(const rest of permutations(items.filter(n=>n!==item)))yield [item,...rest];
}
test('all 29,160 fixed-frame states solve and obey shortest-distance edges',()=>{
  let count=0,diameter=0;
  for(const leaves of permutations([0,1,2,3,4,5])){
    if(!isEvenIvyPermutation(leaves))continue;
    for(let n=0;n<81;n++){
      const twists=Array.from({length:4},(_,i)=>Math.floor(n/3**i)%3);
      const snapshot={leaves:Object.freeze(leaves),twists:Object.freeze(twists)};
      const original=new IvyCube(snapshot), depth=ivyDistance(snapshot);
      const plan=solveIvy(snapshot);
      assert.equal(plan.length,depth);
      for(const move of ivyMoves){
        const neighbor=new IvyCube(snapshot);
        neighbor.turn(move);
        assert.ok(Math.abs(ivyDistance(neighbor.snapshot())-depth)<=1);
      }
      for(const move of plan) assert.ok(original.turn(move));
      assert.ok(original.solved);
      count++;diameter=Math.max(diameter,depth);
    }
  }
  assert.equal(count,ivyStateCount);
  console.log(`Verified ${count} Ivy states and ${8*count} one-turn distance constraints; fixed-frame diameter ${diameter}.`);
});
test('invalid and odd snapshots are rejected without producing moves',()=>{
  assert.deepEqual(solveIvy(new IvyCube().snapshot()),[]);
  assert.throws(()=>solveIvy({}),/Missing/);
  assert.throws(()=>solveIvy({leaves:[1,0,2,3,4,5],twists:[0,0,0,0]}),/Invalid/);
  assert.throws(()=>solveIvy({leaves:[0,1,2,3,4,5],twists:[0,1,2,3]}),/Invalid/);
  assert.equal(new IvyCube().turn({corner:4,direction:-1}),false);
});
