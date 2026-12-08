import { CompyCube, corners, moves } from './model.mjs';
import { dinoDestinations as destinations } from '../dino-cube/model.mjs';

const invert=({corner,direction})=>({corner,direction:-direction});
const cyclicKey=([a,b,c])=>a<b&&a<c?''+[a,b,c]:b<c?''+[b,c,a]:''+[c,a,b];
function add(word, move){
  if(word.at(-1)?.corner!==move.corner)word.push(move);
  else if(word.pop().direction===move.direction)word.push(invert(move));
}
let cycles, basis;
function edgeWords(){
  if(cycles)return cycles;
  const words=new Map(),queue=[];
  for(const [i,m] of moves.entries()){
    const p=destinations[i], a=p.findIndex((x,j)=>x!==j), b=p[a], c=p[b];
    const tag=cyclicKey([a,b,c]);
    words.set(tag,[m]);queue.push([a,b,c]);
  }
  for(const triple of queue)for(const [i,m] of moves.entries()){
    const next=triple.map(slot=>destinations[i][slot]), tag=cyclicKey(next);
    if(words.has(tag))continue;
    const word=[];
    for(const n of [invert(m),...words.get(cyclicKey(triple)),m])add(word,n);
    words.set(tag,word);queue.push(next);
  }
  if(words.size!==440)throw Error('Expected each oriented Compy edge triple.');
  return cycles=words;
}

export function tipRouting(){
  if(basis)return basis;
  const macros=[];
  for(let a=0;a<8;a++)for(let b=a+1;b<8;b++){
    if(corners[a].filter((v,i)=>v!==corners[b][i]).length!==1)continue;
    for(const da of [1,-1])for(const db of [1,-1]){
      const word=Array.from({length:5},()=>[{corner:a,direction:da},{corner:b,direction:db}]).flat();
      const cube=new CompyCube();
      word.forEach(move=>cube.turn(move));
      if(!cube.edges.canonical)throw Error('A Compy tip macro unexpectedly moved an edge.');
      macros.push({word,a,b,da:cube.twists[a],db:cube.twists[b]});
    }
  }
  const n=3**8,prev=new Int16Array(n).fill(-1), step=new Int8Array(n);
  prev[0]=0;
  const queue=[0];
  const strides=Array.from({length:8},(_,i)=>3**i);
  const digit=(s,i)=>Math.floor(s/strides[i])%3;
  for(const s of queue)for(const [i,{a,b,da,db}] of macros.entries()){
    const x=digit(s,a),y=digit(s,b);
    const next=s+strides[a]*((x+da)%3-x)+strides[b]*((y+db)%3-y);
    if(prev[next]>=0)continue;
    prev[next]=s; step[next]=i; queue.push(next);
  }
  if(queue.length!==n)throw Error('Compy tip macros did not reach all independent orientations.');
  return basis={macros,prev,step,encode:ts=>ts.reduce((s,t,j)=>s+t*strides[j],0)};
}

export function solveCompy(state, report=()=>{}){
  if(!state?.permutation||!state?.twists)throw TypeError('Missing Compy Cube state.');
  const model=new CompyCube(state.permutation,state.twists), plan=[];
  if(model.solved)return plan;
  const play=word=>{for(const move of word){model.turn(move);add(plan,move);}};
  const words=edgeWords();
  while(!model.edges.canonical){
    const p=model.edges.permutation, wrong=p.flatMap((piece,slot)=>piece===slot?[]:[slot]);
    let best, score=Infinity;
    for(const goal of wrong){
      const from=p.indexOf(goal);
      for(const b of wrong){
        if(b===from||b===goal)continue;
        const word=words.get(cyclicKey([from,goal,b]));
        const cost=word.length-3*(1+Number(p[goal]===b)+Number(p[b]===from));
        if(cost<score){best=word;score=cost;}
      }
    }
    if(!best)throw Error('Compy edge parity failed.');
    play(best);report(.65*(1-wrong.length/12),'Placing Compy edges');
  }
  report(.7,'Orienting the corner caps');
  if(model.twists.some(t=>t)){
    const {macros,prev,step,encode}=tipRouting();
    for(let k=encode(model.twists);k;k=prev[k]){
      const word=macros[step[k]].word;
      play(word.slice().reverse().map(invert));
    }
  }
  const replay=new CompyCube(state.permutation,state.twists);
  if(!plan.every(m=>replay.turn(m))||!model.solved||!replay.solved)
    throw Error('Compy Cube solve failed legal replay.');
  report(1,'Verified all turns');
  return plan;
}
