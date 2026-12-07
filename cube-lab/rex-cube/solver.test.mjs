import assert from 'node:assert/strict';
import {test} from 'node:test';
import {dinoCorners, rotateDinoVector} from '../dino-cube/model.mjs';
import {Octahedron, faces as ftoFaces, layerAt} from '../fto/puzzle.mjs';
import {RexCube, rexEdges, rexNormals, rexPetals, rexOrbitBounds, rexPieceMoves, rexPieceCount, rexDestinations, rexMoves, rexSurfaces} from './model.mjs';
import {solveRex} from './solver.mjs';

const id=Array.from({length:rexPieceCount},(_,i)=>i);
const key=p=>p.map(x=>Math.round(x*1e8)||0).join(',');
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const area=({vertices,normal})=>vertices.reduce((sum,p,i)=>sum+dot(cross(p,vertices[(i+1)%vertices.length]),normal)/2,0);
const rng=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/0x100000000);
function replay(model,word){for(const move of word)assert.ok(model.turn(move));}

test('Rex surface has 6 centers, 24 petals, 12 two-face edges, and no corner pieces',()=>{
  assert.equal(rexEdges.length,12);
  assert.equal(rexPetals.length,24);
  assert.equal(rexNormals.length,6);
  assert.equal(rexSurfaces.length,54);
  for(let face=0;face<6;face++){
    const slots=rexSurfaces.filter(s=>s.face===face);
    assert.equal(slots.length,9);
    assert.equal(slots.filter(s=>s.piece<12).length,4);
    assert.equal(slots.filter(s=>s.piece>=18).length,4);
    let total=0;
    for(const surface of slots){const a=area(surface);assert.ok(a>0);total+=a;}
    assert.ok(Math.abs(total-4)<1e-12,`face ${face} area=${total}`);
  }
});

test('all sixteen turns match independent FTO topology and physically transform colored surfaces',()=>{
  const axes=dinoCorners.map(q=>ftoFaces.findIndex(f=>String(f.signs)===String(q)));
  const ftoPieces=new Map();
  for(const [f,{signs}] of ftoFaces.entries())for(let y=0;y<3;y++)for(let x=0;x<3-y;x++)for(const b of [0,1]){
    if(x+y+b>=3)continue;
    const c=3*x+1+b,d=3*y+1+b,point=[c,d,9-c-d].map((n,i)=>signs[i]*n/9);
    const signature=axes.map(axis=>Number(layerAt(3,axis,point)===1)).join('');
    if(!ftoPieces.has(signature))ftoPieces.set(signature,[]);
    ftoPieces.get(signature).push(9*f+y*(6-y)+2*x+b);
  }
  const owner=Array(72);
  const keys=id.map(piece=>dinoCorners.map((_,c)=>Number(rexPieceMoves(piece,c))).join(''));
  assert.equal(ftoPieces.size,42);assert.equal(new Set(keys).size,42);
  keys.forEach((k,piece)=>ftoPieces.get(k).forEach(sticker=>{owner[sticker]=piece;}));
  for(const [i,{corner,direction}] of rexMoves.entries()){
    const a=new Octahedron(3);
    a.state=Uint8Array.from({length:72},(_,i)=>i);
    a.turn(axes[corner],1,-direction);
    const map=rexDestinations[i];
    assert.ok(a.state.every((from,to)=>map[owner[from]]===owner[to]));
    assert.deepEqual(rexOrbitBounds.map(([a,b])=>map.slice(a,b).filter((j,k)=>j!==k+a).length).slice(0,2),[3,3]);
    assert.equal(map.filter((j,k)=>j!==k).length,15);
    const model=new RexCube(),before=model.faces;assert.ok(model.turn({corner,direction}));
    for(const {piece,normal,color,vertices} of before){
      const rotate=p=>rexPieceMoves(piece,corner)?rotateDinoVector(p,corner,direction):p;
      const target=model.faces.find(s=>s.piece===map[piece]&&key(s.normal)===key(rotate(normal)));
      assert.equal(target.color,color);
      assert.deepEqual(target.vertices.map(key).sort(),vertices.map(p=>key(rotate(p))).sort());
    }
    assert.ok(model.turn({corner,direction:-direction}));
    assert.ok(model.canonical);
  }
});

test('constructive state solver replays independently shuffled even piece orbits and long scrambles',()=>{
  const random=rng(259201),samples=500;
  let sum=0,max=0;
  for(let trial=0;trial<samples;trial++){
    const permutation=id.slice();
    if(trial%2){
      for(const [a,b] of rexOrbitBounds){
        let parity=0;
        for(let i=b-1;i>a;i--){
          const j=a+Math.floor(random()*(i-a+1));
          if(i!==j){[permutation[i],permutation[j]]=[permutation[j],permutation[i]];parity^=1;}
        }
        if(parity)[permutation[a],permutation[a+1]]=[permutation[a+1],permutation[a]];
      }
    }
    const model=new RexCube(permutation);
    if(!(trial%2))replay(model,model.scramble(random,30+trial%101));
    const snap={permutation:Object.freeze(model.permutation.slice())}, updates=[];
    const plan=solveRex(snap,f=>updates.push(f));
    replay(model,plan);
    assert.ok(model.solved);
    assert.equal(updates.at(-1),1);
    assert.ok(updates.filter(Number.isFinite).every((f,i,a)=>f>=(a[i-1]??0)));
    max=Math.max(max,plan.length);sum+=plan.length;
  }
  console.log(`Verified ${samples} Rex placements/scrambles; mean ${(sum/samples).toFixed(1)}, max ${max} legal turns.`);
});
test('solved and invalid states behave predictably',()=>{
  assert.deepEqual(solveRex(new RexCube().snapshot()),[]);
  assert.throws(()=>solveRex(),/Missing/);
  const odd=id.slice();[odd[0],odd[1]]=[odd[1],odd[0]];
  assert.throws(()=>solveRex({permutation:odd}),/even permutations/);
  assert.equal(new RexCube().turn({corner:8,direction:1}),false);
});
