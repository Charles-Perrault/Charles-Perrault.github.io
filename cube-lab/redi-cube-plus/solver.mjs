import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {axes,group,home,labeledSolved,read,solved,turn,write} from './model.mjs';
import {rediPlusMacros} from './macros.mjs';
let algebra;
function quickPath(state,prepared){
  const {pointers}=prepared;
  const encode=q=>String.fromCharCode(...pointers(q));
  function scan(initial,find){
    const queue=[{q:initial,path:[]}],seen=new Set([encode(initial)]);
    for(const {q,path} of queue){
      const hit=find(encode(q),path);
      if(hit!==null)return hit;
      if(path.length===2)continue;
      for(let id=0;id<28;id++){
        if(id===(path.at(-1)^1)&&path.length)continue;
        const next=turn(q,id),key=encode(next);
        if(seen.has(key))continue;
        seen.add(key);queue.push({q:next,path:[...path,id]});
      }
    }
    return null;
  }
  if(!prepared.short){
    prepared.short=new Map();
    scan(home(),(key,path)=>{
      prepared.short.set(key,path.slice().reverse().map(id=>id^1));return null;
    });
  }
  return scan(state,(key,path)=>prepared.short.has(key)?path.concat(prepared.short.get(key)):null);
}
function simplify(raw){
  const blocks=[];
  for(const id of raw){
    const axis=id>>2, side=(id>>1)%2, direction=id%2?-1:1, order=axes[axis].order;
    if(blocks.at(-1)?.axis!==axis)blocks.push({axis,powers:[0,0],order});
    const b=blocks.at(-1);b.powers[side]=(b.powers[side]+direction+order)%order;
    if(!b.powers.some(x=>x))blocks.pop();
  }
  return blocks.flatMap(({axis,powers,order})=>powers.flatMap((p,side)=>{
    const positive=4*axis+2*side;
    if(!p)return [];
    if(p===order-1)return [positive^1];
    if(p===2&&order===4)return [positive,positive];
    return [positive];
  }));
}
export function solve(state,progress=()=>{}){
  state=read(write(state));
  if(solved(state))return [];
  algebra??=group();
  const {base,actionMaps,pointers}=algebra;
  const at=pointers(state);
  if(at.includes(undefined)||new Set(at).size!==at.length)throw Error('Unreachable Redi Cube Plus state.');
  const quick=quickPath(state,algebra);
  if(quick&&solved(quick.reduce(turn,state)))return quick;
  if(!algebra.chain){
    progress('Building exact sticker stabilizers');
    const elementary=actionMaps.flatMap(action);
    // Stabilize the small corner-orientation orbits first. Fixing those
    // coordinates early yields much shorter Schreier words on the petals.
    const seen=new Set(), orbits=[];
    for(const p of base){
      if(seen.has(p))continue;
      const orbit=[p];seen.add(p);
      for(const current of orbit)for(const map of actionMaps){
        const next=map[current];
        if(!seen.has(next)){seen.add(next);orbit.push(next);}
      }
      orbits.push(orbit);
    }
    const order=orbits.sort((a,b)=>a.length-b.length).flat();
    algebra.chain=stabilizer([...elementary,...rediPlusMacros(elementary,800,orbits,50)],order);
  }
  progress('Sifting the imported sticker positions');
  const target=Uint16Array.from(actionMaps[0],(_,i)=>i);
  at.forEach((p,i)=>{target[base[i]]=p;});
  const solution=simplify(solvePermutation(target,algebra.chain,{partial:true,maxMoves:Infinity}));
  if(!labeledSolved(solution.reduce(turn,state)))throw Error('Redi Plus replay did not solve every sticker.');
  return solution;
}
