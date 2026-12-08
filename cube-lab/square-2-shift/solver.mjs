import {solveSquare2} from '../square-1/square2-solver.mjs';
import {asSquare2,phase,pieces,solved,turn} from './model.mjs';
export function solveShift(state,report=()=>{}){
  if(state?.length!==pieces.length||!state.every(q=>Array.isArray(q)&&q.length===4&&q.every(Number.isFinite)&&
    Math.abs(Math.hypot(...q)-1)<1e-7))throw Error('Invalid Square-2 Shift snapshot.');
  if(solved(state))return [];
  let prefix=[],aligned=state;
  const k=phase(state);
  if(k%2){
    const m={axis:2,steps:k===1?-1:1};
    aligned=turn(state,m);if(!aligned)throw Error('Could not align the side pivot.');
    prefix=[m];
  }
  const square=asSquare2(aligned);
  report(.25,'Matching the aligned Square-2 wedges');
  const middle=solveSquare2(square).flatMap(({moves})=>moves.flatMap(m=>m.slash?[{axis:2,steps:2}]:
    [m.top?{axis:0,steps:m.top}:null,m.bottom?{axis:1,steps:-m.bottom}:null].filter(Boolean)));
  const plan=[...prefix,...middle];
  let replay=state;
  for(const m of plan){
    replay=turn(replay,m);if(!replay)throw Error('Square-2 Shift replay crossed a blocked cut.');
  }
  if(!solved(replay))throw Error('Square-2 Shift geometric replay did not solve.');
  report(1,'Solution verified');return plan;
}
