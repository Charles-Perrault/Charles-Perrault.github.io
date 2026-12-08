import { axes, geometries, Rediminx } from './model.mjs';
import { masterSeedWords } from './seeds.mjs';

const inverse=w=>w.slice().reverse().map(x=>x^1);
const compose=(a,b)=>a.map(i=>b[i]);
const repeat=(w,k)=>Array.from({length:k},()=>w).flat();
const empty=[];
const moved=(p,indices)=>indices.filter(i=>p[i]!==i);
const gInfo=new Map();
function info(g){
  if(gInfo.has(g))return gInfo.get(g);
  const indices=g.surfaces.map((_,i)=>i);
  const groups=g.orbits.filter(o=>o.length>3), simple=[];
  const pieceOf=i=>g.surfaces[i].piece;
  for(const orbit of groups){
    const physical=[...new Set(orbit.map(pieceOf))];
    const paired=physical.length<orbit.length;
    if(!paired&&simple.some(entry=>entry.duplicate?.has(orbit)))continue;
    const local=physical.flatMap(k=>orbit.filter(i=>pieceOf(i)===k)), at=new Map(local.map((id,i)=>[id,i]));
    const duplicate=new Set();
    if(!paired)for(const other of groups)if(other!==orbit&&new Set(other.map(pieceOf)).size===other.length)
      for(const start of other){
        const q=[orbit[0]], map=new Map([[orbit[0],start]]), found=new Set([start]);let ok=true;
        for(const i of q){
          for(const p of g.destinations){
            const j=p[i], k=p[map.get(i)];
            if(map.has(j)){if(map.get(j)!==k){ok=false;break;}}
            else if(found.has(k)){ok=false;break;}
            else {map.set(j,k);q.push(j);found.add(k);}
          }
          if(!ok)break;
        }
        if(ok){duplicate.add(other);break;}
      }
    simple.push({orbit,local,at,paired,duplicate});
  }
  const val={indices,groups,simple,effect:word=>word.reduce((r,i)=>compose(r,g.destinations[i]),indices)};
  gInfo.set(g,val);return val;
}

