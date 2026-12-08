import { axes, Hexaminx, maps, moves, partOf, pieces, stickers } from './model.mjs';
import { dot } from '../shape-mods/geometry.mjs';
const identity=stickers.map((_,i)=>i), invert=w=>w.slice().reverse().map(m=>m^1);
const effect=w=>w.reduce((p,m)=>p.map(i=>maps[m][i]),identity);
const seedWords={
  3:[0,4,1,5,8,4,0,5,1,9],
  2:[0,4,1,5,0,17,1,16,4,0,5,1,17,0,16,1],
};
function compact(word){
  const out=[];
  for(const id of word){
    const a=id>>1,d=id&1?1:4;
    if(out.at(-1)?.a===a){
      const last=out.at(-1);last.d=(last.d+d)%5;
      if(!last.d)out.pop();
    }else out.push({a,d});
  }
  return out.flatMap(({a,d})=>Array(d<=2?d:5-d).fill(2*a+Number(d<=2)));
}
function buildOrbit(width){
  const family=pieces.filter(p=>p.length===width), slots=family.flat(), n=slots.length, n2=n*n;
  const local=new Map(slots.map((i,j)=>[i,j])), gs=maps.map(p=>slots.map(i=>local.get(p[i])));
  const word=seedWords[width], p=effect(word), f=p.findIndex((v,i)=>i!==v);
  const f2=p[f],f3=p[f2], touched=new Set([partOf[f],partOf[f2],partOf[f3]]);
  if(touched.size!==3||p[f3]!==f||p.some((v,i)=>touched.has(partOf[i])!==(v!==i)||
    p[p[p[i]]]!==i||width!==pieces[partOf[f]].length))throw Error('Hexaminx seed crosses an orbit.');
  const words=[word,invert(word)];
  const sums=[];
  for(const id of word)sums[id>>1]=(sums[id>>1]??0)+moves[id].direction;
  if(sums.some(n=>n%5))throw Error('Hexaminx seed disrupted a center.');
  const encode=(a,b,c)=>a*n2+b*n+c, r=encode(local.get(f),local.get(f2),local.get(f3)),
    ri=encode(local.get(f),local.get(f3),local.get(f2));
  const pred=new Int32Array(n*n2).fill(-1), via=new Uint8Array(n*n2), dist=new Uint8Array(n*n2);
  const list=[r,ri];pred[r]=r;pred[ri]=ri;
  for(const i of list){
    const a=Math.floor(i/n2),b=Math.floor(i/n)%n,c=i%n;
    for(const [j,g] of gs.entries()){
      const k=encode(g[a],g[b],g[c]);
      if(pred[k]>=0)continue;
      pred[k]=i;via[k]=j;dist[k]=dist[i]+1;list.push(k);
    }
  }
  const m=family.length;
  if(list.length!==m*(m-1)*(m-2)*width**3)throw Error('Incomplete Hexaminx oriented-cycle table.');
  const index=(a,b,c)=>encode(local.get(a),local.get(b),local.get(c));
  function plan(a,b,c){
    const tail=[];let k=index(a,b,c);
    if(!(pred[k]>=0))throw Error('Invalid Hexaminx oriented triple.');
    while(pred[k]!==k){tail.push(via[k]);k=pred[k];}
    return tail.map(v=>v^1).concat(words[Number(k===ri)],tail.reverse());
  }
  return {family,plan,cost:(a,b,c)=>dist[index(a,b,c)]};
}
function sort({family,plan,cost},work,apply){
  const loc=new Map(family.map((p,i)=>[partOf[p[0]],i]));
  const anchors=family.map(p=>p[0]);
  for(let n=0;n<family.length;n++){
    const p=work.permutation,order=anchors.map(i=>loc.get(partOf[p[i]]));
    const bad=order.flatMap((v,i)=>v!==i?[i]:[]);
    if(!bad.length)break;
    if(bad.length<3)throw Error('Hexaminx has an illegal parity in a piece orbit.');
    let score=Infinity,best;
    for(const goal of bad){
      const a=anchors[goal],b=p.indexOf(a),source=loc.get(partOf[b]);
      if(!bad.includes(source)||source===goal)throw Error('Missing piece in Hexaminx orbit.');
      for(const h of bad)if(h!==goal&&h!==source){
        const fixed=1+Number(order[goal]===h)+Number(order[h]===source);
        for(const c of family[h]){
          const d=cost(b,a,c)-3*fixed;
          if(d<score){score=d;best=[b,a,c];}
        }
      }
    }
    apply(plan(...best));
  }
  for(let i=1;i<family.length;i++){
    const goal=anchors[i], source=work.permutation.indexOf(goal);
    if(source===goal)continue;
    let closest=Infinity, best;
    for(let h=1;h<family.length;h++)if(h!==i)for(const b of family[h])for(const c of family[0]){
      const d=cost(source,b,c)+cost(goal,b,c);
      if(d<closest){closest=d;best=[b,c];}
    }
    apply(plan(source,...best).concat(invert(plan(goal,...best))));
  }
  if(family.flat().some(i=>work.permutation[i]!==i))throw Error('Illegal residual Hexaminx edge or corner orientation.');
}
function powerWord(base,count){return Array.from({length:count},()=>base).flat();}
function centerPair(a,b){
  // Neighboring face combinations of orders 18 and 36 are enough to
  // span both mod-5 center rotations while restoring all movable pieces.
  const generators=[
    powerWord([2*a,2*b+1,2*b+1],18),
    powerWord([2*a,2*a,2*b+1],18),
    powerWord([2*a,2*b+1],36),
  ].flatMap(w=>[w,invert(w)]);
  const g=generators.map(word=>{
    const effects=[0,0];word.forEach(i=>effects[Number((i>>1)===b)]=(effects[Number((i>>1)===b)]+moves[i].direction+5)%5);
    if(effect(word).some((v,i)=>v!==i))throw Error('Hexaminx center macro moved an edge or corner.');
    return {word,x:effects[0],y:effects[1]};
  });
  const paths=Array(25), costs=new Uint16Array(25).fill(65535), q=[[0]];
  paths[0]=[];costs[0]=0;
  for(let n=0;n<q.length;n++)for(const i of q[n]??[]){
    if(costs[i]!==n)continue;
    for(const {word,x,y} of g){
      const k=((i%5+x)%5)+5*((Math.floor(i/5)+y)%5), newCost=n+word.length;
      if(newCost>=costs[k])continue;
      paths[k]=paths[i].concat(word);costs[k]=newCost;(q[newCost]??=[]).push(k);
    }
  }
  if(paths.filter(Boolean).length!==25)throw Error('Incomplete Hexaminx center table.');
  return {a,b,paths,costs};
}
let tables, centerTables;
export function solveHexaminx(snapshot,report=()=>{}){
  const work=new Hexaminx(snapshot);
  if(work.solved)return [];
  const direct=maps.findIndex(p=>p.every((v,i)=>v===work.permutation[i]));
  if(direct>=0){
    const one=new Hexaminx(snapshot);
    if(one.turn(moves[direct])&&one.solved)return [moves[direct]];
  }
  report(.04,'Preparing piece cycles…');
  tables??=[buildOrbit(3),buildOrbit(2)];
  const plan=[];
  const apply=w=>{for(const id of w){work.turn(moves[id]);plan.push(id);}};
  report(.19,'Placing the twenty corner cells…');sort(tables[0],work,apply);
  report(.58,'Placing the thirty edge cells…');sort(tables[1],work,apply);
  if(!work.solved&&work.variant==='regular'){
    report(.86,'Aligning the shape-sensitive center plates…');
    centerTables??=axes.flatMap((u,a)=>axes.flatMap((v,b)=>b>a&&dot(u,v)>.44&&dot(u,v)<.46?[centerPair(a,b)]:[]));
    while(work.twists.some(x=>x)){
      let best=null, cost=Infinity;
      for(const {a,b,paths,costs} of centerTables){
        const fixed=Number(work.twists[a]!==0)+Number(work.twists[b]!==0);
        if(!fixed)continue;
        const s=(5-work.twists[a])%5+5*((5-work.twists[b])%5);
        const score=costs[s]/fixed;
        if(score<cost){cost=score;best=paths[s];}
      }
      apply(best);
    }
  }
  const replay=new Hexaminx(snapshot), movesOut=compact(plan).map(i=>moves[i]);
  if(!work.solved||!movesOut.every(m=>replay.turn(m))||!replay.solved)throw Error('Hexaminx exact sticker/frame replay failed.');
  report(1,'Verified full rigid geometry replay');
  return movesOut;
}
