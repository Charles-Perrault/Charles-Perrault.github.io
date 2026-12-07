import { faceCoordinates, parseMoves } from '../cube.mjs';
import CubeJS from '../vendor/cubejs/solve.mjs';
import { MixupCube, dot, slots, identity, normals, pieces, poseVector, moveId,
  mixupMoves, mixupDestinations as D, mixupTwists as T } from './model.mjs';

const inverse=w=>w.slice().reverse().map(x=>x^1);
const compact=w=>w.reduce((a,x)=>{
  if(a.length&&a.at(-1)===(x^1))a.pop();else a.push(x);return a;
},[]);
const conjugate=(word,setup)=>compact([...inverse(setup),...word,...setup]);
const effect=word=>{
  const p=identity.slice(),t=identity.map(()=>0);
  for(const id of word)for(let i=0;i<26;i++){
    t[i]=(t[i]+T[id][p[i]])%(i<8?3:4);p[i]=D[id][p[i]];
  }
  return {p,t};
};
const parity=p=>p.reduce((inv,j,i)=>p.slice(0,i).reduce((s,k)=>s^(k>j),inv),0);
const cornerNoEffect=({p,t})=>p.slice(0,8).every((j,i)=>j===i&&!t[i]);
const cycleKey=([a,b,c])=>a<b&&a<c?String([a,b,c]):b<c?String([b,c,a]):String([c,a,b]);
function motions(words, idsOf, key, expected) {
  const records=new Map(),queue=[];
  function add(ids,word){
    const k=key(ids);if(records.has(k))return;
    records.set(k,word);queue.push({ids,word});
  }
  words.forEach(word=>add(idsOf(effect(word)),word));
  for(let i=0;i<queue.length;i++){
    const {ids,word}=queue[i];
    for(const [g,map] of D.entries())add(ids.map(j=>map[j]),conjugate(word,[g]));
  }
  if(records.size!==expected)throw Error('Incomplete Mixup orbit lookup.');
  return records;
}
const tripleWord=[0,6,1,7,2,6,0,7,1,3];
const twistWord=[0,8,1,9,0,8,1,9,0,8,1,9];
let macros;
export function mixupMacroCounts(){
  const {triples,pairs}=buildMacros();
  return [triples.size,pairs.size];
}
function buildMacros(){
  if(macros)return macros;
  const tripleIds=e=>{
    const {p}=e,a=p.findIndex((j,i)=>j!==i),b=p[a],c=p[b];
    if(!cornerNoEffect(e)||a<8||p[c]!==a||p.filter((j,i)=>i!==j).length!==3)throw Error('Invalid Mixup three-cycle.');
    return [a,b,c];
  };
  const triples=motions([tripleWord,inverse(tripleWord)],tripleIds,cycleKey,18*17*16/3);
  const {p,t}=effect(twistWord),a=t.findIndex(j=>j===1), free=p.filter(i=>i>=8&&!t[i]);
  if(!p.every((j,i)=>i===j)||t.slice(0,8).some(Boolean)||a<8||free.length<2)throw Error('Invalid Mixup orientation seed.');
  // Commute this twist-only word against a three-cycle containing one +90°
  // twist and two untouched slots. Their orientation difference is an
  // isolated (+90°, -90°) pair, irrespective of the cycle's side effects.
  const twistedPair=compact([...twistWord,...inverse(conjugate(twistWord,triples.get(cycleKey([a,...free.slice(0,2)]))))]);
  const pairIds=e=>{
    const {p,t}=e;
    if(!p.every((j,i)=>j===i)||t.filter(Boolean).length!==2||t.indexOf(1)<8||t.indexOf(3)<8)throw Error('Invalid Mixup twist pair.');
    return [t.indexOf(1),t.indexOf(3)];
  };
  const pairs=motions([twistedPair,inverse(twistedPair)],pairIds,String,18*17);
  // Short multi-edge rotations are a playback optimization only.
  // Keep the complete pair table as the constructive fallback.
  const fast=new Map();
  const addFast=word=>{
    const {p,t}=effect(word);
    if(!p.every((j,i)=>i===j)||t.slice(0,8).some(Boolean))throw Error('Invalid Mixup rotation shortcut.');
    const key=String(t.slice(14)), old=fast.get(key);
    if(!old||old.word.length>word.length)fast.set(key,{word,rotation:t.slice(14)});
  };
  const short=[twistWord,[0,0,8,1,1,9,0,0,8,1,1,9],[0,8,8,0,8,8,0,8,8,0,8,8]];
  for(const w of short.flatMap(word=>[word,inverse(word)])){
    addFast(w);
    for(const [g] of D.entries()){
      addFast(conjugate(w,[g]));
      for(const [h] of D.entries())if(g!==(h^1))addFast(conjugate(w,[g,h]));
    }
  }
  return macros={triples,pairs,fast:[...fast.values()]};
}