function context(g,entry,word,requireProtection){
  const {local,at,paired}=entry,{effect,groups}=info(g), n=local.length, count=paired?n/2:n;
  const piece=x=>paired?x>>1:x;
  const effectMap=effect(word);
  if(requireProtection)for(const o of groups)
    if(o!==entry.orbit&&!entry.duplicate.has(o)&&moved(effectMap,o).length)throw Error('Rediminx macro crosses another orbit.');
  const p=local.map(i=>at.get(effectMap[i]));
  const a=p.findIndex((v,i)=>piece(v)!==piece(i)), b=p[a], c=p[b];
  if(a<0||p[c]!==a||new Set(p.flatMap((j,i)=>i!==j?[piece(i)]:[])).size!==3)
    throw Error('Rediminx does not have an isolated 3-cycle for an orbit.');
  function canon(a,b,c){
    if(piece(b)<piece(a)&&piece(b)<piece(c))[a,b,c]=[b,c,a];
    else if(piece(c)<piece(a)&&piece(c)<piece(b))[a,b,c]=[c,a,b];
    if(paired&&(a&1)){a^=1;b^=1;c^=1;}
    return a*n*n+b*n+c;
  }
  const keyIndex=new Int32Array(n*n*n).fill(-1), parent=[], steps=[], triples=[];
  const add=(id,previous,step)=>{
    if(keyIndex[id]>=0)return;
    keyIndex[id]=triples.length; triples.push(id); parent.push(previous);steps.push(step);
  };
  add(canon(a,b,c),-1,0);add(canon(a,c,b),-1,1);
  const maps=[], mapIds=[], signatures=new Set();
  for(const [id,move] of g.moveList.entries()){
    if(move.layer==='wide')continue;
    const map=local.map(i=>at.get(g.destinations[id][i]));
    const tag=String.fromCharCode(...map);
    if(signatures.has(tag)||map.every((x,i)=>x===i))continue;
    signatures.add(tag);maps.push(map);mapIds.push(id);
  }
  for(let row=0;row<triples.length;row++){
    const key=triples[row], x=Math.floor(key/(n*n)), y=Math.floor(key/n)%n, z=key%n;
    for(let j=0;j<maps.length;j++){
      const map=maps[j]; add(canon(map[x],map[y],map[z]),row,mapIds[j]);
    }
  }
  const want=count*(count-1)*(count-2)/3*(paired?4:1);
  if(triples.length!==want)throw Error('Incomplete Rediminx triple closure: '+triples.length+'/'+want);
  const words=[word,inverse(word)];
  const find=(a,b,c)=>{
    let row=keyIndex[canon(a,b,c)], path=[];
    if(row<0)throw Error('Missing allowable Rediminx triple.');
    while(parent[row]>=0){path.push(steps[row]);row=parent[row];}
    return path.map(x=>x^1).concat(words[steps[row]],path.reverse());
  };
  const groupsLocal=Array.from({length:count},(_,i)=>paired?local.slice(i*2,i*2+2):[local[i]]);
  return {groupsLocal,paired,at,piece,find,keyIndex,canon,parent,word};
}
function pickPermutation(ctx,model,run){
  const {groupsLocal,paired,at,piece,find}=ctx, slot=groupsLocal.map(p=>p[0]);
  const toIndex=i=>at.get(model.permutation[i]);
  let p;
  for(let limit=0;limit<=slot.length;limit++){
    p=slot.map(i=>piece(toIndex(i)));
    if(p.some(v=>v===undefined||Number.isNaN(v)))throw Error('A Rediminx piece left its orbit.');
    const bad=p.flatMap((i,j)=>i===j?[]:[j]);
    if(!bad.length)break;
    if(bad.length<3||limit===slot.length)throw Error('Odd or invalid Rediminx orbit permutation.');
    let best=null,cost=Infinity;
    for(const to of bad){
      const from=p.indexOf(to);
      if(from<0)throw Error('Invalid Rediminx piece identity.');
      for(const j of bad){
        if(j===from||j===to)continue;
        const positions=[from,to,j], already=1+Number(p[to]===j)+Number(p[j]===from);
        if(!paired){
          const word=find(...positions), score=word.length-3*already;
          if(score<cost){best=word;cost=score;}
          continue;
        }
        for(let x=0;x<4;x++){
          const signs=[0,x&1,x>>1], indices=positions.map((s,z)=>2*s+signs[z]);
          let flips=0;
          for(let y=0;y<3;y++){
            const prev=positions[y], next=positions[(y+1)%3];
            if(p[prev]===next)flips+=((toIndex(slot[prev])&1)^signs[y]^signs[(y+1)%3]);
          }
          const word=find(...indices), score=word.length-4*already+2*flips;
          if(score<cost){best=word;cost=score;}
        }
      }
    }
    run(best);
  }
  if(paired){
    const bad=slot.flatMap((i,k)=>(toIndex(i)&1)?[k]:[]);
    if(bad.length%2)throw Error('Odd Rediminx edge flip parity.');
    while(bad.length){
      const a=bad.pop(), b=bad.pop();let best=null;
      for(let c=0;c<slot.length;c++)if(c!==a&&c!==b)
        for(const [x,y] of [[a,b],[b,a]])for(let signs=0;signs<4;signs++){
          const id1=2*x, id2=2*c+(signs&1),id3=2*y+(signs>>1);
          const word=find(id1,id2,id3).concat(inverse(find(id1^1,id2,id3)));
          if(!best||word.length<best.length)best=word;
        }
      run(best);
    }
  }
  for(const group of groupsLocal)if(group.some(i=>model.permutation[i]!==i))throw Error('Rediminx failed exact orbit replay.');
}
function append(word,id,g){
  if(word.length&&(word.at(-1)>>1)===(id>>1)){
    if(word.pop()===id)word.push(id^1);
  }else word.push(id);
}
const compiled=new Map(), caps=new Map();
function orbitTables(kind){
  if(compiled.has(kind))return compiled.get(kind);
  const g=geometries[kind];
  const seeds=kind==='ordinary'?[[0]]:masterSeedWords;
  const value=info(g).simple.map((entry,i)=>context(g,entry,seeds[i],kind!=='ordinary'));
  compiled.set(kind,value);return value;
}
function setupCorners(g,kind){
  const simple=info(g).groups.flat(), table=orbitTables(kind), out=new Map();
  const basic=g.moveList.flatMap((m,i)=>m.layer!=='wide'&&m.direction===1?[i]:[]);
  for(const id of basic){
    const m=g.moveList[id], tip=g.orbits.filter(o=>o.length===3&&moved(g.destinations[id],o).length>0);
    let best;
    if(kind==='ordinary'){
      for(const a of basic){
        if(a===id)continue;
        const d=g.moveList[a];
        if(axes[m.axis].reduce((s,v,i)=>s+v*axes[d.axis][i],0)<.74)continue;
        const w=repeat([id,a],5).concat(repeat([id,a^1],5));
        // 2+2 ≡ +1 on the desired cap; 2-2 on the other cap.
        const p=info(g).effect(w);
        if(p.every((v,i)=>v===(simple.includes(i)?i:g.destinations[id][i]))){best=w;break;}
      }
    }else{
      const work=new Rediminx({kind}), w=[];
      const run=word=>word.forEach(i=>{work.turn(g.moveList[i]);append(w,i,g);});
      run([id]);
      table.forEach(c=>pickPermutation(c,work,run));
      best=w;
    }
    if(!best)throw Error('Missing Rediminx cap macro.');
    const p=info(g).effect(best);
    if(p.some((v,i)=>v!==(simple.includes(i)?i:g.destinations[id][i])))
      throw Error('Rediminx cap macro does not protect every other piece.');
    out.set(id,{word:best,tip});
  }
  return out;
}
export function solveRediminx(snapshot,report=()=>{}){
  const work=new Rediminx(snapshot),g=work.geometry,{kind}=work;
  if(work.solved)return [];
  const direct=g.destinations.findIndex(p=>p.every((i,j)=>i===work.permutation[j]));
  if(direct>=0){
    const move=g.moveList[direct];
    if(!work.turn(move)||!work.solved)throw Error('One-turn Rediminx verification failed.');
    return [move];
  }
  report(.04,'Preparing Rediminx orbit tables…');
  const table=orbitTables(kind), out=[];
  const run=word=>word.forEach(i=>{work.turn(g.moveList[i]);append(out,i,g);});
  for(const [i,ctx] of table.entries()){
    report(.15+.59*i/table.length,'Setting piece orbit '+(i+1)+'…');
    pickPermutation(ctx,work,run);
  }
  report(.78,'Orienting the vertex tips…');
  if(!caps.has(kind))caps.set(kind,setupCorners(g,kind));
  for(const [id,{word,tip}] of caps.get(kind)){
    const o=tip[0];
    if(!o?.some(i=>work.permutation[i]!==i))continue;
    const [i]=o, v=work.permutation[i];
    const plus=g.destinations[id], minus=g.destinations[id^1];
    if(plus[i]===v)run(word);
    else if(minus[i]===v)run(inverse(word));
    else throw Error('The Rediminx tip orientation is invalid.');
  }
  const plan=out.map(i=>g.moveList[i]), replay=new Rediminx(snapshot);
  if(!work.solved||!plan.every(m=>replay.turn(m))||!replay.solved)throw Error('Rediminx state failed exact sticker replay.');
  report(1,'Verified legal replay');
  return plan;
}
