import{groupModel}from'./algebra.mjs';
const {types,moves}=groupModel;
const I=Uint8Array.from({length:types.length*12},(_,i)=>i);
const compose=(p,q)=>p.map(x=>q[x]);
const inverse=w=>w.toReversed().map(x=>x^1);
const multiply=w=>w.reduce((p,i)=>compose(p,moves[i]),I);
const cycleWord=(a,b)=>[...a,...b,...inverse(a),...inverse(b)];
const repeat=(w,k)=>Array.from({length:k},()=>w).flat();
const gcd=(a,b)=>b?gcd(b,a%b):a;
const lcm=(a,b)=>a*b/gcd(a,b);
function cycles(p){
 const seen=new Set(),cs=[];
 for(const i of I)if(!seen.has(i)){
  const c=[];for(let j=i;!seen.has(j);j=p[j]){seen.add(j);c.push(j);}
  if(c.length>1)cs.push(c);
 }
 return cs;
}
const phys=i=>Math.floor(i/12)+','+types[Math.floor(i/12)][i%12];
const best=new Map();
function examine(w){
 const p=multiply(w),cs=cycles(p);
 for(let i=0;i<types.length;i++){
  if(!cs.some(c=>Math.floor(c[0]/12)===i))continue;
  const power=cs.filter(c=>Math.floor(c[0]/12)!==i).reduce((z,c)=>lcm(z,c.length),1);
  const pure=repeat(w,power),km=pure.length;
  for(let g=-1;g<16;g++){
   const q=g<0?pure:cycleWord(pure,[g]);
   if(q.length>=(best.get(i)?.length??10000))continue;
   const arr=cycles(multiply(q));
   if(!arr.length||arr.some(c=>c.length!==3||Math.floor(c[0]/12)!==i)||
     new Set(arr.flat().map(phys)).size!==3)continue;
   best.set(i,q);console.log(i,q.length,JSON.stringify({w,power,g}));
  }
 }
}
for(let a=0;a<16;a++)for(let b=0;b<16;b++){
 examine([a,b]);examine(cycleWord([a],[b]));
 for(let c=0;c<16;c++){
  examine([a,b,c]);examine(cycleWord([a],[c,b,c^1]));examine([...cycleWord([a],[b]),c]);
 }
}
