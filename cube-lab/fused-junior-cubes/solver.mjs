import {solvePocketCube} from '../pocket-cube.mjs';
import {local as twinLocal,createState as twinHome} from '../fused-3x3/model.mjs';
import {solve as solveTwin, statistics as twinStats} from '../fused-3x3/solver.mjs';
import {chambers,fromState,isSolved,turn,virtualPocket} from './model.mjs';

const [small,big]=chambers;
const key=({position,normal})=>position.join(',')+'|'+normal.join(',');
const toTwin=new Map(twinLocal.stickers.map((s,i)=>[key(s),i]));
const lookup=small.stickers.map(s=>toTwin.get(key(s)));
const translate=state=>{
  const normalized=twinLocal.createState();
  lookup.forEach((to,from)=>normalized[to]=lookup[state[from]]);
  return normalized;
};
for(const m of small.moves){
  const t=twinLocal.moves.find(x=>x.label===m.label);
  if(m.map.some((p,i)=>lookup[p]!==t.map[lookup[i]])){
    throw Error('Fused Junior 3×3 chamber moves do not correspond to the fixed-octant solver.');
  }
}
export function statistics(){
  const bigStates=7n*6n*5n*4n*3n*2n*3n**6n;
  const smallGroup=twinStats();
  const smallStates=170659735142400n;
  return {smallStates,bigStates,totalStates:smallStates*bigStates,upperBound:11+smallGroup.upperBound/2};
}
export function solve(input,report=()=>{}){
  const state=fromState(input),result=[];
  report(0,'Restoring the smaller 3×3 chamber');
  if(!small.isSolved(state[0])){
    const normalized=twinHome();normalized[0]=translate(state[0]);
    result.push(...solveTwin(normalized,(f)=>report(f*.76,'Restoring the smaller 3×3 chamber')).map(m=>small.byLabel.get(m.label)));
  }
  report(.8,'Restoring the larger 2×2 chamber');
  const anchor=big.positions.get('-0.5,-0.5,-0.5');
  if(anchor.some(i=>state[1][i]!==i))throw Error('Unreachable Fused Junior anchored corner.');
  if(!big.isSolved(state[1]))result.push(...solvePocketCube(virtualPocket(state[1])).map(label=>big.byLabel.get(label)));
  const replay=fromState(input);
  for(const m of result)if(!turn(replay,m))throw Error('Fused Junior solution contained an illegal turn.');
  if(!isSolved(replay))throw Error('Fused Junior solution failed replay.');
  report(1,'Both chambers verified');
  return result.map(({core,axis,layer,turns,quarter,label})=>({core,axis,layer,turns,quarter,label}));
}