let cubeInit=false;
function solveCorners(model,emit){
  if(cornerNoEffect({p:model.permutation,t:model.twists}))return;
  // Feed CubeJS only the corner state. Dummy edges complete it to a legal
  // standard 3×3, and only outer moves from that standard solution are used.
  const order='URFDLB', color=normal=>faceCoordinates.findIndex(f=>dot(f.normal,normal)>.999);
  const facelet=Array.from({length:54},(_,i)=>order[Math.floor(i/9)]);
  for(let slot=0;slot<8;slot++){
    const home=model.permutation[slot], o=model.twists[slot];
    for(const sticker of pieces[home]){
      const face=color(poseVector(sticker.normal,home,slot,o)), f=faceCoordinates[face];
      const row=1+dot(f.row,slots[slot]), col=1+dot(f.col,slots[slot]);
      facelet[face*9+row*3+col]=order[color(normals[sticker.face])];
    }
  }
  const c=CubeJS.fromString(facelet.join(''));
  if(new Set(c.cp).size!==8||c.co.reduce((a,x)=>a+x,0)%3)throw Error('Invalid Mixup corner positions or twists.');
  if(parity(c.cp))[c.ep[0],c.ep[1]]=[c.ep[1],c.ep[0]];
  if(!cubeInit){CubeJS.initSolver();cubeInit=true;}
  let plan,depth=22;
  while(!plan)plan=c.solve(depth++);
  const w=parseMoves(plan,3);
  for(const m of w){
    const id=moveId({axis:m.axis,layer:m.layer-1,direction:Math.sign(m.turns)});
    for(let i=0;i<Math.abs(m.turns);i++)emit(id);
  }
  if(!cornerNoEffect({p:model.permutation,t:model.twists}))throw Error('Corner projection did not solve.');
}
export function solveMixup(snapshot,report=()=>{}){
  if(!snapshot?.permutation||!snapshot?.twists)throw TypeError('Missing Mixup Cube pieces.');
  const model=new MixupCube(snapshot),solution=[];
  if(model.solved)return solution;
  const emit=id=>{
    if(!model.turn(mixupMoves[id]))throw Error('Mixup solver produced an illegal move.');
    if(solution.at(-1)===(id^1))solution.pop();else solution.push(id);
  };
  report(.03,'Solving the eight corners');
  solveCorners(model,emit);
  report(.2,'Building edge and center operations');
  const {triples,pairs,fast}=buildMacros();
  // A middle 45° is an odd 8-cycle in the edge/center orbit and does not
  // affect corners. Bring the orbit to even parity before tri-cycle sorting.
  if(parity(model.permutation.slice(8)))emit(2);
  report(.28,'Placing edges and centers');
  while(true){
    const p=model.permutation, wrong=p.flatMap((j,i)=>i>=8&&j!==i?[i]:[]);
    if(!wrong.length)break;
    if(wrong.length<3)throw Error('Invalid Mixup edge and center parity.');
    let best=null, bestCost=Infinity;
    for(const i of wrong){
      const a=p.indexOf(i);
      for(const b of wrong){
        if(b===i||b===a)continue;
        const word=triples.get(cycleKey([a,i,b]));
        const fixes=1+Number(p[i]===b)+Number(p[b]===a), cost=word.length-8*fixes;
        if(cost<bestCost){best=word;bestCost=cost;}
      }
    }
    best.forEach(emit);
  }
  report(.74,'Orienting the twelve edges');
  // Equal compensation on an unmarked square center is always invisible.
  // This handles 90° and 180° single-edge cases without ordinary 3×3 parity.
  while(model.twists.slice(14).some(Boolean)){
    const edgeTwists=model.twists.slice(14);
    const weight=t=>t===2?2:Number(Boolean(t));
    let cost=Infinity,best=null;
    for(const {word,rotation} of fast){
      let progress=0;
      for(let i=0;i<12;i++)progress+=weight(edgeTwists[i])-weight((edgeTwists[i]+rotation[i])%4);
      if(progress>0&&word.length/progress<cost){cost=word.length/progress;best=word;}
    }
    for(const [i,t] of edgeTwists.entries()){
      if(t===0)continue;
      const slot=i+14, word=pairs.get(String(t===1?[8,slot]:[slot,8]));
      if(word.length<cost){cost=word.length;best=word;}
    }
    best.forEach(emit);
  }
  if(!model.solved)throw Error('Mixup state could not be restored.');
  report(.96,'Verifying the full Mixup shape');
  const moves=solution.map(i=>mixupMoves[i]), replay=new MixupCube(snapshot);
  if(!moves.every(m=>replay.turn(m))||!replay.solved)throw Error('Mixup solution failed exact replay.');
  report(1,'Mixup Cube solution verified');
  return moves;
}
