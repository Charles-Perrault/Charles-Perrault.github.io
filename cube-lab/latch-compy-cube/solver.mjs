import { homeTypes, LatchCompyCube, moves } from './model.mjs';
import { abstractStateTable, encodeTypes, invertPathFrom, pathFor, rootKey } from './kernel.mjs';
import { addTips, composeEdges, encodeEdges, encodeTips, loopEffect } from './residual.mjs';
import { edgeMacros, tipMacros } from './macros.mjs';

function inverseEffect(combine,e){
  let i=0, found=0;
  while(combine(found,e)!==0){
    found=combine(found,e);
    if(++i>12)throw Error('A Latch Compy macro has the wrong order.');
  }
  return found;
}
function macroTable(positive,effect,combine,domain,reachable){
  const words=positive.flatMap(w=>[w,invertPathFrom(rootKey,w)]);
  const effects=words.map(w=>loopEffect(w)[effect]);
  const inverse=effects.map(e=>inverseEffect(combine,e));
  const distance=new Uint16Array(domain).fill(65535),parent=new Uint8Array(domain);
  let buckets=[[0]], count=0;
  distance[0]=0;
  for(let d=0;d<buckets.length;d++)for(const state of buckets[d]??[]){
    if(distance[state]!==d)continue;
    count++;
    for(let g=0;g<words.length;g++){
      const previous=combine(state,inverse[g]), next=d+words[g].length;
      if(distance[previous]<=next)continue;
      distance[previous]=next;
      parent[previous]=g+1;
      (buckets[next]??=[]).push(previous);
    }
  }
  if(count!==reachable)throw Error('Latch Compy macro basis did not cover the expected subgroup.');
  return state=>{
    const result=[];
    while(state){
      if(!parent[state])throw Error('Unreachable residual Latch Compy position.');
      const g=parent[state]-1;
      result.push(...words[g]);
      state=combine(state,effects[g]);
    }
    return result;
  };
}
let abstract, edges, tips;
export function solveLatchCompy(snapshot, report=()=>{}){
  const work=new LatchCompyCube(snapshot.permutation,snapshot.twists);
  if(work.solved)return [];
  report('Mapping legal latch arrangements…',.02);
  abstract??=abstractStateTable(i=>report('Mapping legal latch arrangements…',.02+.84*i/369600));
  const plan=[];
  const apply=word=>{
    for(const id of word){
      const move=moves[id];
      if(!work.turn(move))throw Error('Latch Compy planner returned a blocked turn.');
      plan.push(move);
    }
  };
  apply(pathFor(encodeTypes(work.edges.permutation.map(p=>homeTypes[p])),abstract.parent));
  report('Restoring individually labeled edges…',.87);
  edges??=macroTable(edgeMacros,0,composeEdges,1296,648);
  apply(edges(encodeEdges(work.edges.permutation)));
  report('Orienting caps…',.93);
  tips??=macroTable(tipMacros,1,addTips,6561,6561);
  apply(tips(encodeTips(work.twists)));
  if(!work.solved)throw Error('Latch Compy plan did not replay to solved.');
  report('Verified legal replay', 1);
  return plan;
}
