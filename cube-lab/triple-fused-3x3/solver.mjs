import {cells,stickers,bySticker,destinations,fromState,home,isSolved,inverse,label,moves,turn} from './model.mjs';

const rep=(labelText)=>moves.find(m=>label(m)===labelText);
const fromWord=s=>s.split(' ').map(rep);
const inverseWord=w=>w.slice().reverse().map(inverse);
const mapOf=m=>destinations[2*m.axis+Number(m.direction>0)];
const onWord=w=>w.reduce((p,m)=>p.map(i=>mapOf(m)[i]),home());
const moved=p=>Array.from(p).flatMap((x,i)=>x===i?[]:[i]);
const markCount=stickers.length;
const edges=[],corners=[],byCell=cells.map(({p},id)=>p.flatMap((x,i)=>x?[bySticker.get(id*3+i)]:[]));
for(const [id,facets] of byCell.entries()){
  if(facets.length===2)edges.push(id);
  if(facets.length===3){
    corners.push(id);
    if(cells[id].p.reduce((n,x)=>n*x,1)<0)[facets[1],facets[2]]=[facets[2],facets[1]];
  }
}
const edgeOrbit=new Set([byCell[edges[0]][0]]);
for(const a of edgeOrbit)for(const p of destinations)edgeOrbit.add(p[a]);
for(const i of edges)if(!edgeOrbit.has(byCell[i][0]))byCell[i].reverse();

