import { ArchivedSkewbCompy, capSlots, corners, moveIndex, destinations, faces, moves, pieceOf, SkewbCompy, stickerOrbits } from './model.mjs';
import { cornerTwistSeed, seeds } from './macros.mjs';

import { reduceLayers } from './optimize.mjs';
const identity=faces.map((_,i)=>i);
const inverse=a=>{const b=[];a.forEach((j,i)=>{b[j]=i;});return b;};
const reverse=word=>word.slice().reverse().map(m=>m^1);
const compose=(a,b)=>a.map(i=>b[i]);
const effect=word=>word.reduce((p,i)=>compose(p,destinations[i]),identity);
const normalizeCycle=([a,b,c])=>a<b&&a<c?[a,b,c]:b<c?[b,c,a]:[c,a,b];
const cycleKey=x=>String(normalizeCycle(x));
function append(word,m){
  if(!word.length||(word.at(-1)>>1)!==(m>>1))word.push(m);
  else if(word.pop()===m)word.push(m^1);
}
function compact(word){
  const out=[];
  for(const id of word)append(out,id);
  return out;
}

// Two independent edge sticker classes are copies of the motion on their
// other face; solving either sticker orbit restores both sides of each edge.
const simpleOrbitIds=[0,1,2,5,6,9,10], cornerOrbitIds=[3,8];
const pieceSet = i=>new Set(stickerOrbits[i].map(j=>pieceOf[j]));
function assertOnly(perm,allowedOrbits){
  const allowed=new Set(allowedOrbits.flatMap(i=>[...pieceSet(i)]));
  if(perm.some((v,i)=>v!==i&&!allowed.has(pieceOf[i])))throw Error('A Skewb Compy macro crossed its orbit.');
}
function tripleTable(orbitId,word){
  const orbit=stickerOrbits[orbitId], p=effect(word);
  assertOnly(p,[orbitId]);
  const moved=orbit.filter(i=>p[i]!==i);
  const a=moved[0],b=p[a],c=p[b];
  if(moved.length!==3||p[c]!==a)throw Error('A Skewb Compy macro is not a 3-cycle.');
  const table=new Map(), q=[];
  const add=(triple,w)=>{
    const key=cycleKey(triple);
    if(table.has(key))return;
    table.set(key,w);q.push({triple,w});
  };
  add([a,b,c],word);add([a,c,b],reverse(word));
  for(const {triple,w} of q)for(const [g,perm] of destinations.entries()){
    add(triple.map(i=>perm[i]),[g^1,...w,g]);
  }
  const n=orbit.length;
  if(table.size!==n*(n-1)*(n-2)/3)throw Error('Incomplete Skewb Compy triple table.');
  return table;
}
function sortOrbit(model, orbit, table, play){
  let n=0;
  while(true){
    const p=model.permutation;
    const wrong=orbit.filter(i=>p[i]!==i);
    if(!wrong.length)return;
    if(wrong.length<3||n++>orbit.length)throw Error('Skewb Compy state violates an orbit parity.');
    let best, score=Infinity;
    for(const to of wrong){
      const from=p.indexOf(to);
      if(!orbit.includes(from))throw Error('A Skewb Compy piece left its orbit.');
      for(const third of wrong){
        if(third===from||third===to)continue;
        const w=table.get(cycleKey([from,to,third]));
        const s=w.length-8*(1+Number(p[to]===third)+Number(p[third]===from));
        if(s<score){score=s;best=w;}
      }
    }
    play(best);
  }
}

const wordsByKey=(basis,orbitId)=>{
  // 972 positions per quartet: A4 on its physical pieces and C3^4 on their
  // three facelets. Weighted paths are over the small fixed macro alphabet.
  const orbit=stickerOrbits[orbitId], local=new Map(orbit.map((i,k)=>[i,k]));
  const entries=new Map();
  const clave=a=>String.fromCharCode(...a);
  for(const source of basis)for(const raw of [source,reverse(source)]){
    const word=compact(raw), p=effect(word);
    assertOnly(p,[orbitId]);
    const map=orbit.map(i=>local.get(p[i])), key=clave(map);
    if(!entries.has(key)||entries.get(key).word.length>word.length)entries.set(key,{word,map});
  }
  const actions=[...entries.values()].map(({word,map})=>({word,map:inverse(map)}));
  const id=orbit.map((_,i)=>i), solved=clave(id);
  const buckets=[[id]], table=new Map([[solved,{cost:0}]]);
  for(let cost=0;cost<buckets.length;cost++)for(const p of buckets[cost]??[]){
    const key=clave(p);
    if(table.get(key).cost!==cost)continue;
    for(const {word,map} of actions){
      const q=compose(p,map), k=clave(q), next=cost+word.length;
      if((table.get(k)?.cost??Infinity)<=next)continue;
      table.set(k,{cost:next,key,word});
      (buckets[next]??=[]).push(q);
    }
  }
  if(table.size!==972)throw Error('Incomplete Skewb Compy corner quartet: '+table.size);
  return perm=>{
    const k=clave(inverse(orbit.map(i=>local.get(perm[i]))));
    if(!table.has(k))throw Error('Invalid Skewb Compy corner configuration.');
    let entry=table.get(k);
    const out=[];
    while(entry.word){out.push(...entry.word);entry=table.get(entry.key);}
    return out;
  };
};

