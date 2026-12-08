import { homePacked,load,packedKey,solvedPacked,snapshot,turnPacked,available,invert } from './model.mjs';
function root(state) {
 const node={state,prior:null,move:null};
 return {seen:new Map([[packedKey(state),node]]),frontier:[node]};
}
function joined(before,after) {
 const route=[];
 for(let node=before;node.prior;node=node.prior)route.push(node.move);
 route.reverse();
 for(let node=after;node.prior;node=node.prior)route.push(invert(node.prior.state,node.move));
 // Record directions from actual replay, not from search paths, for playback undo.
 return route;
}
export function solve(value,report=()=>{}) {
 const start=load(value);
 if(solvedPacked(start))return [];
 const forward=root(start),backward=root(homePacked());
 let rounds=0;
 while(forward.frontier.length&&backward.frontier.length) {
  const from=forward.frontier.length<=backward.frontier.length?forward:backward, other=from===forward?backward:forward;
  const next=[];
  for(const prior of from.frontier) {
   for(const raw of available(prior.state)) {
    // Consecutive detents of one rotor can be combined into a direct move.
    if(prior.move?.axis===raw.axis)continue;
    const state=turnPacked(prior.state,raw), key=packedKey(state);
    const previous=from.seen.get(key);
    if(previous)continue;
    const node={state,prior,move:raw}, meet=other.seen.get(key);
    if(meet) {
     const path=from===forward?joined(node,meet):joined(meet,node);
     let current=start;
     const solution=path.map(move=>{
      const from=current[move.axis], next=turnPacked(current,move);
      if(!next)throw Error('BiCopter solution has a blocked turn.');
      current=next;
      return {...move,from};
     });
     if(!solvedPacked(current))throw Error('BiCopter exact-state replay did not solve the puzzle.');
     return solution;
    }
    from.seen.set(key,node);next.push(node);
   }
  }
  from.frontier=next;
  if((++rounds&1)===0)report(forward.seen.size+backward.seen.size);
 }
 throw Error('This BiCopter snapshot is not reachable.');
}
