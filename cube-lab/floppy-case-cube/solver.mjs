import {home,moves,options,pieces,singleTurn,solved,turn,valid} from './model.mjs';

const key=s=>String.fromCharCode(...s);
let table;
export function compile(){
  if(table)return table;
  let oriented=0;
  for(const part of pieces.keys()){
    const startup=[0],seen=new Set(startup);
    for(const q of startup)for(const m of moves.keys()){
      const next=singleTurn(part,q,m);
      if(next===null)throw Error('A reachable pose crosses a Floppy Case cut.');
      if(singleTurn(part,next,m)!==q)throw Error('Floppy Case cut inversion failed.');
      if(!seen.has(next)){seen.add(next);startup.push(next);}
    }
    oriented+=seen.size;
  }
  const root=home(),index=new Map([[key(root),{back:-1,m:-1}]]),list=[root];
  for(const state of list)for(const m of options(state)){
    const target=turn(state,m),label=key(target);
    if(index.has(label))continue;
    index.set(label,{back:key(state),m});
    list.push(target);
  }
  return table={index,oriented,count:list.length};
}
export function solve(state,report=()=>{}){
  if(!valid(state))throw Error('Malformed Floppy Case Cube snapshot.');
  if(solved(state))return [];
  report(.3,'Looking up the shortest legal turn sequence');
  const {index}=compile(),option=index.get(key(state));
  if(!option)throw Error('This state cannot be reached with the six Floppy Case turns.');
  const plan=[];
  for(let node=option;node.m!==-1;node=index.get(node.back))plan.push(node.m);
  const replay=plan.reduce((s,m)=>s&&turn(s,m),state);
  if(!replay||!solved(replay))throw Error('Floppy Case Cube legal replay did not restore solved.');
  report(1,'Solution verified');
  return plan;
}
