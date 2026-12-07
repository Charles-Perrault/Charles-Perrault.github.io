import {home,keyOf,moves,solved,turn,validate} from './model.mjs';

// The half turns are self-inverse. A reverse BFS records the first move
// toward the goal for every legal position, giving an optimal state-only solve.
let cache;
function buildTable() {
  if(cache)return cache;
  const queue=[home], table=new Map([[keyOf(home),{first:null,distance:0}]]);
  for (let cursor=0;cursor<queue.length;cursor++) {
    const state=queue[cursor],distance=table.get(keyOf(state)).distance+1;
    for (let first=0;first<moves.length;first++) {
      const next=turn(state,first),key=keyOf(next);
      if(table.has(key))continue;
      table.set(key,{first,distance});queue.push(next);
    }
  }
  return cache={queue,table};
}

export function solveFloppy(input) {
  validate(input);
  const {table}=buildTable(), result=[];
  let state=input, step=table.get(keyOf(state));
  if(!step)throw new Error('Unreachable Floppy Cube parity.');
  while(step.first!==null){
    result.push(step.first); state=turn(state,step.first);
    const next=table.get(keyOf(state));
    if(next?.distance!==step.distance-1)throw new Error('The Floppy Cube lookup failed replay.');
    step=next;
  }
  if(!solved(state))throw new Error('The Floppy Cube solution did not reach solved.');
  return result;
}

export function chooseScramble(random=Math.random) {
  const {queue}=buildTable();
  const sample=queue[1+Math.floor(random()*(queue.length-1))];
  return solveFloppy(sample).reverse();
}
