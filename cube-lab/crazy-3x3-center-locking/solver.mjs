import Cube from '../vendor/cubejs/solve.mjs';
import { apply,turn,home,inner,outer,dot,motionAxes,perms,moves,faceNames,solved,reverse,compose } from './model.mjs';
const identity=n=>Uint8Array.from({length:n},(_,i)=>i);
const parity=p=>p.reduce((a,x,i)=>a^p.slice(0,i).reduce((b,y)=>b^(y>x),0),0);
const power=Array.from({length:6},(_,i)=>4**i);
const plus=(x,y)=>power.reduce((z,p)=>z+((Math.floor(x/p)+Math.floor(y/p))%4)*p,0);
const encode=e=>e.reduce((k,x,i)=>k+((x%4+4)%4)*power[i],0);
const exp=word=>{const e=Array(6).fill(0);for(const {face,direction} of word)e[face]+=direction;return encode(e);};
const gcd=(a,b)=>b?gcd(b,a%b):a;
const cycles=p=>{
  const checked=new Set(); let order=1;
  for(let i=0;i<p.length;i++){if(checked.has(i))continue;let j=i,n=0;while(!checked.has(j)){checked.add(j);j=p[j];n++;}order=order*n/gcd(order,n);}
  return order;
};
const coreText=s=>Array.from(s.outer,x=>faceNames[Math.floor(x/9)]).join('');
const belts=motionAxes.slice(0,6).map(n=>inner.flatMap((t,i)=>dot(t.loc,n)>.5&&dot(t.normal,n)<.5?[i]:[]));
const phasePerm=belts.map((_,f)=>{
  const p=perms[2*f].inner;
  return [identity(24),p,compose(p,p),compose(compose(p,p),p)];
});
export function phases(s){
  return belts.map((points,f)=>phasePerm[f].findIndex(p=>points.every(i=>p[i]===s.inner[i])));
}
let table;
export function catalog(){
  if(table)return table;
  const relators=new Map();
  const add=(code,word)=>{if(code&&(!relators.has(code)||relators.get(code).length>word.length))relators.set(code,word);};
  const visit=(prefix,powerWord)=>{
    if(prefix.length>1){
      const n=cycles(powerWord);
      if(n*prefix.length<=220){
        const code=encode(Array.from({length:6},(_,i)=>n*prefix.reduce((s,m)=>s+(m.face===i?m.direction:0),0)));
        if(code){
          const word=Array.from({length:n},()=>prefix).flat();
          add(code,word);const inv=reverse(word);add(exp(inv),inv);
        }
      }
    }
    if(prefix.length===4)return;
    for(let i=0;i<12;i++){
      if(moves[i].face===prefix.at(-1)?.face&&!((i%2===0)&&prefix.at(-1)?.direction===1))continue;
      visit([...prefix,moves[i]],compose(powerWord,perms[i].outer));
    }
  };
  visit([],identity(54));
  const distance=new Float64Array(4096).fill(Infinity), prev=new Int16Array(4096).fill(-1), via=Array(4096);
  distance[0]=0;
  const visited=new Uint8Array(4096);
  let count=0;
  while(true){
    let k=-1,best=Infinity;
    for(let i=0;i<4096;i++)if(!visited[i]&&distance[i]<best){best=distance[i];k=i;}
    if(k<0)break;
    visited[k]=1;count++;
    for(const [r,w] of relators){
      const x=plus(k,r),cost=best+w.length;
      if(cost<distance[x]){distance[x]=cost;prev[x]=k;via[x]=w;}
    }
  }
  if(count!==2048)throw new Error('Incomplete Crazy cube relator catalog: '+count);
  return table={count,relators,plan(key){
    if(!Number.isFinite(distance[key]))throw new Error('The inner circle turns are incompatible with the outer state.');
    const words=[];
    for(let k=key;k!==0;k=prev[k])words.push(via[k]);
    return words.reverse().flat();
  }};
}
export function normalize(s){
  const center=x=>[4,13,22,31,40,49].map(i=>x.outer[i]);
  const centers=center(home()).join();
  const root=center(s).join();
  const seen=new Set([root]);const q=[{s,word:[]}];
  for(let i=0;i<q.length;i++){
    const {s,word}=q[i];
    if(center(s).join()===centers)return {s,word};
    for(const m of moves.slice(12)){
      const t=turn(s,m),key=center(t).join();
      if(!seen.has(key)){seen.add(key);q.push({s:t,word:[...word,m]});}
    }
  }
  throw new Error('The center arrangement is not a rotation of the cube.');
}
function checked(snapshot){
  if(!snapshot||snapshot.outer?.length!==54||snapshot.inner?.length!==24)throw new Error('Invalid Crazy cube snapshot.');
  for(const [key,n] of [['outer',54],['inner',24]])if(new Set(snapshot[key]).size!==n||Array.from(snapshot[key]).some(x=>!Number.isInteger(x)||x<0||x>=n))throw new Error('Duplicate or invalid sticker.');
  const state={outer:Uint8Array.from(snapshot.outer),inner:Uint8Array.from(snapshot.inner)};
  const normalized=normalize(state);
  const e=phases(normalized.s);
  if(e.some(x=>x<0))throw new Error('An inner circle belt is not in a cyclic orientation.');
  const text=coreText(normalized.s), cubies=Cube.fromString(text);
  if(cubies.asString()!==text||new Set(cubies.cp).size!==8||new Set(cubies.ep).size!==12||
     cubies.co.reduce((a,b)=>a+b,0)%3||cubies.eo.reduce((a,b)=>a+b,0)%2||parity(cubies.cp)!==parity(cubies.ep))
    throw new Error('The outer cube cannot be reached by legal moves.');
  if(e.reduce((a,b)=>a+b,0)%2!==parity(cubies.cp))throw new Error('Inner circle orientation parity must match the outer cube.');
  return {state,normalized,cubies};
}
export function validate(snapshot){return checked(snapshot).state;}
let ready=false;
export function solve(snapshot,progress=()=>{}){
  const {state,normalized,cubies}=checked(snapshot);
  if(solved(state))return [];
  let cur=normalized.s;
  const plan=normalized.word.slice(), add=word=>{cur=apply(cur,word);plan.push(...word);};
  if(coreText(cur)!==coreText(home())){
    progress('Solving the outer 3×3',.18);
    if(!ready){Cube.initSolver();ready=true;}
    const word=cubies.solve().trim().split(/\s+/).flatMap(token=>Array.from({length:token.endsWith('2')?2:1},()=>({face:faceNames.indexOf(token[0]),direction:token.endsWith("'")?-1:1})));
    add(word);
  }
  if(coreText(cur)!==coreText(home()))throw new Error('The outer cube did not solve.');
  progress('Aligning the center circle belts',.70);
  add(catalog().plan(encode(phases(cur).map(x=>-x))));
  if(!solved(cur)||!solved(apply(state,plan)))throw new Error('Crazy cube solution failed replay verification.');
  return plan;
}
