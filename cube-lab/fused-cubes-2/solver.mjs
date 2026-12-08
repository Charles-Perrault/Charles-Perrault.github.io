import {solvePocketCube} from '../pocket-cube.mjs';
import {chambers,fromState,isSolved,turn,virtualPocket} from './model.mjs';
const local=chambers[1],localMoves=local.moves,id=local.createState(),byLabel=local.byLabel;
const compose=(a,b)=>a.map(i=>b[i]);
const invertWord=w=>w.slice().reverse().map(local.inverse);
const placements=new Map();
for(const [i,{position}] of local.stickers.entries()){
  const k=position.join(',');if(!placements.has(k))placements.set(k,[]);placements.get(k).push(i);
}
const classes=[3,2].map(n=>[...placements.values()].filter(p=>p.length===n&&localMoves.some(m=>p.some(i=>m.map[i]!==i))));
const slotPiece=new Int8Array(54).fill(-1);
classes.flat().forEach((p,i)=>p.forEach(s=>slotPiece[s]=i));
const centerSlots=[...placements.values()].filter(p=>p.length===1).flat();
const occupied=new Set([...classes.flat(2),...centerSlots]),key=state=>String.fromCharCode(...state);
const addr=(a,b,c)=>{
  if(b<a&&b<c)[a,b,c]=[b,c,a];
  else if(c<a&&c<b)[a,b,c]=[c,a,b];
  return (54*a+b)*54+c;
};
const seeds=["U R U' R' F R U R' U' R' F' R","U2 R2 F2 R2 U2 R2 F2 R2"];
let catalogs;
function buildCatalog(kind){
  const word=seeds[kind].split(' ').map(s=>byLabel.get(s));
  const map=word.reduce((p,m)=>compose(p,m.map),id),parts=classes[kind].filter(p=>p.some(i=>map[i]!==i));
  const support=new Set(parts.flat());
  if(parts.length!==3||map.some((v,i)=>support.has(i)?map[map[v]]!==i||slotPiece[v]===slotPiece[i]:v!==i)){
    throw Error('Fused Cubes 2 pure piece seed failed verification.');
  }
  const a=parts[0][0], b=map[a], c=map[b];
  const store=new Map([[addr(a,b,c),word],[addr(a,c,b),invertWord(word)]]),triples=[[a,b,c],[a,c,b]];
  let maxCost=word.length;
  for(const [a,b,c] of triples){
    const path=store.get(addr(a,b,c));
    for(const m of localMoves){
      const next=[m.map[a],m.map[b],m.map[c]],k=addr(...next);
      if(store.has(k))continue;
      const short=[local.inverse(m),...path,m];
      maxCost=Math.max(maxCost,short.length);
      store.set(k,short);triples.push(next);
    }
  }
  if(triples.length!==(kind===0?1890:3520))throw Error('Fused Cubes 2 3-cycle catalogue is incomplete.');
  return {count:triples.length,maxCost,lookup:(a,b,c)=>store.get(addr(a,b,c))};
}
const prepare=()=>catalogs??=[buildCatalog(0),buildCatalog(1)];
let centerTable;
const centerKey=s=>key(centerSlots.map(i=>s[i]));
function centerPlan(state){
  if(!centerTable){
    centerTable=new Map([[centerKey(id),[]]]);
    const queue=[{state:id,word:[]}];
    for(const {state,word} of queue)for(const m of localMoves.filter(m=>m.layer===0)){
      const next=state.slice();local.turn(next,m);const k=centerKey(next);
      if(centerTable.has(k))continue;
      const plan=[local.inverse(m),...word];centerTable.set(k,plan);queue.push({state:next,word:plan});
    }
    if(centerTable.size!==24)throw Error('Fused Cubes 2 center frames are incomplete.');
  }
  const plan=centerTable.get(centerKey(state));
  if(!plan)throw Error('Unreachable asymmetric cube center orientation.');
  return plan;
}
export function statistics(){
  const [c,e]=prepare();centerPlan(id);
  const factorial=n=>Array.from({length:n},(_,i)=>BigInt(i+1)).reduce((a,b)=>a*b,1n);
  const smallStates=factorial(7)*3n**6n,largeStates=24n*smallStates*factorial(12)*2n**11n/2n;
  const maxCenter=Math.max(...Array.from(centerTable.values(),word=>word.length));
  return {smallStates,largeStates,totalStates:smallStates*largeStates,centerFrames:centerTable.size,
    cornerCycles:c.count,edgeCycles:e.count,upperBound:11+maxCenter+1+12*c.maxCost+22*e.maxCost};
}
const parity=(p,slots)=>{
  const perm=slots.map(([i])=>slotPiece[p[i]]);
  return perm.reduce((sum,v,i)=>sum+perm.slice(i+1).filter(x=>v>x).length,0)%2;
};
function bestCycle(catalog,a,b,free){
  let best;
  for(const c of free){
    if(slotPiece[c]===slotPiece[a]||slotPiece[c]===slotPiece[b])continue;
    const word=catalog.lookup(a,b,c);
    if(!best||word.length<best.length)best=word;
  }
  if(!best)throw Error('Fused Cubes 2 insertion has no third piece.');
  return best;
}
function insertion(catalog,a,b,free){
  if(slotPiece[a]!==slotPiece[b])return bestCycle(catalog,a,b,free);
  let best;
  for(const buffer of free){
    if(slotPiece[buffer]===slotPiece[b])continue;
    const word=[...bestCycle(catalog,a,buffer,free),...bestCycle(catalog,buffer,b,free)];
    if(!best||word.length<best.length)best=word;
  }
  return best;
}
function simplify(word){
  const result=[];
  for(const m of word){
    const last=result.at(-1);
    if(last?.face!==m.face){result.push(m);continue;}
    result.pop();
    const n=(last.turns+m.turns+4)%4;
    if(n)result.push(byLabel.get(m.face+(n===3?"'":n===2?'2':'')));
  }
  return result;
}
let near;
function shortSolve(state){
  if(!near){
    near=new Map([[key(id),[]]]);
    for(const a of localMoves){
      const t=id.slice();local.turn(t,a);near.set(key(t),[local.inverse(a)]);
      for(const b of localMoves){
        const s=t.slice();local.turn(s,b);const k=key(s);
        if(!near.has(k))near.set(k,[local.inverse(b),local.inverse(a)]);
      }
    }
  }
  const direct=near.get(key(state));if(direct)return direct;
  for(const a of localMoves){
    const s=state.slice();local.turn(s,a);const path=near.get(key(s));
    if(path)return [a,...path];
    for(const b of localMoves){
      const t=s.slice();local.turn(t,b);const out=near.get(key(t));
      if(out)return [a,b,...out];
    }
  }
}
function halfSolve(state,report=()=>{}){
  if(state.some((v,i)=>!occupied.has(i)&&v!==i)){
    throw Error('Unreachable fixed-region or parity state in a Fused Cubes 2 chamber.');
  }
  const nearPlan=shortSolve(state);if(nearPlan)return nearPlan;
  const plan=[],execute=word=>{for(const m of word){if(!local.turn(state,m))throw Error('Illegal chamber insertion.');plan.push(m);}};
  execute(centerPlan(state));
  if(parity(state,classes[0])!==parity(state,classes[1]))throw Error('Unreachable asymmetric cube parity.');
  if(parity(state,classes[0]))execute([byLabel.get('U')]);
  const tables=prepare();
  for(const [kind,pieces] of classes.entries()){
    const catalog=tables[kind];
    let free=pieces.slice();
    while(free.length>2){
      let fixed=free.find(p=>p.every(i=>state[i]===i));
      if(!fixed){
        let best;
        const slots=free.flat();
        for(const p of free){
          const b=p[0],a=state.indexOf(b),word=insertion(catalog,a,b,slots);
          if(!best||word.length<best.length){best=word;fixed=p;}
        }
        execute(best);
        if(fixed.some(i=>state[i]!==i))throw Error('A chamber insertion failed its exact sticker check.');
      }
      free=free.filter(p=>p!==fixed);
      report(.5*kind+.5*(1-free.length/pieces.length));
    }
    if(free.some(p=>p.some(i=>state[i]!==i))){
      const [[a],[b]]=free,aAt=state.indexOf(a),bAt=state.indexOf(b);
      if(slotPiece[aAt]!==slotPiece[a]||slotPiece[bAt]!==slotPiece[b])throw Error('Unreachable chamber piece permutation.');
      const [c]=pieces.find(p=>p!==free[0]&&p!==free[1]);
      execute(catalog.lookup(aAt,b,c));
      execute(catalog.lookup(b,a,state.indexOf(b)));
    }
    if(pieces.some(p=>p.some(i=>state[i]!==i)))throw Error('Unreachable chamber orientation.');
  }
  return simplify(plan);
}
export function solve(input,report=()=>{}){
  const state=fromState(input),small=chambers[0],result=[];
  const anchor=small.positions.get('-0.5,-0.5,-0.5');
  if(anchor.some(i=>state[0][i]!==i))throw Error('Unreachable Fused Cubes 2 anchored corner.');
  report(0,'Solving the 2×2 chamber');
  if(!small.isSolved(state[0]))result.push(...solvePocketCube(virtualPocket(state[0])).map(label=>small.byLabel.get(label)));
  report(.27,'Restoring the 3×3 chamber and center frame');
  result.push(...halfSolve(state[1],f=>report(.27+.72*f,'Restoring the 3×3 chamber')));
  const replay=fromState(input);
  for(const m of result)if(!turn(replay,m))throw Error('Fused Cubes 2 solution contained an illegal turn.');
  if(!isSolved(replay))throw Error('Fused Cubes 2 solution failed replay.');
  report(1,'Both chambers verified');
  return result.map(({core,axis,layer,turns,quarter,label})=>({core,axis,layer,turns,quarter,label}));
}
