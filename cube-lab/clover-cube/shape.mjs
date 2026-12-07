import { applyPose, tiles } from '../helicopter-cube/model.mjs';
import { frames, shapeKey } from '../helicopter-cube/shape.mjs';
import { cubePoses, cubeSlots, edges, move, optionsAt, sides, transform } from './model.mjs';

const commandOf=({edge,angle})=>({edge,angle});
function score({poses,rotors}) {
  let distance=rotors.reduce((n,stop)=>n+Number(stop%3!==0)*2,0);
  for(const {face,part,anchor} of tiles) {
    const pose=poses[part];
    const center=transform(anchor,pose), normal=transform(sides[face].axis,pose);
    if(Math.abs(Math.max(...normal.map(Math.abs))-1)>1e-6 || Math.abs(Math.max(...center.map(Math.abs))-1)>1e-6)distance++;
  }
  return distance;
}
function children(item,skip) {
  const result=[];
  for(const edge of edges.keys()){
    if(skip&&item.command?.edge===edge)continue;
    for(const option of optionsAt(item.state,edge))result.push({state:applyPose(item.state,option),
      parent:item, command:commandOf(option),depth:item.depth+1});
  }
  return result;
}
function collect(node){
  const moves=[];
  for(;node.parent;node=node.parent)moves.push(node.command);
  return moves.reverse();
}
let nearHome;
function homeTable(){
  if(nearHome)return nearHome;
  const home=cubePoses(), first={state:home,depth:0}, queue=[first], seen=new Map([[shapeKey(home),first]]);
  for(let head=0;head<queue.length;head++){
    const parent=queue[head];
    if(parent.depth>=6)break;
    for(const child of children(parent,true)){
      const key=shapeKey(child.state);
      if(seen.has(key))continue;
      queue.push(child);seen.set(key,child);
    }
  }
  return nearHome=seen;
}

function meet(node,goal){
  if(!goal.parent)return cubeSlots(node.state)?collect(node):undefined;
  const reverse=collect(goal).reverse();
  // The shape key quotients global cube symmetry. Align the stored path to
  // the current physical frame, selecting only a suffix that replays legally.
  for(const {forward,det} of frames){
    const suffix=reverse.map(({edge,angle})=>({edge:forward[edge],angle:-angle*det}));
    try {
      if(cubeSlots(suffix.reduce(move,node.state)))return [...collect(node),...suffix];
    }catch{}
  }
}

export const warmShapes = () => {homeTable();};

export function restoreShape(origin, report=()=>{}) {
  if(cubeSlots(origin))return [];
  const table=homeTable();
  const key0=shapeKey(origin), first={state:origin,depth:0};
  const hit=table.get(key0);
  if(hit){const answer=meet(first,hit);if(answer)return answer;}
  // Fast and then complete exact quotient-graph traversal of the geometric
  // shape space. The second pass cannot lose an escape route pruned by rank.
  let queue=[first],seen=new Set([key0]);
  for(let depth=0;depth<32&&queue.length;depth++){
    const next=[];
    for(const item of queue)for(const child of children(item,true)){
      if(cubeSlots(child.state))return collect(child);
      const key=shapeKey(child.state);
      if(seen.has(key))continue;
      seen.add(key);
      if(table.has(key)){const answer=meet(child,table.get(key));if(answer)return answer;}
      child.score=score(child.state);
      next.push(child);
    }
    if(depth%4===0)report(seen.size);
    queue=next.sort((a,b)=>a.score-b.score).slice(0,128);
  }
  queue=[first];seen=new Set([key0]);
  for(let head=0;head<queue.length;head++){
    for(const child of children(queue[head],false)){
      if(cubeSlots(child.state))return collect(child);
      const key=shapeKey(child.state);
      if(seen.has(key))continue;
      if(table.has(key)){const answer=meet(child,table.get(key));if(answer)return answer;}
      seen.add(key);queue.push(child);
    }
    if(head%256===0)report(head+1);
  }
  throw new Error('This Clover position cannot reach cube shape.');
}
