import {home,moves,moving,normalize,normalMove,physicalMove,solved,turn,validState} from './model.mjs';
export const key=state=>String.fromCharCode(...state.poses,state.sense+1);
let table;
// Each legal transition is reversible with the opposite sense because the
// mechanism toggles after every quarter turn. Whole cube rotations preserve
// physical clockwise sense, so normalized transitions are exact.
export function buildTable(){
 if(table)return table;
 const root=home(),queue=[root],back=new Map([[key(root),{move:-1,depth:0}]]);
 let diameter=0;
 for(const state of queue){
  const {depth}=back.get(key(state));
  for(let id=0;id<moves.length;id++){
   const moved=turn(state,id);
   if(!moved)continue;
   const next=normalize(moved), code=key(next);
   if(back.has(code))continue;
   back.set(code,{move:normalMove(moves[id].inverse,moved),depth:depth+1});
   diameter=Math.max(diameter,depth+1);
   queue.push(next);
  }
 }
 return table={back,diameter};
}
export function solve(state,report=()=>{}){
 if(!validState(state))throw Error('Import needs eight nonoverlapping corner poses and the next legal turn direction.');
 if(!table)report('Building the exact alternating solution table');
 const {back}=buildTable(),path=[];
 while(true){
  const item=back.get(key(normalize(state)));
  if(!item)throw Error('These corners or latch cannot arise under alternating turns.');
  if(item.move===-1)break;
  const id=physicalMove(item.move,state);
  if(!moving(state,id))throw Error('The alternating replay violated the direction latch.');
  path.push(id);state=turn(state,id);
 }
 if(!solved(state))throw Error('Alternating replay did not solve.');
 return path;
}
