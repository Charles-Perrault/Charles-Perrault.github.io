import {algebra} from './model.mjs';
const map=algebra.maps.filter((_,i)=>i%4<2),n=map[0].length;
const types=algebra.kinds, family=i=>Math.floor(i/60), physical=i=>family(i)+':'+types[family(i)][i%60];
const identity=Uint16Array.from({length:n},(_,i)=>i);
const compose=(p,q)=>p.map(x=>q[x]);
const inverse=p=>p.reduce((q,x,i)=>(q[x]=i,q),p.slice());
const flip=w=>w.toReversed().map(i=>i^1);
const evalWord=w=>w.reduce((p,m)=>compose(p,map[m]),identity);
const gcd=(a,b)=>b?gcd(b,a%b):a, lcm=(a,b)=>a/gcd(a,b)*b;
function cycles(p,filter=()=>true){
 const seen=new Uint8Array(n),cs=[];
 for(let i=0;i<n;i++)if(!seen[i]&&filter(i)){
  const q=[];for(let j=i;!seen[j];j=p[j]){seen[j]=1;q.push(j);}
  if(q.length>1)cs.push(q);
 }
 return cs;
}
function power(p,k){
 let out=identity;
 for(;k;k=Math.floor(k/2)){if(k&1)out=compose(out,p);p=compose(p,p);}
 return out;
}
const shortest=Array(5).fill(Infinity);
function search(w){
 const p=evalWord(w),cs=cycles(p);
 for(let familyId=1;familyId<5;familyId++){
  if(!cs.some(c=>family(c[0])===familyId))continue;
  const k=cs.filter(c=>family(c[0])!==familyId).reduce((m,c)=>lcm(m,c.length),1);
  const length=k*w.length;
  if(length>=shortest[familyId])continue;
  const pp=power(p,k),now=cycles(pp,i=>family(i)===familyId);
  if(!now.length)continue;
  const support=new Set(now.flat().map(physical));
  if(support.size===3&&now.every(c=>c.length===3)){
   shortest[familyId]=length;console.log('pure',familyId,length,JSON.stringify({w,k,partner:-1}));continue;
  }
  const flip=inverse(pp);
  for(const [i,q] of map.entries()){
   if(length*2+2>=shortest[familyId])continue;
   const overlap=new Set(cycles(q,k=>family(k)===familyId).flat().map(physical).filter(x=>support.has(x)));
   if(overlap.size!==1)continue;
   const comm=compose(compose(compose(pp,q),flip),map[i^1]),rest=cycles(comm,i=>family(i)===familyId);
   if(new Set(rest.flat().map(physical)).size!==3||rest.some(c=>c.length!==3))continue;
   shortest[familyId]=length*2+2;
   console.log('pure',familyId,length*2+2,JSON.stringify({w,k,partner:i}));
  }
 }
}
const comm=(a,b)=>[...a,...b,...flip(a),...flip(b)];
for(let a=0;a<6;a++)for(let b=0;b<24;b++){
 if((a>>1)===(b>>1))continue;
 search([a,b]);search(comm([a],[b]));
 for(let c=0;c<24;c++){
   search([a,b,c]);search(comm([a],[c,b,c^1]));search([...comm([a],[b]),c]);
 }
}
