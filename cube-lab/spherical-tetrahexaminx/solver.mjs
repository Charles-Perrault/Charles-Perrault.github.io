import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {algebra,home,moves,pointers,solved,turn,valid} from './model.mjs';
const seeds={1:[0,4,1,22,0,5,1,23],3:[0,18,1,22,0,19,1,23,0,18,1,22,0,19,1,23]};
const key=s=>String.fromCharCode(...s);
const inverse=path=>path.slice().reverse().map(m=>moves[m].inverse);
const reverseDepth=2,forwardDepth=2;
let nearHome,table;
const {maps,base}=algebra,N=24;
const active=moves.flatMap((m,i)=>i%2?[]:[i]);
const family=p=>Math.floor(p/N),larger=[1,3];
const keys=[...maps[0].keys()].filter(p=>!larger.includes(family(p)));
const smaller=new Map(keys.map((p,i)=>[p,i]));
const core=p=>Uint16Array.from(keys,x=>smaller.get(p[x]));
function buildCycle(k,word){
 const offset=k*N,forward=p=>word.reduce((q,m)=>maps[m][q],p);
 const changed=[...maps[0].keys()].filter(p=>p!==forward(p));
 const [a]=changed,b=forward(a),c=forward(b);
 if(changed.length!==3||changed.some(p=>family(p)!==k)||forward(c)!==a)throw Error('An isolated three-cycle changed its orbit');
 const encode=(a,b,c)=>(a*N+b)*N+c;
 const root=encode(a-offset,b-offset,c-offset),origin=new Int8Array(N**3).fill(-1),depth=new Uint8Array(N**3).fill(255);
 origin[root]=moves.length;depth[root]=0;
 const queue=[root],opts=active.flatMap(i=>[i,i^1]);
 const mapTriple=(p,m)=>{
  const map=maps[m],x=Math.floor(p/N**2),y=Math.floor(p/N)%N,z=p%N;
  return encode(map[offset+x]-offset,map[offset+y]-offset,map[offset+z]-offset);
 };
 for(const p of queue)for(const m of opts){
  const q=mapTriple(p,m);
  if(origin[q]>=0)continue;
  origin[q]=m;depth[q]=depth[p]+1;queue.push(q);
 }
 if(queue.length!==N*(N-1)*(N-2))throw Error('The isolated cycle cannot reach all ordered triples');
 return (a,b,c)=>{
  const [x,y,z]=[a-offset,b-offset,c-offset];
  let min=Infinity,reverse=false,point=0;
  for(const [a,b,c,inverse] of [[x,y,z,false],[y,z,x,false],[z,x,y,false],[x,z,y,true],[z,y,x,true],[y,x,z,true]]){
   const p=encode(a,b,c);
   if(depth[p]<min){min=depth[p];reverse=inverse;point=p;}
  }
  if(min===255||min===Infinity)throw Error('A three-cycle cannot use a piece twice');
  const undo=[];
  for(let p=point;p!==root;){
   const m=origin[p]^1;undo.push(m);p=mapTriple(p,m);
  }
  return [...undo,...(reverse?inverse(word):word),...inverse(undo)];
 };
}
const cycles=larger.map(k=>buildCycle(k,seeds[k]));
const coreBase=base.filter(p=>smaller.has(p)).toSorted((a,b)=>b-a).map(p=>smaller.get(p));
function explore(source,depth,visit){
 const root=key(source),seen=new Map([[root,[]]]),queue=[[source,[]]];
 for(const [s,seq] of queue){
  const hit=visit?.(s,seq);if(hit)return hit;
  if(seq.length===depth)continue;
  for(let m=0;m<moves.length;m++){
   if(m===moves[seq.at(-1)]?.inverse)continue;
   const next=turn(s,m),k=key(next);if(seen.has(k))continue;
   const extended=[...seq,m];seen.set(k,extended);queue.push([next,extended]);
  }
 }
 return visit?null:seen;
}
export function solve(s,progress=()=>{}){
 if(!valid(s))throw Error('Invalid Spherical Tetrahexaminx state');
 if(solved(s))return [];
 nearHome??=explore(home(),reverseDepth);
 const short=explore(s,forwardDepth,(next,path)=>{
   const back=nearHome.get(key(next));
   return back?[...path,...inverse(back)]:null;
 });
 if(short)return verify(short,s);
 progress(.12,'Restoring the diagonal edges and caps');
 table??=stabilizer(active.flatMap(i=>action(core(maps[i]),i/2)),coreBase);
 const current=pointers(s),p=maps[0].map((_,i)=>i);
 current.forEach((v,i)=>p[base[i]]=v);
 const result=[];
 function apply(plan){
  for(const m of plan){
   const map=maps[m];current.forEach((p,i)=>current[i]=map[p]);
   const tail=result.at(-1);
   if((tail===m||tail===(m^1))&&result.length){
    if(tail!==m)result.pop();
    else if(moves[m].kind==='diagonal'){result.pop();result.push(m^1);}
    else if(result.at(-2)===m){result.pop();result.pop();result.push(m^1);}
    else result.push(m);
   }
   else result.push(m);
  }
 }
 // Only the complement of the four large orbits is sifted. The remaining
 // permutations are then removed by independently certified 3-cycles.
 apply(solvePermutation(core(p),table,{partial:true,maxMoves:Infinity}));
 for(const [index,k] of larger.entries()){
  progress(.35+index*.11,'Restoring the two 24-piece orbits');
  const live=base.flatMap((p,i)=>family(p)===k?[i]:[]);
  for(const [j,i] of live.entries()){
   if(current[i]===base[i])continue;
   const helper=live.slice(j+1).find(q=>base[q]!==current[i]);
   if(helper===undefined)throw Error('An imported orbit has an invalid odd permutation');
   apply(cycles[index](current[i],base[i],base[helper]));
  }
 }
 progress(.87,'Verifying all spherical cap turns');
 return verify(result,s);
}
function verify(plan,state){
 let s=state;
 for(const m of plan){
  s=turn(s,m);
  if(!s)throw Error('The solver proposed a blocked move');
 }
 if(!solved(s))throw Error('The verified solution did not restore every piece');
 return plan;
}
