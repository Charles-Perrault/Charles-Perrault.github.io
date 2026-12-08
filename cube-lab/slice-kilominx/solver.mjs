import { maps, moves, pieces, SliceKilominx, stickers, vertices } from './model.mjs';
const opposite=vertices.map(a=>vertices.findIndex(b=>a.every((v,i)=>Math.abs(v+b[i])<1e-8)));
export const pairs=pieces.flatMap((p,i)=>i<opposite[i]?[p.concat(pieces[opposite[i]])]:[]);
const pairOf=[];
pairs.forEach((p,i)=>p.forEach(s=>pairOf[s]=i));
const ident=stickers.map((_,i)=>i);
const invert=w=>w.slice().reverse().map(m=>m^1);
const effect=w=>w.reduce((p,m)=>p.map(i=>maps[m][i]),ident);
const seed=[0,2,1,3,6,2,0,3,1,7];
const commutator=(a,b)=>[...a,...b,...invert(a),...invert(b)];
let table;
function tables(){
  if(table)return table;
  const p=effect(seed), a=p.findIndex((j,i)=>j!==i), b=p[a],c=p[b];
  const support=new Set([pairOf[a],pairOf[b],pairOf[c]]);
  if(support.size!==3||p[c]!==a||p.some((v,i)=>support.has(pairOf[i])!==(v!==i)||p[p[v]]!==i))
    throw Error('Invalid Slice Kilominx paired 3-cycle.');
  const base=60, row=60*60, packed=(a,b,c)=>a*row+b*base+c;
  const root=packed(a,b,c), inverseRoot=packed(a,c,b);
  const parents=new Int32Array(base*row).fill(-1), wordFor=new Uint8Array(base*row);
  const q=[root,inverseRoot];parents[root]=root;parents[inverseRoot]=inverseRoot;
  for(const code of q){
    const a=Math.floor(code/row),b=Math.floor(code/base)%base,c=code%base;
    for(const [id,p] of maps.entries()){
      const next=packed(p[a],p[b],p[c]);
      if(parents[next]>=0)continue;
      parents[next]=code;wordFor[next]=id;q.push(next);
    }
  }
  if(q.length!==10*9*8*6**3)throw Error('Incomplete Slice Kilominx triple table: '+q.length);
  return table=(a,b,c)=>{
    let i=packed(a,b,c),setup=[];
    if(parents[i]<0)throw Error('Invalid Slice Kilominx triple.');
    while(parents[i]!==i){setup.push(wordFor[i]);i=parents[i];}
    return invert(setup.slice().reverse()).concat(i===root?seed:invert(seed),setup.reverse());
  };
}
function compact(ids){
  const runs=[];
  for(const id of ids){
    const axis=id>>1,d=(id&1)?1:4;
    if(runs.at(-1)?.axis===axis){
      const r=runs.at(-1);r.amount=(r.amount+d)%5;
      if(!r.amount)runs.pop();
    }else runs.push({axis,amount:d});
  }
  return runs.flatMap(({axis,amount})=>Array(amount>=3?5-amount:amount).fill(2*axis+Number(amount<=2)));
}
function route(a,b,c,target,table){
  // Both cycles move the same three pairs. Their difference acts only on
  // the target pair A and the compensation pair C.
  const first=table(a,b,c), second=table(target,b,c);
  return compact(first.concat(invert(second)));
}
function pureTwist(table){
  const [A,B,C,D]=pairs, a=A[0];
  const tilt=route(a,B[0],C[0],A[1],table);
  const flip=route(a,B[0],D[0],A[3],table);
  const word=compact(commutator(tilt,flip)),p=effect(word);
  if(p.some((v,i)=>A.includes(i)?(!A.includes(v)||v===i):v!==i))
    throw Error('Slice Kilominx pure pair twist could not be certified.');
  const destination=p[a], oppositeTip=A.indexOf(destination);
  if(oppositeTip<1||oppositeTip>2)throw Error('Slice Kilominx corner twist changed the flip.');
  return {word,p,source:a};
}
let correction;
export function solveSliceKilominx(snapshot,report=()=>{}){
  const work=new SliceKilominx(snapshot);
  if(work.solved)return [];
  const direct=maps.findIndex(p=>p.every((v,i)=>v===work.permutation[i]));
  if(direct>=0){
    if(!work.turn(moves[direct])||!work.solved)throw Error('Slice Kilominx one-turn replay failed.');
    return [moves[direct]];
  }
  const table=tables(),out=[];
  const run=w=>{
    for(const id of w){work.turn(moves[id]);out.push(id);}
  };
  report(.14,'Ordering the antipodal corner pairs…');
  for(let n=0;n<10;n++){
    const p=work.permutation;
    const bad=pairs.flatMap((s,i)=>pairOf[p[s[0]]]===i?[]:[i]);
    if(!bad.length)break;
    if(bad.length<3||n===9)throw Error('Invalid Slice Kilominx pair permutation.');
    let best=null,score=Infinity;
    for(const a of bad){
      const target=pairs[a][0], source=p.indexOf(target), from=pairOf[source];
      if(!bad.includes(from)||from===a)throw Error('Missing Slice Kilominx source pair.');
      for(const j of bad)if(j!==from&&j!==a){
        for(const helper of pairs[j]){
          const w=table(source,target,helper);
          const placed=1+Number(pairOf[p[pairs[a][0]]]===j)+Number(pairOf[p[helper]]===from);
          const cost=w.length-5*placed;
          if(cost<score){best=w;score=cost;}
        }
      }
    }
    run(best);
  }
  report(.63,'Restoring the paired corner orientations…');
  for(let k=1;k<pairs.length;k++){
    const [a]=pairs[k], source=work.permutation.indexOf(a);
    if(a===source)continue;
    let best=null;
    for(let b=1;b<pairs.length;b++)if(b!==k){
      for(const x of pairs[b])for(const y of pairs[0]){
        const word=route(source,x,y,a,table);
        if(!best||word.length<best.length)best=word;
      }
    }
    run(best);
  }
  if(!work.solved){
    correction??=pureTwist(table);
    const a=correction.source;
    if(correction.p[a]===work.permutation[a])run(correction.word);
    else if(correction.p[correction.p[a]]===work.permutation[a])run(invert(correction.word));
    else throw Error('Invalid last-pair flip or orientation in imported Slice Kilominx state.');
  }
  const plan=compact(out).map(i=>moves[i]), replay=new SliceKilominx(snapshot);
  if(!work.solved||!plan.every(m=>replay.turn(m))||!replay.solved)throw Error('Slice Kilominx solution replay failed.');
  report(1,'Verified every corner sticker');
  return plan;
}
