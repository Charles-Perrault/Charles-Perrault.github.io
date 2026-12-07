import { solveRex } from '../rex-cube/solver.mjs';
import { MasterSkewb, skewbMoves, cornerSurfaces, cornerDestinations, rexDestinations, homeCorner } from './model.mjs';
import { cornerWords } from './corner-words.mjs';

const inverse = word => word.slice().reverse().map(id=>id^1);
const moveId = ({corner,direction})=>2*corner+Number(direction>0);
const effect = (word, maps) => {
  let p=Array.from({length:maps[0].length},(_,i)=>i);
  for(const id of word)p=p.map(i=>maps[id][i]);
  return p;
};
// A corner's first sticker uniquely identifies its slot AND one of its
// three twists on a legal puzzle. Track eight marker destinations in 40 bits.
const markers=cornerSurfaces.flatMap(({piece},i)=>cornerSurfaces.findIndex(s=>s.piece===piece)===i?[i]:[]);
const weights=markers.map((_,i)=>32**i);
function key(slots){return slots.reduce((n,x,i)=>n+x*weights[i],0);}
function advance(code, map){
  let out=0;
  for(const weight of weights){out+=map[code%32]*weight;code=Math.floor(code/32);}
  return out;
}
const home=key(markers);
let plans;
export const expectedCornerOrbit=104976;
export function cornerTableSize(){
  return buildPlans().records.size;
}
function buildPlans(){
  if(plans)return plans;
  const words=cornerWords.flatMap(w=>[w,inverse(w)]);
  const actions=words.map(word=>{
    if(effect(word,rexDestinations).some((j,i)=>j!==i))
      throw Error('Master Skewb corner algorithm disturbs a non-corner piece.');
    return effect(word,cornerDestinations);
  });
  // Bucketed Dijkstra in an exact, tiny projection, weighted by actual turn
  // count. The graph is built once per worker and is not a scramble search.
  // All 104,976 states of the eight corners are reached without changing
  // any other piece. See verify-order.py for an independent group-order check.
  const buckets=[[home]], records=new Map([[home,0]]);
  // Pack distance and predecessor action. To recover the predecessor state
  // apply its inverse action to this state's eight marker labels.
  const stride=32;
  for(let distance=0;distance<buckets.length;distance++){
    for(const current of buckets[distance]??[]){
      if(Math.floor(records.get(current)/stride)!==distance)continue;
      for(const [id, map] of actions.entries()){
        const next=advance(current,map), cost=distance+words[id].length;
        if(Math.floor((records.get(next)??Infinity)/stride)<=cost)continue;
        records.set(next,cost*stride+id);
        (buckets[cost]??=[]).push(next);
      }
    }
    buckets[distance]=undefined;
  }
  if(records.size!==expectedCornerOrbit)throw Error('Master Skewb corner lookup is incomplete.');
  return plans={words,actions,records,stride};
}
function solveCorners(model){
  const {words,actions,records,stride}=buildPlans();
  let k=key(markers.map(i=>model.corners.indexOf(i)));
  const out=[];
  while(k!==home){
    const value=records.get(k);
    if(value===undefined)throw Error('Invalid Master Skewb corner state.');
    const id=(value%stride)^1;
    out.push(...words[id]);
    k=advance(k,actions[id]);
  }
  return out;
}
export function solveMasterSkewb(snapshot,report=()=>{}){
  if(!snapshot?.permutation||!snapshot?.corners)throw TypeError('Missing Master Skewb state.');
  const model=new MasterSkewb(snapshot);
  if(model.solved)return [];
  const solution=[];
  const run=id=>{
    if(!model.turn(skewbMoves[id]))throw Error('Illegal Master Skewb solver turn.');
    if(solution.length&&(solution.at(-1)>>1)===(id>>1)){
      if(solution.pop()===id)solution.push(id^1);
    }else solution.push(id);
  };
  // Use the same non-corner orbits as Rex. If those are uniformly solved
  // in a rotated frame but the corners disagree, force its canonical path.
  if(model.rex.solved&&!model.rex.canonical&&model.rex.permutation.slice(12,18).some((j,i)=>j!==12+i))run(0);
  for(const move of solveRex(model.rex.snapshot(),(fraction,label)=>report(
    Number.isFinite(fraction)?fraction*.75:undefined,label?.replaceAll('Rex','Master Skewb'),
  )))run(moveId(move));
  report(.75,'Placing and twisting Master Skewb corners');
  for(const id of solveCorners(model))run(id);
  if(!model.solved||model.corners.some((j,i)=>j!==homeCorner[i]))throw Error('Master Skewb corner solution failed verification.');
  report(.97,'Verifying Master Skewb solution');
  const moves=solution.map(id=>skewbMoves[id]);
  const replay=new MasterSkewb(snapshot);
  if(!moves.every(m=>replay.turn(m))||!replay.solved)throw Error('Master Skewb solution failed exact replay.');
  report(1,'Master Skewb solution verified');
  return moves;
}
