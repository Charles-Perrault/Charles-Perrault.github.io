import {solvePocketCube} from '../pocket-cube.mjs';
import {fromState,virtualCube,moveFromLabel,turn,isSolved} from './model.mjs';

export function solve(snapshot,progress=()=>{}){
  const state=fromState(snapshot);
  if(isSolved(state))return [];
  progress(undefined,'Solving the shape carriers');
  const plan=solvePocketCube(virtualCube(state)).map(moveFromLabel);
  let replay=state;
  for(const move of plan){
    replay=turn(replay,move);
    if(!replay)throw Error('The shape solver returned an illegal move.');
  }
  if(!isSolved(replay))throw Error('The shape solution did not restore all eight carriers.');
  progress(1,'Shape and colors verified');
  return plan;
}
