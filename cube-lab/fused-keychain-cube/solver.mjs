import {createState as midHome,chambers as midChambers} from '../fused-cubes-2/model.mjs';
import {solve as solveMid,statistics as midStats} from '../fused-cubes-2/solver.mjs';
import {createState as outerHome,chambers as outerChambers} from '../fused-junior-cubes/model.mjs';
import {solve as solveOuter,statistics as outerStats} from '../fused-junior-cubes/solver.mjs';
import {chambers,fromState,isSolved,turn} from './model.mjs';

for(const [i,ref] of [midChambers[1],outerChambers[0]].entries())for(const m of chambers[i].moves){
  const that=ref.byLabel.get(m.label);
  if(m.map.some((to,k)=>to!==that.map[k]))throw Error('Keychain chamber action disagrees with its independently verified factor.');
}
export function statistics(){
  const mid=midStats(),outer=outerStats();
  return {largeStates:mid.largeStates,smallStates:outer.smallStates,totalStates:mid.largeStates*outer.smallStates,
    upperBound:mid.upperBound+outer.upperBound-22};
}
export function solve(input,report=()=>{}){
  const state=fromState(input);
  const mid=midHome(),outer=outerHome();
  mid[1]=state[0];outer[0]=state[1];
  report(0,'Restoring the larger 3×3 and its center frame');
  const a=solveMid(mid,f=>report(f*.6,'Restoring the larger 3×3 and its center frame')).map(m=>chambers[0].byLabel.get(m.label));
  report(.6,'Restoring the smaller fixed-octant 3×3');
  const b=solveOuter(outer,f=>report(.6+f*.39,'Restoring the smaller fixed-octant 3×3')).map(m=>chambers[1].byLabel.get(m.label));
  const plan=[...a,...b],replay=fromState(state);
  for(const m of plan)if(!turn(replay,m))throw Error('Fused Keychain Cube plan contained an illegal turn.');
  if(!isSolved(replay))throw Error('Fused Keychain Cube failed full replay.');
  report(1,'Both chambers verified');
  return plan.map(({core,axis,layer,turns,quarter,label})=>({core,axis,layer,turns,quarter,label}));
}
