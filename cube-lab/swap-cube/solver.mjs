import {cells,stickers,axes,destinations,fromState,home,HUB,isExact,moves,label,turn} from './model.mjs';
const N=stickers.length,S=N*N,C=cells.length;
const id=i=>Math.floor(i/3);
const order=cells.map(({p},i)=>p[0]*p[1]*p[2]>0?[3*i,3*i+1,3*i+2]:[3*i,3*i+2,3*i+1]);
const rank=new Uint8Array(N),shift=[new Uint8Array(N),new Uint8Array(N),new Uint8Array(N)];
order.forEach(q=>q.forEach((v,i)=>{
  rank[v]=i;
  for(let j=0;j<3;j++)shift[j][v]=q[(i+j)%3];
}));
const picks=new Map(moves.map((m,i)=>[label(m),i]));
const seed=s=>s.split('|').map(k=>picks.get(k));
const inv=w=>w.slice().reverse().map(i=>i^1);
const map=w=>w.reduce((p,i)=>p.map(j=>destinations[i][j]),home());
const support=p=>Array.from(p).flatMap((v,i)=>v===i?[]:[i]);
const cornerSeed=seed('AL|AF|AR|AF′|AL′|AF|AR′|AF′');
const twistSeed=seed('AL|AF|AR′|Top swap|AF|Top swap′|AR|AF′|AL′|Top swap|AF′|Top swap′');
function canonical(a,b,c){
  if(id(b)<id(a)&&id(b)<id(c)){const t=a;a=b;b=c;c=t;}
  else if(id(c)<id(a)&&id(c)<id(b)){const t=c;c=b;b=a;a=t;}
  const s=shift[(3-rank[a])%3];
  return s[a]*S+s[b]*N+s[c];
}
const maxCatalog=(C*(C-1)*(C-2)/3)*9;
function transpose(type){
  const triple=type==='cycle',w=triple?cornerSeed:twistSeed,perm=map(w),moved=support(perm);
  let a,b,c,keyA,keyB;
  if(triple){
    a=moved[0];b=perm[a];c=perm[b];
    if(moved.length!==9||new Set([a,b,c].map(id)).size!==3||perm[c]!==a)throw Error('Invalid Swap Cube cycle seed.');
    keyA=canonical(a,b,c);keyB=canonical(a,c,b);
  }else{
    const pieces=[...new Set(moved.map(id))];
    a=pieces.find(p=>rank[perm[3*p]]===1);b=pieces.find(p=>rank[perm[3*p]]===2);
    if(moved.length!==6||pieces.length!==2||a===undefined||b===undefined||
      moved.some(i=>id(i)!==id(perm[i])))throw Error('Invalid Swap Cube balanced twist seed.');
    keyA=a*C+b;keyB=b*C+a;
  }
  const prev=new Int32Array(triple?S*N:C*C).fill(-3),via=new Uint8Array(prev.length),depth=new Uint8Array(prev.length);
  const queue=new Int32Array(triple?maxCatalog:C*(C-1));
  queue[0]=keyA;queue[1]=keyB;prev[keyA]=-1;prev[keyB]=-2;
  let tail=2,max=0;
  for(let head=0;head<tail;head++){
    const current=queue[head];
    if(triple){a=Math.floor(current/S);b=Math.floor(current/N)%N;c=current%N;}
    else{a=3*Math.floor(current/C);b=3*(current%C);}
    for(let j=0;j<destinations.length;j++){
      const p=destinations[j];
      if(p[a]===a&&p[b]===b&&(!triple||p[c]===c))continue;
      const next=triple?canonical(p[a],p[b],p[c]):id(p[a])*C+id(p[b]);
      if(prev[next]!==-3)continue;
      prev[next]=current;via[next]=j;depth[next]=depth[current]+1;max=Math.max(max,depth[next]);queue[tail++]=next;
    }
  }
  if(tail!==queue.length)throw Error('Incomplete Swap Cube '+type+' conjugacy catalog.');
  return {
    count:tail,max:w.length+2*max,cost:k=>w.length+2*depth[k],
    word(k){
      const route=[];
      while(prev[k]>=0){route.push(via[k]);k=prev[k];}
      if(prev[k]===-3)throw Error('Unreachable Swap Cube insertion.');
      return [...route.map(i=>i^1),...(prev[k]===-1?w:inv(w)),...route.reverse()];
    },
  };
}
let tables;
const prepare=()=>tables??={cycle:transpose('cycle'),twist:transpose('twist')};
export function statistics(){
  const {cycle,twist}=prepare();
  const factorial=Array.from({length:C},(_,i)=>BigInt(i+1)).reduce((p,n)=>p*n,1n);
  return {labeledStates:factorial*3n**BigInt(C-1),cycles:cycle.count,twists:twist.count,
    upperBound:1+(C-2)*cycle.max+(C-1)*twist.max};
}
const key=p=>String.fromCharCode(...p);
let near;
function shortPlan(st){
  if(!near){
    const start=home();near=new Map([[key(start),[]]]);
    for(let a=0;a<moves.length;a++){
      const s=turn(start,moves[a]);near.set(key(s),[a^1]);
      for(let b=0;b<moves.length;b++){
        const k=key(turn(s,moves[b]));if(!near.has(k))near.set(k,[b^1,a^1]);
      }
    }
  }
  if(near.has(key(st)))return near.get(key(st));
  for(let i=0;i<moves.length;i++){
    const s=turn(st,moves[i]),p=near.get(key(s));
    if(p)return [i,...p];
  }
}
function shrink(word){
  const out=[];
  for(let i=0;i<word.length;){
    const axis=word[i]>>1,period=axis<HUB?4:5;
    let j=i,sum=0;
    while(j<word.length&&word[j]>>1===axis){sum+=moves[word[j]].direction;j++;}
    let n=(sum%period+period)%period;
    if(n>period/2)n-=period;
    for(let k=0;k<Math.abs(n);k++)out.push(2*axis+Number(n>0));
    i=j;
  }
  return out.length<word.length?shrink(out):out;
}
const fail=()=>{throw Error('No legal solution for this Swap Cube state.');};
export function solve(input,report=()=>{}){
  const start=fromState(input);
  let current=start,plan=shortPlan(start);
  if(!plan){
    plan=[];
    const apply=word=>{for(const i of word){current=turn(current,moves[i]);plan.push(i);}};
    const occupant=i=>id(current[3*i]);
    const markers=Array.from({length:C},(_,i)=>i);
    for(const i of markers){
      const q=order[occupant(i)],offset=rank[current[3*i]];
      if(order[i].some((pos,k)=>current[pos]!==q[(offset+k)%3]))fail();
    }
    if(markers.reduce((s,i)=>s+rank[current[3*i]],0)%3)fail();
    const parity=markers.reduce((s,i)=>s+markers.slice(i+1).filter(j=>occupant(i)>occupant(j)).length,0)%2;
    if(parity)apply([0]);
    report(.12,'Preparing corner insertions');
    const {cycle,twist}=prepare();
    for(;;){
      const wrong=markers.filter(i=>occupant(i)!==i);
      if(!wrong.length)break;
      if(wrong.length<3)fail();
      let best,score=Infinity;
      for(const b of wrong){
        const from=current.indexOf(3*b),a=id(from);
        for(const c of wrong)if(c!==a&&c!==b){
          const fixed=1+Number(occupant(b)===c)+Number(occupant(c)===a);
          for(const x of order[c]){
            const k=canonical(from,3*b,x),cost=cycle.cost(k)/fixed;
            if(cost<score){best=k;score=cost;}
          }
        }
      }
      apply(cycle.word(best));
      report(.12+.56*(1-wrong.length/C),'Placing corners');
    }
    for(;;){
      const twisted=markers.filter(i=>rank[current[3*i]]);
      if(!twisted.length)break;
      if(twisted.length<2)fail();
      const [a,...others]=twisted;let best,score=Infinity;
      for(const b of others){
        const k=rank[current[3*a]]===1?a*C+b:b*C+a;
        const cost=twist.cost(k)/(rank[current[3*a]]===rank[current[3*b]]?1:2);
        if(cost<score){score=cost;best=k;}
      }
      apply(twist.word(best));
    }
  }
  report(.88,'Verifying full legal replay');
  const result=shrink(plan).map(i=>moves[i]);
  if(!isExact(result.reduce(turn,start)))fail();
  report(1,'Solution verified');
  return result;
}
