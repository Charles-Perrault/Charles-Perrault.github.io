import { maps, moves, Kilohexaminx, slots, stickers } from './model.mjs';
const pairs=slots.map((_,i)=>[3*i,3*i+1,3*i+2]);
const pairOf=[];
pairs.forEach((p,i)=>p.forEach(s=>pairOf[s]=i));
const ident=stickers.map((_,i)=>i);
const invert=w=>w.slice().reverse().map(m=>m^1);
const effect=w=>w.reduce((p,m)=>p.map(i=>maps[m][i]),ident);
const seed=[0,4,1,5,8,4,0,5,1,9];

let table;
function tables(){
  if(table)return table;
  const p=effect(seed), a=p.findIndex((j,i)=>j!==i), b=p[a],c=p[b];
  const support=new Set([pairOf[a],pairOf[b],pairOf[c]]);
  if(support.size!==3||p[c]!==a||p.some((v,i)=>support.has(pairOf[i])!==(v!==i)||p[p[v]]!==i))
    throw Error('Invalid Kilohexaminx paired 3-cycle.');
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
  if(q.length!==20*19*18*3**3)throw Error('Incomplete Kilohexaminx triple table: '+q.length);
  return table=(a,b,c)=>{
    let i=packed(a,b,c),setup=[];
    if(parents[i]<0)throw Error('Invalid Kilohexaminx triple.');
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
  // The cycles have the same placement effect; their difference transfers a corner twist without moving any corner cell.
  const first=table(a,b,c), second=table(target,b,c);
  return compact(first.concat(invert(second)));
}
export function solveKilohexaminx(snapshot,report=()=>{}){
  const work=new Kilohexaminx(snapshot);
  if(work.solved)return [];
  const direct=maps.findIndex(p=>p.every((v,i)=>v===work.permutation[i]));
  if(direct>=0){
    if(!work.turn(moves[direct])||!work.solved)throw Error('Kilohexaminx one-turn replay failed.');
    return [moves[direct]];
  }
  const table=tables(),out=[];
  const run=w=>{
    for(const id of w){work.turn(moves[id]);out.push(id);}
  };
  report(.14,'Placing the twenty corner cells…');
  for(let n=0;n<20;n++){
    const p=work.permutation;
    const bad=pairs.flatMap((s,i)=>pairOf[p[s[0]]]===i?[]:[i]);
    if(!bad.length)break;
    if(bad.length<3||n===19)throw Error('Invalid Kilohexaminx corner permutation.');
    let best=null,score=Infinity;
    for(const a of bad){
      const target=pairs[a][0], source=p.indexOf(target), from=pairOf[source];
      if(!bad.includes(from)||from===a)throw Error('Missing Kilohexaminx source pair.');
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
  report(.63,'Orienting the corner cells…');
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
  const plan=compact(out).map(i=>moves[i]), replay=new Kilohexaminx(snapshot);
  if(!work.solved||!plan.every(m=>replay.turn(m))||!replay.solved)throw Error('Kilohexaminx solution replay failed.');
  report(1,'Verified every corner sticker');
  return plan;
}
