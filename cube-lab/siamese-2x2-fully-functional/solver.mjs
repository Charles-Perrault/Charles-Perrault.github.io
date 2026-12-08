import {action,solvePermutation,stabilizer} from '../gear-cube/stabilizer.mjs';
import {axes,destinations,fromState,home,HUB,inverse,isExact,moves,turn} from './model.mjs';

const key=p=>String.fromCharCode(...p);
const unique=moves.filter(m=>m.axis<HUB||m.direction<0);
let chain,near;
const prepare=()=>chain??=stabilizer(axes.flatMap((_,i)=>action(destinations[2*i],i)),[...home()]);
export function statistics(){
  const {levels}=prepare();
  return {
    labeledStates:levels.reduce((n,l)=>n*BigInt(l.paths.size),1n),
    upperBound:levels.reduce((n,l)=>n+Math.max(...Array.from(l.paths.values(),p=>p.word.length)),0),
  };
}
function shortSolve(state){
  if(!near){
    const start=home();near=new Map([[key(start),[]]]);
    for(const a of unique)for(const b of [null,...unique]){
      const k=key(b?turn(turn(start,a),b):turn(start,a)),w=b?[inverse(b),inverse(a)]:[inverse(a)];
      if((near.get(k)?.length??Infinity)>w.length)near.set(k,w);
    }
  }
  const p=near.get(key(state));if(p)return p;
  for(const a of unique){
    const s=turn(state,a),found=near.get(key(s));if(found)return [a,...found];
  }
  for(const a of unique)for(const b of unique){
    const out=near.get(key(turn(turn(state,a),b)));if(out)return [a,b,...out];
  }
}
function simplify(word){
  const out=[];
  for(let i=0;i<word.length;){
    const a=word[i].axis,period=a<HUB?4:2;
    let j=i,s=0;
    while(j<word.length&&word[j].axis===a)s+=word[j++].direction;
    const n=(s%period+period)%period;
    if(n===3)out.push({axis:a,direction:-1});
    else for(let k=0;k<n;k++)out.push({axis:a,direction:1});
    i=j;
  }
  return out.length<word.length?simplify(out):out;
}
export function solve(input,report=()=>{}){
  const state=fromState(input);
  let plan=shortSolve(state);
  if(!plan){
    report(.2,'Factoring the legal Siamese corner group');
    const permutation=state.map((_,i)=>state.indexOf(i));
    plan=simplify(solvePermutation(permutation,prepare(),{maxMoves:Infinity}).map(i=>moves[i]));
  }
  report(.8,'Verifying the physical turns');
  if(!isExact(plan.reduce(turn,state)))throw Error('Siamese 2×2 Fully Functional solution failed legal replay.');
  report(1,'Solution verified');
  return plan;
}