let tables, cornerSolvers;
function planOrbitWork(model, play, report=()=>{}){
  tables??=simpleOrbitIds.map((i,j)=>tripleTable(i,seeds[j]));
  simpleOrbitIds.forEach((i,k)=>{
    report(k*.78/simpleOrbitIds.length,i===10?'Placing face centers…':'Placing Skewb Compy orbit '+(k+1)+'…');
    sortOrbit(model,stickerOrbits[i],tables[k],play);
  });
}
function cornerBasis(orbitId){
  const local=pieceSet(orbitId), candidateWords=[];
  for(let i=0;i<moves.length;i+=2){
    if(moves[i].layer==='wide')continue;
    const move=destinations[i];
    if(!stickerOrbits[orbitId].some(s=>s!==move[s]))continue;
    if(cornerOrbitIds.filter(j=>j!==orbitId).some(j=>stickerOrbits[j].some(s=>s!==move[s])))continue;
    const work=new SkewbCompy(), word=[];
    const play=w=>{for(const id of w){work.turn(moves[id]);append(word,id);}};
    play([i]);
    planOrbitWork(work,play);
    assertOnly(effect(word),[orbitId]);
    candidateWords.push(word);
  }
  if(!candidateWords.length||!local.size)throw Error('Missing Skewb Compy corner generators.');
  return candidateWords;
}
export function solveSkewbCompy(snapshot,report=()=>{}){
  const model=new SkewbCompy(snapshot.permutation);
  if(model.solved)return [];
  const plan=[];
  const play=word=>{for(const id of word){model.turn(moves[id]);append(plan,id);}};
  planOrbitWork(model,play,report);
  report(.78,'Orienting both corner quartets…');
  const reflected=cornerTwistSeed.map(id=>{
    const move=moves[id], [x,y,z]=corners[move.corner];
    return moveIndex({...move,corner:corners.findIndex(p=>String(p)===String([-x,y,z])),direction:-move.direction});
  });
  cornerSolvers??=cornerOrbitIds.map((j,k)=>wordsByKey([
    ...cornerBasis(j),k===1?cornerTwistSeed:reflected,
  ],j));
  cornerSolvers.forEach(solve=>play(solve(model.permutation)));
  const result=reduceLayers(plan).map(i=>moves[i]), replay=new SkewbCompy(snapshot.permutation);
  if(!model.solved||!result.every(m=>replay.turn(m))||!replay.solved)
    throw Error('Skewb Compy plan failed exact sticker replay.');
  report(1,'Verified legal replay');
  return result;
}

export function solveArchivedSkewbCompy(snapshot,report=()=>{}){
  const work=new ArchivedSkewbCompy(snapshot.permutation,snapshot.tips);
  const plan=solveSkewbCompy(snapshot,(fraction,label)=>report(.93*fraction,label));
  for(const m of plan)if(!work.turn(m))throw Error('Invalid archived Skewb Compy body move.');
  report(.94,'Orienting shallow tip bands…');
  for(const [corner,slots] of capSlots.entries()){
    const uneased=slots.filter(i=>work.tips[i]!==i);
    if(!uneased.length)continue;
    const move={corner,layer:'tip',direction:-1};
    work.turn(move);
    if(slots.some(i=>work.tips[i]!==i)){
      work.turn(move); work.turn(move); // cancel the tentative -120°
      move.direction=1;
      work.turn(move);
    }
    if(slots.some(i=>work.tips[i]!==i))throw Error('A shallow tip lies outside its legal orientation.');
    plan.push(move);
  }
  const replay=new ArchivedSkewbCompy(snapshot.permutation,snapshot.tips);
  if(!work.solved||!plan.every(m=>replay.turn(m))||!replay.solved)throw Error('Archived Skewb Compy solution failed exact sticker replay.');
  report(1,'Verified legal replay');
  return plan;
}
