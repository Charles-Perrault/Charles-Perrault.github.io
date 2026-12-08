import {moves,destinations,turn,createState,fromState,isSolved,isCanonical,stickers} from './model.mjs';
const identity=createState(), key=state=>String.fromCharCode(...state);
const invert=word=>word.slice().reverse().map(i=>i^1);
const apply=(state,word)=>word.reduce((s,i)=>turn(s,moves[i]),state);
const publicMoves=ids=>ids.map(i=>moves[i]);
const permute=(state,map)=>{const next=state.slice();map.forEach((dst,src)=>next[dst]=state[src]);return next;};
const wingSlots=stickers.filter(s=>s.wing).map(s=>s.id);
const wingIndex=new Map(wingSlots.map((id,i)=>[id,i]));
const wingMoves=destinations.map(p=>wingSlots.map(id=>wingIndex.get(p[id])));
const tipMoves=destinations.slice(0,12).map(p=>Array.from({length:8},(_,i)=>Math.floor(p[i*6]/6)));
const tipPerm=state=>Uint8Array.from({length:8},(_,i)=>Math.floor(state[6*i]/6));
const cycleKey=([a,b,c])=>a<b&&a<c?key([a,b,c]):b<c?key([b,c,a]):key([c,a,b]);
let tipWords,wingWords,near;
function tipTable(){
  if(tipWords)return tipWords;
  const state=tipPerm(identity), atHome={state,word:[]};
  const queue=[atHome],paths=new Map([[key(state),atHome.word]]);
  for(const {state,word} of queue)for(const [i,map] of tipMoves.entries()){
    const next=permute(state,map),id=key(next);
    if(paths.has(id))continue;
    const path=[i^1,...word];paths.set(id,path);queue.push({state:next,word:path});
  }
  if(paths.size!==40320)throw Error('Dino Star Plus did not generate all tip permutations.');
  return tipWords=paths;
}
function wingTable(){
  if(wingWords)return wingWords;
  // [DLB, B DLF B′]: two conjugate cap twists commute on the tips and
  // their wing actions overlap at one slot, producing a single wing 3-cycle.
  const seed=[12,8,14,9,13,8,15,9], inverse=invert(seed);
  const paths=new Map(),queue=[];
  for(const word of [seed,inverse]){
    let map=wingSlots.map((_,i)=>i);
    for(const i of word)map=map.map(j=>wingMoves[i][j]);
    const a=map.findIndex((v,i)=>v!==i),b=map[a],c=map[b];
    const triple=[a,b,c];
    if(new Set(triple).size!==3||map[c]!==a||map.some((v,i)=>v!==i&&!triple.includes(i)))throw Error('Invalid Dino Star Plus 3-cycle.');
    const p=apply(identity,word);
    if(stickers.some(s=>!s.wing&&p[s.id]!==s.id))throw Error('A Dino Star Plus 3-cycle disturbed a tip.');
    paths.set(cycleKey(triple),word);queue.push(triple);
  }
  for(const triple of queue){
    const word=paths.get(cycleKey(triple));
    for(const [i,map] of wingMoves.entries()){
      const next=triple.map(x=>map[x]),id=cycleKey(next);
      if(paths.has(id))continue;
      paths.set(id,[i^1,...word,i]);queue.push(next);
    }
  }
  if(paths.size!==4048)throw Error('Dino Star Plus did not generate all wing 3-cycles.');
  return wingWords=paths;
}
export function statistics(){
  const tips=tipTable(), wings=wingTable();
  const maxTipMoves=Math.max(...Array.from(tips.values(),w=>w.length));
  const maxWingCycle=Math.max(...Array.from(wings.values(),w=>w.length));
  const factorial=n=>Array.from({length:n},(_,i)=>BigInt(i+1)).reduce((a,b)=>a*b,1n);
  return {
    tipPermutations:tips.size,wingCycles:wings.size,
    labeledStates:factorial(8)*3n**8n*factorial(24)/2n,
    upperBound:maxTipMoves+8+22*maxWingCycle,
  };
}
function shortSolve(state){
  if(!near){
    near=new Map([[key(identity),[]]]);
    for(let a=0;a<moves.length;a++){
      const s=turn(identity,moves[a]), tag=key(s);if(!near.has(tag))near.set(tag,[a^1]);
      for(let b=0;b<moves.length;b++){
        const k=key(turn(s,moves[b]));if(!near.has(k))near.set(k,[b^1,a^1]);
      }
    }
  }
  let found=near.get(key(state));if(found)return found;
  for(let a=0;a<moves.length;a++){
    const s=turn(state,moves[a]);found=near.get(key(s));
    if(found)return [a,...found];
    for(let b=0;b<moves.length;b++){
      found=near.get(key(turn(s,moves[b])));
      if(found)return [a,b,...found];
    }
  }
}
function simplify(ids){
  const terms=[];
  for(const i of ids){
    const axis=i>>1,period=axis<6?4:3,last=terms.at(-1);
    const power=i%2?1:period-1;
    if(last?.axis===axis){
      last.power=(last.power+power)%period;
      if(!last.power)terms.pop();
    }else terms.push({axis,power});
  }
  return terms.flatMap(({axis,power})=>{
    const p=axis<6?4:3;
    return Array(Math.min(power,p-power)).fill(axis*2+Number(power<=p/2));
  });
}
export function solve(input,report=()=>{}){
  const state=fromState(input);
  if(isSolved(state))return [];
  let current=state, plan=shortSolve(state);
  if(!plan){
    report(0,'Placing the eight tips');
    plan=tipTable().get(key(tipPerm(state)))?.slice();
    if(!plan)throw Error('Unreachable Dino Star Plus tip placement.');
    current=apply(current,plan);
    const oriented=o=>[0,1,2].every(i=>current[6*o+i]===6*o+i);
    for(let o=0;o<8;o++){
      if(oriented(o))continue;
      const a=2*(o+6);current=turn(current,moves[a]);
      if(oriented(o)){plan.push(a);continue;}
      current=turn(current,moves[a]);
      if(!oriented(o))throw Error('Unreachable Dino Star Plus tip orientation.');
      plan.push(a^1);
    }
    const words=wingTable();
    while(!isCanonical(current)){
      const p=wingSlots.map(id=>wingIndex.get(current[id]));
      const wrong=p.flatMap((piece,slot)=>piece===slot?[]:[slot]);
      if(wrong.length<3)throw Error('Unreachable Dino Star Plus wing parity.');
      let chosen=null,best=Infinity;
      for(const i of wrong){
        const a=p.indexOf(i);
        for(const b of wrong){
          if(b===a||b===i)continue;
          const word=words.get(cycleKey([a,i,b]));
          const fixed=1+Number(p[i]===b)+Number(p[b]===a);
          const score=word.length/fixed;
          if(score<best){best=score;chosen=word;}
        }
      }
      current=apply(current,chosen);plan.push(...chosen);
      report(.25+.75*(24-wrong.length)/24,'Restoring the wings without disturbing the tips');
    }
  }
  plan=simplify(plan);
  if(!isCanonical(apply(state,plan)))throw Error('Dino Star Plus solution failed verification.');
  report(1,'Solution verified');
  return publicMoves(plan);
}
