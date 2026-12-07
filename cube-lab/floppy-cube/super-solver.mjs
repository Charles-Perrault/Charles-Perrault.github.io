import { canSuperTurn, cornersOf, shapeCode, shapeNext, superHome, superInverse, superMoves, superSolved, superTurn, validateSuper } from './super-model.mjs';

const SHAPES=12**4, REACHABLE=3041280, HOME=256*shapeCode(superHome.corners);
let table;
function build(report){
  const transitions=new Int16Array(12*SHAPES).fill(-1);
  for(let shape=0;shape<SHAPES;shape++){
    const corners=cornersOf(shape);
    if(new Set(corners).size!==4)continue;
    for(let id=0;id<12;id++)transitions[12*shape+id]=shapeNext(corners,id);
  }
  const edge=Uint8Array.from({length:12*256},(_,i)=>{
    const {side,amount}=superMoves[i>>8], shift=2*side, value=i&255;
    return (value&~(3<<shift))|((((value>>shift&3)+amount+4)%4)<<shift);
  });
  const queue=new Uint32Array(REACHABLE), lookup=new Uint8Array(256*SHAPES).fill(255);
  queue[0]=HOME;lookup[HOME]=254;
  const histogram=[1];
  let tail=1, levelEnd=1, depth=1, hit=0;
  for(let head=0;head<tail;head++){
    const state=queue[head], start=12*(state>>8), ori=state&255;
    for(let id=0;id<12;id++){
      const nextShape=transitions[start+id];
      if(nextShape<0)continue;
      const next=256*nextShape+edge[256*id+ori];
      if(lookup[next]!==255)continue;
      lookup[next]=superInverse(id);queue[tail++]=next;hit++;
    }
    if(head+1===levelEnd){if(hit)histogram[depth++]=hit;levelEnd=tail;hit=0;}
    if(head%32768===0)report?.(head/REACHABLE,'Building optimal Super Floppy lookup');
  }
  if(tail!==REACHABLE||histogram.length!==16)throw new Error('Super Floppy reachability verification failed.');
  return {lookup, histogram};
}
export const superHistogram=()=> (table??=build()).histogram.slice();
export function solveSuper(input,report){
  validateSuper(input);
  if(superSolved(input))return [];
  report?.(0,'Preparing Super Floppy solution');
  const {lookup}=table??=build(report), result=[];
  let state=input;
  while(!superSolved(state)){
    const id=lookup[shapeCode(state.corners)*256+state.edgeTurns];
    if(id>11||result.length>=15)throw new Error('Super Floppy lookup failed replay.');
    result.push(id);state=superTurn(state,id);
  }
  report?.(1,'Super Floppy solution ready');
  return result;
}
export function chooseSuperScramble(state,random=Math.random,length=24){
  const output=[];
  for(let i=0;i<length;i++){
    const legal=superMoves.filter(({id,side})=>
      side!==superMoves[output.at(-1)]?.side&&canSuperTurn(state,id));
    if(!legal.length)break;
    const {id}=legal[Math.floor(random()*legal.length)];
    output.push(id);state=superTurn(state,id);
  }
  return output;
}
