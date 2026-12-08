import {action,stabilizer,solvePermutation,SolverUnreachableError} from '../gear-cube/stabilizer.mjs';
import {axes,pieces,moves,solved,isSolved,matKey,transform,dot,rotate,angle,turn} from './model.mjs';

const geometryKey=(p,m)=>p.v.map(v=>transform(v,m).map(x=>Math.round(x*1e6)).join(',')).sort().join(';');
let model,table;
function groupModel(){
  if(model)return model;
  const reps=[],assigned=pieces.map(p=>p.colored.length===1),bases=[],maps=moves.map(()=>[]);
  for(const [id,piece] of pieces.entries()){
    if(assigned[id])continue;
    const offset=maps[0].length, poses=[solved.poses[id]], keys=new Map([[matKey(poses[0]),0]]), geometry=new Map();
    for(let i=0;i<poses.length;i++){
      const m=poses[i];
      geometry.set(geometryKey(piece,m),geometry.get(geometryKey(piece,m))??m);
      for(const [j,move] of moves.entries()){
        const {n,d}=axes[move.axis], projections=piece.v.map(v=>dot(transform(v,m),n)-d);
        const above=Math.max(...projections)>1e-7;
        if(above&&Math.min(...projections)<-1e-7)throw Error('A reachable Dreidel piece blocks a cut');
        const next=above?m.map(v=>rotate(v,n,angle(move))):m, key=matKey(next);
        if(!keys.has(key)){keys.set(key,poses.length);poses.push(next);}
        maps[j][offset+i]=offset+keys.get(key);
      }
    }
    for(const [i,p] of pieces.entries()){
      if(assigned[i])continue;
      const alignment=geometry.get(geometryKey(p,solved.poses[i]));
      if(!alignment)continue;
      assigned[i]=true;
      reps[i]={offset,keys,alignment};
      bases.push([offset+keys.get(matKey(alignment)),i]);
    }
    if(!assigned[id])throw Error('Cannot classify Dreidel piece');
  }
  if(new Set(bases.map(([i])=>i)).size!==bases.length)throw Error('Duplicate Dreidel home point');
  for(const map of maps)if(new Set(map).size!==map.length)throw Error('Dreidel move is not a permutation');
  model={reps,bases,maps:maps.map(m=>Uint16Array.from(m))};return model;
}
export function movePermutations(){return groupModel().maps.map(m=>Uint16Array.from(m));}
export function prepareSolver(){
  if(table)return table;
  const {bases,maps}=groupModel();
  table=stabilizer(axes.flatMap((_,i)=>action(Uint16Array.from(maps[2*i]),i)),bases.map(([p])=>p));
  return table;
}
const key=state=>String.fromCharCode(...state);
const step=(state, map)=>state.map(i=>map[i]);
let near;
function solveNearby(current,goal,maps){
  // Cache the solved-side table by BFS depth. Expand lazily so direct single
  // turns need only the root and its first shell.
  function walk(root){
    const states=new Map([[key(root),{state:root,word:[]}]]);
    let front=[states.values().next().value],depth=0;
    return {states,get depth(){return depth;},expand(){
      const next=[];
      for(const {state,word} of front)for(let i=0;i<maps.length;i++){
        if(word.length&&(word.at(-1)^1)===i)continue;
        const stateAfter=step(state,maps[i]),k=key(stateAfter);
        if(states.has(k))continue;
        const node={state:stateAfter,word:[...word,i]};states.set(k,node);next.push(node);
      }
      front=next;depth++;
    }};
  }
  near??=walk(goal);
  const target=walk(current);
  for(let total=0;total<=6;total++){
    const left=Math.floor(total/2),right=total-left;
    while(near.depth<left)near.expand();
    while(target.depth<right)target.expand();
    for(const [k,{word}] of target.states){
      const hit=near.states.get(k)?.word;
      if(hit&&hit.length<=left&&word.length<=right)return [...word,...hit.slice().reverse().map(i=>i^1)];
    }
  }
}
function simplify(indices){
  const reduced=[];
  for(const i of indices){
    const axis=i>>1,period=axis<6?4:6,last=reduced.at(-1);
    if(last?.axis===axis){
      last.power=(last.power+(i%2?1:-1)+period)%period;
      if(!last.power)reduced.pop();
    }else reduced.push({axis,power:i%2?1:period-1});
  }
  return reduced.flatMap(({axis,power})=>{
    const p=axis<6?4:6, n=Math.min(power,p-power);
    return Array(n).fill(moves[2*axis+Number(power<=p/2)]);
  });
}
// Sift only the physical home points. A nontrivial residual action on
// hypothetical oriented poses does not matter once all actual pieces are
// back at home. No inverse scramble is consumed.
export function solve(state){
  const {reps,bases,maps}=groupModel(),perm=new Uint16Array(maps[0].length);
  for(const [point,id] of bases){
    const {offset,alignment,keys}=reps[id];
    const pose=alignment.map(v=>transform(v,state.poses[id])), current=keys.get(matKey(pose));
    if(current===undefined)throw new SolverUnreachableError();
    perm[point]=offset+current;
  }
  if(pieces.some((p,i)=>p.colored.length===1&&
    Math.abs(dot(axes[p.colored[0].tag].n, transform(axes[p.colored[0].tag].n,state.poses[i]))-1)>1e-7)){
    throw new SolverUnreachableError();
  }
  const goal=Uint16Array.from(bases,([point])=>point);
  const nearby=solveNearby(goal.map(point=>perm[point]),goal,maps);
  const indices=nearby??solvePermutation(perm,prepareSolver(),{partial:true,maxMoves:Infinity});
  const result=simplify(indices);
  for(const move of result){state=turn(state,move);if(!state)throw new SolverUnreachableError();}
  if(!isSolved(state))throw new SolverUnreachableError();
  return result;
}
