import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {build} from './model.mjs';
import {diamondMacros} from './macros.mjs';
const solvers=new Map();
function quickPath(state,prepared){
  const {model,machine:{pointers}}=prepared;
  const encode=q=>String.fromCharCode(...pointers(q));
  function scan(initial,find){
    const queue=[{q:initial,path:[]}],seen=new Set([encode(initial)]);
    for(const {q,path} of queue){
      const hit=find(encode(q),path);
      if(hit!==null)return hit;
      if(path.length===2)continue;
      for(let id=0;id<24;id++){
        if((id>>1)===(path.at(-1)>>1))continue;
        const next=model.turn(q,id),key=encode(next);
        if(seen.has(key))continue;
        seen.add(key);queue.push({q:next,path:[...path,id]});
      }
    }
    return null;
  }
  if(!prepared.short){
    prepared.short=new Map();
    scan(model.home(),(key,path)=>{
      prepared.short.set(key,path.slice().reverse().map(id=>id^1));return null;
    });
  }
  return scan(state,(key,path)=>prepared.short.has(key)?path.concat(prepared.short.get(key)):null);
}

export function solve(snapshot,progress=()=>{}){
  const voided=snapshot?.puzzle==='master-skewb-diamond-void';
  if(!solvers.has(voided)){
    const model=build(voided);
    solvers.set(voided,{model,machine:model.group(),chain:null});
  }
  const prepared=solvers.get(voided),{model,machine:{base,actionMaps,pointers}}=prepared;
  const state=model.read(snapshot);
  if(model.solved(state))return [];
  const at=pointers(state);
  if(at.includes(undefined)||new Set(at).size!==at.length)throw Error('Unreachable Master Skewb Diamond state.');
  const quick=quickPath(state,prepared);
  if(quick&&model.solved(quick.reduce(model.turn,state)))return quick;
  if(!prepared.chain){
    progress('Building exact piece stabilizers');
    const elementary=actionMaps.flatMap(action);
    prepared.chain=stabilizer([...elementary,...diamondMacros(elementary)],base);
  }
  progress('Sifting the imported piece positions');
  const target=Uint16Array.from(actionMaps[0],(_,i)=>i);
  at.forEach((p,i)=>{target[base[i]]=p;});
  const raw=solvePermutation(target,prepared.chain,{partial:true,maxMoves:Infinity});
  const blocks=[];
  for(const id of raw){
    const axis=Math.floor(id/6),layer=(id>>1)%3,direction=id%2?-1:1;
    if(blocks.at(-1)?.axis!==axis)blocks.push({axis,powers:[0,0,0]});
    const b=blocks.at(-1);b.powers[layer]=(b.powers[layer]+direction+3)%3;
    if(!b.powers.some(x=>x))blocks.pop();
  }
  const sequence=blocks.flatMap(({axis,powers})=>powers.flatMap((p,layer)=>p?[6*axis+2*layer+Number(p===2)]:[]));
  if(!model.solved(sequence.reduce(model.turn,state)))throw Error('Diamond replay did not restore all labeled pieces.');
  return sequence;
}