const encode=q=>String.fromCharCode(...q);
const turnOrder=m=>m.axis<6?4:3;
function simplify(w){
  const out=[];
  for(let i=0;i<w.length;){
    const axis=w[i].axis;
    let j=i,n=0;
    while(j<w.length&&w[j].axis===axis)n+=w[j++].direction;
    const order=turnOrder(w[i]);
    n=(n%order+order)%order;
    if(n===order-1)out.push({axis,direction:-1});
    else for(let r=0;r<n;r++)out.push({axis,direction:1});
    i=j;
  }
  return out.length<w.length?simplify(out):out;
}
function cornerShifts(t){
  const q=t.map(i=>byCell[stickers[i].id]),i=t.map((k,a)=>q[a].indexOf(k));
  return [t,...[1,2].map(s=>q.map((markers,a)=>markers[(i[a]+s)%3]))];
}
function tripleKey(t,kind){
  let best;
  for(const [a,b,c] of kind==='corner'?cornerShifts(t):[t]){
    const code=encode([a,b,c]),r1=encode([b,c,a]),r2=encode([c,a,b]),k=[code,r1,r2].sort()[0];
    if(best===undefined||k<best)best=k;
  }
  return best;
}
const initSeeds={
  edge:'AL AR Ring AR′ AL′ AR Ring′ AR′',
  corner:'AL Bottom CR Bottom′ AL′ Bottom CR′ Bottom′',
  twist:'AL′ AR AL AR′ AL′ AR AL AR′ Bottom AR AL′ AR′ AL AR AL′ AR′ AL Bottom′',
};
function cycles(kind){
  const w=fromWord(initSeeds[kind]),p=onWord(w);
  const choose=kind==='edge'?edges:corners;
  const ids=[...new Set(moved(p).map(i=>stickers[i]?.id))];
  if(ids.length!==3||ids.some(i=>!choose.includes(i)))throw Error('Invalid Triple Fused 3×3×3 three-cycle seed.');
  const a=byCell[ids[0]][0],b=p[a],c=p[b];
  if(p[c]!==a||new Set([a,b,c].map(i=>stickers[i].id)).size!==3)throw Error('Three-cycle has residual orientation.');
  const k=t=>tripleKey(t,kind),q=[[a,b,c],[a,c,b]],table=new Map([[k(q[0]),w],[k(q[1]),inverseWord(w)]]);
  for(const t of q)for(const m of moves){
    const perm=mapOf(m),next=t.map(i=>perm[i]),key=k(next);
    if(table.has(key))continue;
    table.set(key,simplify([inverse(m),...table.get(k(t)),m]));q.push(next);
  }
  const n=choose.length,expected=n*(n-1)*(n-2)/3*(kind==='corner'?9:1);
  if(table.size!==expected)throw Error('Incomplete '+kind+' three-cycle table: '+table.size+' of '+expected);
  return table;
}
const cycleTwist=(s,id)=>byCell[id].indexOf(s[byCell[id][0]]);
function twists(){
  const w=fromWord(initSeeds.twist),p=onWord(w);
  const ids=[...new Set(moved(p).map(i=>stickers[i]?.id))];
  const a=ids.find(i=>cycleTwist(p,i)===1),b=ids.find(i=>cycleTwist(p,i)===2);
  if(ids.length!==2||!corners.includes(a)||!corners.includes(b))throw Error('Invalid coupled corner twist seed.');
  const k=t=>encode(t),q=[[a,b],[b,a]],table=new Map([[k(q[0]),w],[k(q[1]),inverseWord(w)]]);
  for(const t of q)for(const m of moves){
    const perm=mapOf(m),next=t.map(i=>stickers[perm[byCell[i][0]]].id),key=k(next);
    if(table.has(key))continue;
    table.set(key,simplify([inverse(m),...table.get(k(t)),m]));q.push(next);
  }
  if(table.size!==corners.length*(corners.length-1))throw Error('Incomplete corner twist table.');
  return table;
}
let catalog,near;
const prepare=()=>catalog??=Object.fromEntries([['edge',cycles('edge')],['corner',cycles('corner')],['twist',twists()]]);
export function statistics(){
  const t=prepare(),size=Object.fromEntries(Object.entries(t).map(([k,v])=>[k,v.size]));
  const f=n=>Array.from({length:n},(_,i)=>BigInt(i+1)).reduce((a,b)=>a*b,1n);
  const longest=k=>Math.max(...Array.from(t[k].values(),w=>w.length));
  return {
    labeledStates:27n*f(18)*f(21)*3n**17n/2n,catalogSizes:size,
    upperBound:4+(edges.length-2)*longest('edge')+(corners.length-2)*longest('corner')+(corners.length-1)*longest('twist'),
  };
}
function shortSolve(state){
  if(!near){
    const start=home();near=new Map([[encode(start),[]]]);
    for(const a of moves)for(const b of [null,...moves]){
      const k=encode(b?turn(turn(start,a),b):turn(start,a)),w=b?[inverse(b),inverse(a)]:[inverse(a)];
      if((near.get(k)?.length??Infinity)>w.length)near.set(k,w);
    }
  }
  const p=near.get(encode(state));if(p)return p;
  for(const a of moves){
    const s=turn(state,a),found=near.get(encode(s));if(found)return [a,...found];
  }
  for(const a of moves)for(const b of moves){
    const out=near.get(encode(turn(turn(state,a),b)));if(out)return [a,b,...out];
  }
}
const occupant=(s,i)=>stickers[s[byCell[i][0]]]?.id;
const parity=(s,ids)=>ids.reduce((n,a,i)=>n+ids.slice(i+1).filter(b=>occupant(s,a)>occupant(s,b)).length,0)%2;
const invalid=()=>{throw Error('No legal solution for this Triple Fused 3×3×3 state.');};
export function solve(input,report=()=>{}){
  const state=fromState(input);let current=state,plan=shortSolve(state);
  if(!plan){
    plan=[];
    const apply=w=>{for(const m of w){if(!m)invalid();current=turn(current,m);plan.push(m);}};
    for(let k=0;k<3;k++){
      const i=markCount+3*k,delta=current[i]-i;
      if(delta<0||delta>2||[1,2].some(j=>current[i+j]!==i+(delta+j)%3))invalid();
      if(delta)apply([{axis:6+k,direction:delta===1?1:-1}]);
    }
    for(const [id,facets] of byCell.entries()){
      const kind=facets.length;
      if(kind===1&&current[facets[0]]!==facets[0])invalid();
      if(kind<2)continue;
      const owner=occupant(current,id),source=byCell[owner];
      if(source?.length!==kind)invalid();
      if(kind===2&&facets.some((f,i)=>current[f]!==source[i]))invalid();
      if(kind===3){
        const offset=source.indexOf(current[facets[0]]);
        if(offset<0||facets.some((f,i)=>current[f]!==source[(i+offset)%3]))invalid();
      }
    }
    const cornerParity=parity(current,corners);
    if(cornerParity!==parity(current,edges))invalid();
    if(cornerParity)apply([rep('AL')]);
    report(.12,'Preparing verified three-cycles');
    const t=prepare();
    for(const [kind,ids] of [['edge',edges],['corner',corners]]){
      for(;;){
        const wrong=ids.filter(i=>occupant(current,i)!==i);
        if(!wrong.length)break;
        if(wrong.length<3)invalid();
        let choice,score=Infinity;
        for(const b of wrong){
          const a=wrong.find(i=>occupant(current,i)===b);
          for(const c of wrong)if(c!==a&&c!==b){
            for(const mark of byCell[c].slice(0,kind==='corner'?3:1)){
              const keys=[Array.from(current).indexOf(byCell[b][0]),byCell[b][0],mark];
              const w=t[kind].get(tripleKey(keys,kind));
              const fixed=1+Number(occupant(current,b)===c)+Number(occupant(current,c)===a);
              if(w&&w.length/fixed<score){choice=w;score=w.length/fixed;}
            }
          }
        }
        if(!choice)invalid();
        apply(choice);
      }
      report(kind==='edge'?.48:.68,kind==='edge'?'Edges placed':'Corners placed');
    }
    const twisted=()=>corners.filter(i=>cycleTwist(current,i)!==0);
    if(corners.reduce((sum,i)=>sum+cycleTwist(current,i),0)%3)invalid();
    while(twisted().length){
      const [a,...rest]=twisted();let best,dist=Infinity;
      for(const b of rest){
        // Source→destination marker shifts invert the imported state shift.
        const w=t.twist.get(encode(cycleTwist(current,a)===1?[a,b]:[b,a]));
        const cost=w.length/(1+Number(cycleTwist(current,a)!==cycleTwist(current,b)));
        if(cost<dist){best=w;dist=cost;}
      }
      if(!best)invalid();
      apply(best);
    }
  }
  const result=simplify(plan);
  report(.85,'Verifying legal replay');
  if(!isSolved(result.reduce(turn,state)))invalid();
  report(1,'Solution verified');
  return result;
}
