import {axes,phase,NEUTRAL,solved,turn,read,write} from './model.mjs';
export function solve(state,progress=()=>{}){
  state=read(write(state));
  let q=state, result=[];
  const active=axes.map((_,i)=>i).filter(i=>phase(q,i)!==NEUTRAL);
  while(active.length){
    let freed=false;
    for(const [i,axis] of active.entries()){
      const move={axis,from:phase(q,axis),to:NEUTRAL};
      const next=turn(q,move);
      if(!next)continue;
      q=next;active.splice(i,1);result.push(move);freed=true;
      progress(result.length,result.length+active.length);
      break;
    }
    if(!freed)throw Error('No legal neutral reset remains. This imported arrangement is not reachable in the bandaged model.');
  }
  if(!solved(q)||!solved(result.reduce((s,m)=>turn(s,m),state)))throw Error('8 Birdies replay did not restore all pieces.');
  return result;
}
