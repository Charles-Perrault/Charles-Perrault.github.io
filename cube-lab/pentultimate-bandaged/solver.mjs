import { maps, moves, orbits, partOf, PentultimateBandaged, stickers } from './model.mjs';
import {seeds} from '../pentultimate-master-fused/seeds.mjs';
// Identical reference axes, but these words are re-certified on zero-depth slots.
const [cornerSeed,,,centerSeed]=seeds;
const home=stickers.map((_,i)=>i);
const invert=w=>w.slice().reverse().map(i=>i^1);
const effect=w=>w.reduce((p,m)=>p.map(i=>maps[m][i]),home);
const ordered=orbits.slice(1);
const compact=w=>{
  const groups=[];
  for(const id of w){
    const axis=id>>1,t=id&1?1:4;
    if(groups.at(-1)?.axis===axis){
      const g=groups.at(-1);g.turn=(g.turn+t)%5;
      if(!g.turn)groups.pop();
    }else groups.push({axis,turn:t});
  }
  return groups.flatMap(({axis,turn})=>Array(turn<=2?turn:5-turn).fill(2*axis+Number(turn<=2)));
};
function cycleTable(orbit,word,protectedOrbits){
  const p=effect(word), group=orbit.flat(), first=group.find(i=>p[i]!==i);
  const a=first,b=p[a],c=p[b];
  const support=new Set([partOf[a],partOf[b],partOf[c]]);
  if(support.size!==3||p[c]!==a||group.some(i=>support.has(partOf[i])!==(p[i]!==i)||p[p[p[i]]]!==i)||
    protectedOrbits.flat(2).some(i=>p[i]!==i))
    throw Error('Pentultimate Bandaged cycle seed violates its protected orbit.');
  const lookup=new Map(group.map((i,j)=>[i,j])), n=group.length, n2=n*n;
  const localMaps=maps.map(p=>group.map(i=>lookup.get(p[i])));
  const encode=(a,b,c)=>a*n2+b*n+c;
  const r=encode(lookup.get(a),lookup.get(b),lookup.get(c)), inv=encode(lookup.get(a),lookup.get(c),lookup.get(b));
  const seen=new Int32Array(n*n2).fill(-1), via=new Uint8Array(n*n2), q=[r,inv];
  seen[r]=r;seen[inv]=inv;
  for(const id of q){
    const x=Math.floor(id/n2),y=Math.floor(id/n)%n,z=id%n;
    for(const [m,p] of localMaps.entries()){
      const next=encode(p[x],p[y],p[z]);
      if(seen[next]>=0)continue;seen[next]=id;via[next]=m;q.push(next);
    }
  }
  const width=orbit[0].length, count=orbit.length;
  if(q.length!==count*(count-1)*(count-2)*width**3)
    throw Error('Incomplete Pentultimate Bandaged oriented 3-cycles: '+q.length);
  const basic=[compact(word),compact(invert(word))];
  return (a,b,c)=>{
    let id=encode(lookup.get(a),lookup.get(b),lookup.get(c)),tail=[];
    if(!(seen[id]>=0))throw Error('Unreachable Pentultimate Bandaged oriented triple.');
    while(seen[id]!==id){tail.push(via[id]);id=seen[id];}
    return tail.map(x=>x^1).concat(basic[Number(id===inv)],tail.reverse());
  };
}
let cycleTables;
function sortOrbit(orbit,word,model,run){
  const byPiece=new Map(orbit.map((p,i)=>[p,i]));
  const anchors=orbit.map(p=>p[0]);
  for(let t=0;t<=orbit.length;t++){
    const p=model.permutation, current=anchors.map(a=>byPiece.get(partOf[p[a]]));
    if(current.includes(undefined))throw Error('A sticker left its Pentultimate Bandaged orbit.');
    const bad=current.flatMap((k,i)=>k!==i?[i]:[]);
    if(!bad.length)break;
    if(bad.length<3||t===orbit.length)throw Error('Pentultimate Bandaged orbit has odd permutation.');
    let best=null, score=Infinity;
    for(const goal of bad){
      const target=anchors[goal], source=p.indexOf(target), from=byPiece.get(partOf[source]);
      if(!bad.includes(from)||from===goal)throw Error('Missing Pentultimate Bandaged source piece.');
      for(const h of bad){
        if(h===from||h===goal)continue;
        const fixed=1+Number(current[goal]===h)+Number(current[h]===from);
        for(const helper of orbit[h]){
          const turns=word(source,target,helper), cost=turns.length-6*fixed;
          if(cost<score){best=turns;score=cost;}
        }
      }
    }
    run(best);
  }
  if(orbit[0].length>1)for(let k=1;k<orbit.length;k++){
    const target=anchors[k],source=model.permutation.indexOf(target);
    if(source===target)continue;
    let best=null;
    for(let b=1;b<orbit.length;b++)if(b!==k){
      for(const x of orbit[b])for(const y of orbit[0]){
        const w=word(source,x,y).concat(invert(word(target,x,y)));
        if(!best||w.length<best.length)best=w;
      }
    }
    run(best);
  }
  if(orbit.flat().some(i=>model.permutation[i]!==i))
    throw Error('Pentultimate Bandaged residual orientation is invalid.');
}
export function solvePentultimateBandaged(snapshot,report=()=>{}){
  const model=new PentultimateBandaged(snapshot);
  if(model.solved)return [];
  const direct=maps.findIndex(p=>p.every((v,i)=>v===model.permutation[i]));
  if(direct>=0){
    if(!model.turn(moves[direct])||!model.solved)throw Error('Pentultimate Bandaged direct replay failed.');
    return [moves[direct]];
  }
  report(.03,'Building Pentultimate Bandaged move tables…');
  cycleTables??=[cycleTable(ordered[0],cornerSeed,[orbits[0]]),cycleTable(ordered[1],centerSeed,[orbits[0],ordered[0]])];
  const plan=[];
  const run=w=>{for(const id of w){model.turn(moves[id]);plan.push(id);}};
  for(const [i,orb] of ordered.entries()){
    report(.22+.42*i,['Placing and twisting corners…','Placing movable face centers…'][i]);
    sortOrbit(orb,cycleTables[i],model,run);
  }
  const replay=new PentultimateBandaged(snapshot), movesOut=compact(plan).map(i=>moves[i]);
  if(!model.solved||!movesOut.every(m=>replay.turn(m))||!replay.solved)throw Error('Pentultimate Bandaged plan failed exact sticker replay.');
  report(1,'Verified every center and corner sticker');
  return movesOut;
}
