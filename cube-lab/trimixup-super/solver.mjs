import { action, stabilizer, solvePermutation } from '../gear-cube/stabilizer.mjs';
import { home, solved, turn, canTurn, shapeKey, moves, validState, loopPermutation, homePointers, statePointers } from './model.mjs';
const reverse=path=>path.toReversed().map(move=>moves[move].inverse);
let paths, table, words;
function reduce(path) {
  const blocks=[];
  for(const id of path) {
    const move=moves[id], axis=move.kind==='axial'?0:1+move.side;
    if(blocks.at(-1)?.axis!==axis)blocks.push({axis,turns:[0,0,0]});
    const last=blocks.at(-1), index=move.kind==='axial'?move.layer:Number(move.direction===-1);
    last.turns[index]=(last.turns[index]+(axis===0?move.orientation/2:1))%(axis===0?9:2);
    if(last.turns.every(turn=>turn===0))blocks.pop();
  }
  return blocks.flatMap(({axis,turns})=>turns.flatMap((amount,i)=>!amount?[]:[
    axis===0?i*8+amount-1:24+(axis-1)*2+i
  ]));
}
const serialize=state=>String.fromCharCode(...state);
let shallow;
function shortSolve(start) {
  function expand(root, maxDepth, visit) {
    const queue=[{state:root,path:[]}], seen=new Set([serialize(root)]);
    for(const {state,path} of queue) {
      const match=visit(serialize(state),path);
      if(match)return match;
      if(path.length===maxDepth)continue;
      for(let move=0;move<moves.length;move++) {
        const previous=moves[path.at(-1)], nextMove=moves[move];
        if(previous?.kind==='axial'&&nextMove.kind==='axial'&&previous.layer===nextMove.layer)continue;
        if(previous?.inverse===move)continue;
        const next=turn(state,move);
        if(!next)continue;
        const key=serialize(next);
        if(seen.has(key))continue;
        seen.add(key);queue.push({state:next,path:path.concat(move)});
      }
    }
    return null;
  }
  if(!shallow) {
    shallow=new Map();
    expand(home(),2,(key,path)=>{shallow.set(key,reverse(path));return null;});
  }
  return expand(start,2,(key,path)=>shallow.has(key)?path.concat(shallow.get(key)):null);
}
function prepare(report) {
  if(table)return;
  report('Cataloging legal shapes');
  const nodes=[{state:home(),path:[]}];
  paths=new Map([[shapeKey(nodes[0].state),[]]]);
  for(let i=0;i<nodes.length;i++) {
    const {state,path}=nodes[i];
    for(let move=0;move<moves.length;move++) {
      if(!canTurn(state,move))continue;
      const target=turn(state,move), key=shapeKey(target);
      if(paths.has(key))continue;
      const pathTo=[...path,move];
      paths.set(key,pathTo);
      nodes.push({state:target,path:pathTo});
    }
  }
  // Hops out from home along the shape tree, one legal graph edge, and back
  // to home generate every closed walk when followed with its full piece pose.
  const unique=new Map();
  for(const {state,path} of nodes) for(let move=0;move<moves.length;move++) {
    if(!canTurn(state,move))continue;
    const sequence=reduce([...path,move,...reverse(paths.get(shapeKey(turn(state,move))))]);
    if(!sequence.length)continue;
    const map=loopPermutation(sequence);
    if(map.every((target,i)=>target===i))continue;
    const key=map.join(','), saved=unique.get(key);
    if(!saved||sequence.length<saved.sequence.length)unique.set(key,{map,sequence});
  }
  report(`Preparing piece orbits across ${nodes.length} shapes`);
  words=[];
  const generators=[];
  for(const {map,sequence} of [...unique.values()].sort((a,b)=>a.sequence.length-b.sequence.length)) {
    generators.push(...action(map,words.length).map(generator=>({...generator,word:{...generator.word,length:sequence.length}})));
    words.push(sequence);
  }
  table=stabilizer(generators,homePointers);
}
export function solve(state,report=()=>{}) {
  if(!validState(state))throw Error('Invalid Trimixup Super state.');
  if(solved(state))return [];
  const near=shortSolve(state);
  if(near)return near;
  prepare(report);
  const shape=paths.get(shapeKey(state));
  if(!shape)throw Error('Unreachable Trimixup Super shape.');
  const restore=reverse(shape);
  const shaped=restore.reduce(turn,state), current=statePointers(shaped);
  if(current.includes(undefined)||new Set(current).size!==current.length)throw Error('Invalid or overlapping piece poses.');
  const permutation=Uint16Array.from(table.levels[0].paths.get(table.base[0]).map,(_,i)=>i);
  current.forEach((at,i)=>permutation[homePointers[i]]=at);
  report('Solving fully labeled piece poses');
  const actions=solvePermutation(permutation,table,{partial:true});
  const solution=reduce(restore.concat(actions.flatMap(id=>id%2?reverse(words[id>>1]):words[id>>1])));
  const result=solution.reduce((state,move)=>{
    const next=turn(state,move);
    if(!next)throw Error('Solution encountered a blocked turn.');
    return next;
  },state);
  if(!solved(result))throw Error('Exact piece replay did not restore solved.');
  return solution;
}
