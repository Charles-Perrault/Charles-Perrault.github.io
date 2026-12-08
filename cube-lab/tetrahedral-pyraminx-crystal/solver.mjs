import {algebra,home,legal,moves,pieces,pointers,solved,turn,valid} from './model.mjs';

const {base,kinds,maps}=algebra,N=60;
const family=x=>Math.floor(x/N);
const cell=x=>kinds[family(x)][x%N];
const oldToNew=i=>(i>>1)*4+(i&1);
const inverse=w=>w.toReversed().map(i=>moves[i].inverse);
const rootWords=[
  {family:2,w:[0,5,2,4,1,5,3,4],repeat:5,partner:4},
  {family:3,w:[0,3,6,2,1,3,7,2],repeat:7},
  {family:4,w:[0,6,1,7],repeat:1},
];
const oldMap=maps.flatMap((p,i)=>i%4<2?[i]:[]);
function seed({w,repeat,partner}){
  const pattern=Array.from({length:repeat},()=>w.map(oldToNew)).flat();
  return partner===undefined?pattern:[...pattern,oldToNew(partner),...inverse(pattern),oldToNew(partner^1)];
}
let tables;
export function compile(){
  if(tables)return tables;
  return tables=rootWords.map(item=>{
    const {family:k}=item,word=seed(item),act=p=>word.reduce((a,g)=>maps[g][a],p);
    const points=Array.from({length:N},(_,i)=>k*N+i);
    const changed=points.filter(p=>act(p)!==p),a=changed[0],b=act(a),c=act(b);
    if(new Set(changed.map(cell)).size!==3||act(c)!==a||maps[0].some((_,i)=>family(i)!==k&&act(i)!==i))
      throw Error('A tetrahedral seed does not isolate exactly three pieces.');
    const pack=(x,y,z)=>(x*N+y)*N+z, size=N**3;
    const first=pack(a%N,b%N,c%N),q=new Uint32Array(size),via=new Int8Array(size).fill(-1),d=new Uint8Array(size).fill(255);
    q[0]=first;via[first]=moves.length;d[first]=0;
    let tail=1;
    for(let i=0;i<tail;i++){
      const node=q[i],x=Math.floor(node/(N*N)),y=Math.floor(node/N)%N,z=node%N;
      for(const move of oldMap){
        const p=maps[move],next=pack(p[x+k*N]%N,p[y+k*N]%N,p[z+k*N]%N);
        if(via[next]>=0)continue;
        via[next]=move;d[next]=d[node]+1;q[tail++]=next;
      }
    }
    const span=N/new Set(kinds[k]).size;
    if(tail!==N*(N-span)*(N-2*span))throw Error('Incomplete tetrahedral ordered-triple orbit: '+tail);
    const sizeOfCycle=(x,y,z)=>d[pack(x%N,y%N,z%N)];
    const cycle=(x,y,z)=>{
      let best=null,cost=Infinity,flip=false;
      for(const [g,h,j,r] of [[x,y,z,false],[y,z,x,false],[z,x,y,false],[x,z,y,true],[y,x,z,true],[z,y,x,true]]){
        const p=pack(g%N,h%N,j%N);
        if(d[p]<cost){best=p;cost=d[p];flip=r;}
      }
      if(cost===255)throw Error('The tetrahedral cycle has overlapping pieces.');
      const undo=[];
      for(let p=best;p!==first;){
        const m=moves[via[p]].inverse,perm=maps[m];
        undo.push(m);
        p=pack(perm[Math.floor(p/(N*N))+k*N]%N,perm[Math.floor(p/N)%N+k*N]%N,perm[p%N+k*N]%N);
      }
      return [...undo,...(flip?inverse(word):word),...inverse(undo)];
    };
    return {family:k,size:tail,cycle,sizeOfCycle};
  });
}
function optionalSeats(state){
  const actual=pointers(state);
  const expected=base.slice(),current=actual.slice();
  const num=4,points=Array.from({length:N},(_,i)=>num*N+i),anchors=[];
  for(const x of points)if(!anchors.some(y=>cell(y)===cell(x)))anchors.push(x);
  const emptyHome=anchors.filter(p=>!expected.some(x=>cell(x)===cell(p)));
  const emptyNow=anchors.filter(p=>!current.some(x=>cell(x)===cell(p)));
  if(!emptyHome.length||emptyHome.length!==emptyNow.length)throw Error('Incomplete tetrahedral vacant slots.');
  for(const x of emptyHome){
    expected.push(x);
    const same=emptyNow.findIndex(y=>cell(y)===cell(x));
    current.push(emptyNow.splice(same>=0?same:0,1)[0]);
  }
  const edges=expected.flatMap((p,i)=>family(p)===num?[i]:[]);
  const parity=edges.map(i=>anchors.findIndex(a=>cell(a)===cell(current[i])));
  const order=edges.map(i=>anchors.findIndex(a=>cell(a)===cell(expected[i])));
  const odd=p=>p.reduce((n,v,i)=>n+p.slice(i+1).filter(u=>v>u).length,0)%2;
  if(odd(parity)!==odd(order)){
    const i=expected.length-1,j=i-1;
    [current[i],current[j]]=[current[j],current[i]];
  }
  const orient=(x)=>Number(x!==anchors.find(p=>cell(p)===cell(x)));
  if(edges.reduce((n,i)=>n+orient(current[i])+orient(expected[i]),0)%2){
    const i=expected.length-1;
    current[i]=points.find(x=>cell(x)===cell(current[i])&&x!==current[i]);
  }
  return {expected,current};
}
const exactKey=state=>String.fromCharCode(...state);
let near;
function quick(state){
  if(!near){
    const identity=home();
    near=new Map([[exactKey(identity),[]]]);
    for(const a of legal(identity)){
      const first=turn(identity,a), k=exactKey(first);
      if(!near.has(k))near.set(k,inverse([a]));
    }
    for(const a of legal(identity)){
      const first=turn(identity,a);
      for(const b of legal(first)){
        if(moves[a].axis===moves[b].axis)continue;
        const at=exactKey(turn(first,b));
        if(!near.has(at))near.set(at,inverse([a,b]));
      }
    }
  }
  let best=near.get(exactKey(state));
  if(best)return best;
  for(const a of legal(state)){
    const s=turn(state,a),tail=near.get(exactKey(s));
    if(tail&&(!best||tail.length+1<best.length))best=[a,...tail];
  }
  if(best&&best.length<=3)return best;
  for(const a of legal(state)){
    const s=turn(state,a);
    for(const b of legal(s)){
      if(moves[a].axis===moves[b].axis)continue;
      const tail=near.get(exactKey(turn(s,b)));
      if(tail&&(!best||tail.length+2<best.length))best=[a,b,...tail];
    }
  }
  return best;
}
export function solve(state,report=()=>{}){
  if(!valid(state))throw Error('Malformed Tetrahedral Crystal snapshot.');
  if(solved(state))return [];
  const near=quick(state);
  if(near){
    if(!solved(near.reduce(turn,state)))throw Error('Short tetrahedral solve replay failed.');
    report(1,'Solution verified');return near;
  }
  const table=compile(), {expected,current}=optionalSeats(state);
  let output=[];
  function apply(w){
    for(const m of w){
      current.forEach((p,i)=>{current[i]=maps[m][p];});
      const tail=output.at(-1),a=moves[tail],b=moves[m];
      if(a?.axis===b.axis){
        output.pop();
        const k=((a.steps+b.steps+2)%5+5)%5-2;
        if(k)output.push(b.axis*4+[1,-1,2,-2].indexOf(k));
      }else output.push(m);
    }
  }
  report(.22,'Restoring center orientations');
  for(const [i,t] of expected.entries())if(family(t)===1&&current[i]!==t){
    const m=moves.findIndex((_,g)=>maps[g][current[i]]===t);
    if(m<0)throw Error('The center orientation does not match its physical slot.');
    apply([m]);
  }
  for(const [index,{family:k,cycle}] of table.entries()){
    const members=expected.flatMap((p,i)=>family(p)===k?[i]:[]);
    const remaining=new Set(members);
    for(const p of members){
      remaining.delete(p);
      if(cell(current[p])===cell(expected[p]))continue;
      const helper=[...remaining].find(q=>cell(expected[q])!==cell(current[p]));
      if(helper===undefined)throw Error('Unreachable odd tetrahedral permutation.');
      apply(cycle(current[p],expected[p],expected[helper]));
    }
    const still=members.filter(i=>current[i]!==expected[i]),sink=still.pop();
    for(const p of still){
      const j=members.find(i=>i!==p&&i!==sink);
      apply([...cycle(current[p],expected[j],expected[sink]),...inverse(cycle(expected[p],expected[j],expected[sink]))]);
    }
    if(members.some(i=>current[i]!==expected[i]))throw Error('Residual tetrahedral twist.');
    report(.42+.17*index,'Restoring piece family '+(index+1));
  }
  let replay=state;
  output=output.filter(m=>{const s=turn(replay,m);if(!s)return false;replay=s;return true;});
  if(!solved(replay))throw Error('The physical tetrahedral replay did not restore all solids.');
  report(1,'Solution verified');
  return output;
}
