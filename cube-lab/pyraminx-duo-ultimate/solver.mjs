import {moves,turn,createState,stateKey,isSolved,fromState} from './model.mjs';
const tables=new Map();
function prepare(variant){
  if(tables.has(variant))return tables.get(variant);
  const home=createState(variant), front=[{state:home,depth:0}];
  const back=new Map([[stateKey(home),{move:null,depth:0}]]);
  let diameter=0;
  for(const {state,depth} of front)for(const [i,m] of moves.entries()){
    const next=turn(state,m),key=stateKey(next);
    if(back.has(key))continue;
    const d=depth+1;
    back.set(key,{move:moves[i^1],depth:d});front.push({state:next,depth:d});
    diameter=Math.max(diameter,d);
  }
  const result={back,diameter};tables.set(variant,result);return result;
}
export function statistics(variant='ultimate'){
  const {back,diameter}=prepare(variant);
  return {positions:back.size,diameter};
}
export function solve(input,variant='ultimate',report=()=>{}){
  let state=fromState(input,variant);
  report(undefined,'Building the complete distance table');
  const {back}=prepare(variant),word=[];
  for(;;){
    const entry=back.get(stateKey(state));
    if(!entry)throw Error('Unreachable Pyraminx Duo sticker arrangement.');
    if(!entry.move)break;
    word.push(entry.move);state=turn(state,entry.move);
  }
  if(!isSolved(state,variant)||!isSolved(word.reduce(turn,fromState(input,variant)),variant))throw Error('Pyraminx Duo solution failed replay.');
  report(1,'Solution verified');
  return word;
}
