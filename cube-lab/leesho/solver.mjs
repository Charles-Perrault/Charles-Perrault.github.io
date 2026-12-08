import {home,moves,solved,turn,validState} from './model.mjs';
let table;
export function buildTable(){
 if(table)return table;
 const step=new Int8Array(65536).fill(-1),length=new Uint8Array(65536).fill(255),queue=[home()];
 length[home()]=0;
 let diameter=0;
 for(const state of queue)for(let id=0;id<moves.length;id++){
  const next=turn(state,id);
  if(length[next]!==255)continue;
  length[next]=length[state]+1;step[next]=moves[id].inverse;
  diameter=Math.max(diameter,length[next]);queue.push(next);
 }
 return table={step,length,diameter,count:queue.length};
}
export function solve(state,report=()=>{}){
 if(!validState(state))throw Error('An import needs exactly eight marbles of each color.');
 if(!table)report('Preparing all two-track color arrangements');
 const {step}=buildTable(),path=[];
 while(!solved(state)){
  const id=step[state];if(id<0)throw Error('This color arrangement cannot be made by sliding the tracks.');
  path.push(id);state=turn(state,id);
 }
 return path;
}
