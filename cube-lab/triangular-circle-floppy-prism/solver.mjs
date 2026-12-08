import {home,key,moves,solved,turn,validState} from './model.mjs';
let cache;
export function buildTable(){
 if(cache)return cache;
 const start=home(), seen=new Map([[key(start),-1]]), states=[start];
 for(const state of states) for(let id=0;id<moves.length;id++){
  const next=turn(state,id);
  if(!next)continue;
  const code=key(next);
  if(seen.has(code))continue;
  seen.set(code,moves[id].inverse);states.push(next);
 }
 cache=seen;
 return cache;
}
export function solve(state,report=()=>{}){
 if(!validState(state))throw Error('Invalid Triangular Circle Floppy Prism pose.');
 if(solved(state))return [];
 if(!cache)report('Preparing the exact position table');
 const table=buildTable(), path=[];
 for(;;){
  const move=table.get(key(state));
  if(move===undefined)throw Error('Unreachable Triangular Circle Floppy Prism pose.');
  if(move===-1)break;
  path.push(move);state=turn(state,move);
  if(!state)throw Error('Blocked turn in Triangular Circle Floppy Prism replay.');
 }
 if(!solved(state))throw Error('Triangular Circle Floppy Prism replay did not solve.');
 return path;
}
