import { applyPose } from '../helicopter-cube/model.mjs';
import { solveHelicopter } from '../helicopter-cube/solver.mjs';
import { cubeSlots, cross, dot, edges, isSolved, move, optionsAt, pieceCount } from './model.mjs';
import { restoreShape } from './shape.mjs';

export function solveCloverCube(snapshot, report = () => {}) {
  const validVector = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
  const validPose = pose => Array.isArray(pose) && pose.length === 3 && pose.every(validVector) &&
    Math.abs(dot(cross(pose[0],pose[1]),pose[2])-1)<1e-6 &&
    pose.every((v,i)=>pose.every((w,j)=>Math.abs(dot(v,w)-Number(i===j))<1e-6));
  if(!Array.isArray(snapshot?.poses)||snapshot.poses.length!==pieceCount-edges.length||
      !snapshot.poses.every(validPose)||snapshot.rotors?.length!==edges.length||
      !Array.from(snapshot.rotors).every(stop=>Number.isInteger(stop)&&stop>=0&&stop<=5)){
    throw new Error('Invalid 4-Leaf Clover Cube snapshot.');
  }
  const origin={poses:snapshot.poses,rotors:Uint8Array.from(snapshot.rotors)};
  if(isSolved(origin)){report('Solution verified',1);return [];}
  let state=origin;
  const solution=[];
  const apply=word=>{for(const command of word){state=move(state,command);solution.push(command);}};
  try {
    if(!cubeSlots(state)){
      report('Restoring cube shape',undefined);
      apply(restoreShape(state,count=>report('Restoring cube shape · '+count+' shapes checked',undefined)));
    }
    report('Orienting the colored edge rotors',.25);
    for(const edge of edges.keys())if(state.rotors[edge]===3)apply([{edge,angle:Math.PI}]);
    apply(solveHelicopter(state,(stage,fraction)=>{
      if(stage==='Restoring aligned axes'||stage==='Solution verified')return;
      report(stage,Number.isFinite(fraction)?.26+.68*fraction:undefined);
    }));
    if(!isSolved(state))throw new Error('The color reduction did not solve the visible rotors.');
  } catch (error) {
    if(!(error instanceof Error))throw error;
    // The fast finish uses a subgroup inherited from Helicopter. A rare
    // beyond-subgroup aligned coloring must not be mistaken for an illegal
    // puzzle. Fall back to complete search on full colored geometry, rather
    // than applying an unsupported macro, reversing history, or timing out.
    report('Checking Clover-specific piece alignment',undefined);
    const fallback=solveExactClover(origin,count=>
      report('Checking Clover-specific piece alignment · '+count+' positions checked',undefined));
    report('Solution verified',1);
    return fallback;
  }
  report('Solution verified',1);
  return solution;
}


// All exposed turns are individually reversible, so every position made by
// the simulator has a finite path home. This fallback enumerates finite
// breadth layers from the actual snapshot with no depth/time limit, keeping
// *all* poses and rotor colors (unlike the faster shape-only quotient).
export function solveExactClover(origin,report=()=>{}) {
  const idOf=({poses,rotors})=>[...rotors,...poses.flat(2).map(x=>Math.round(x*1e8))].join(',');
  const queue=[{state:origin}],visited=new Set([idOf(origin)]);
  for(let head=0;head<queue.length;head++){
    const current=queue[head];
    if(isSolved(current.state)){
      const moves=[];
      for(let at=current;at.parent;at=at.parent)moves.push(at.move);
      moves.reverse();
      if(!isSolved(moves.reduce(move,origin)))throw new Error('Clover exact solution failed replay.');
      return moves;
    }
    for(const edge of edges.keys()){
      // Consecutive turns of the same cutter combine into one of its stops.
      if(edge===current.move?.edge)continue;
      for(const command of optionsAt(current.state,edge)){
        const state=applyPose(current.state,command),key=idOf(state);
        if(visited.has(key))continue;
        visited.add(key);
        queue.push({state,parent:current,move:{edge,angle:command.angle}});
      }
    }
    if(head%256===0)report(head+1);
  }
  throw new Error('No solved position is reachable from this Clover Cube snapshot.');
}
