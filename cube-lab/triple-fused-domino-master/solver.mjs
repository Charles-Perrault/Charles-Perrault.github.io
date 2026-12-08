import {action,solvePermutation,stabilizer} from '../gear-cube/stabilizer.mjs';
import {axes,classes,destinations,fromState,home,isSolved,inverse,ARM_COUNT,HUB,moves,turn} from './model.mjs';

const key=s=>String.fromCharCode(...s);
const unique=moves.filter(m=>m.axis>=HUB||m.direction<0);
let chain,near;
const base=[ARM_COUNT,ARM_COUNT+3,...classes.flat()];
const prepare=()=>chain??=stabilizer(axes.flatMap((_,i)=>action(destinations[2*i],i)),base);
export function statistics(){
  const {levels}=prepare();
  return {
    labeledStates:levels.reduce((n,l)=>n*BigInt(l.paths.size),1n),
    upperBound:levels.reduce((n,l)=>n+Math.max(...Array.from(l.paths.values(),p=>p.word.length)),0),
    orbitSizes:classes.map(c=>c.length),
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
  const stack=[];
  for(const z of word){
    const a=stack.at(-1);
    if(a?.axis!==z.axis){stack.push(z);continue;}
    stack.pop();
    if(z.axis>=HUB&&a.direction===z.direction)stack.push(inverse(z));
  }
  return stack;
}
export function solve(input,report=()=>{}){
  const state=fromState(input);
  const nearResult=shortSolve(state);
  let plan=nearResult;
  if(!plan){
    report(.15,'Factoring the exact pose group');
    // The export stores a source label at each destination. Invert that
    // convention before sifting by the source→destination generator actions.
    const permutation=state.map((_,i)=>state.indexOf(i));
    plan=simplify(solvePermutation(permutation,prepare(),{maxMoves:Infinity}).map(i=>moves[i]));
  }
  report(.8,'Verifying the physical turns');
  if(!isSolved(plan.reduce(turn,state)))throw Error('Triple Fused Domino Master solution failed legal replay.');
  report(1,'Solution verified');
  return plan;
}
