import {axes,classes,destinations,fromState,home,inverse,isSolved,label,moves,turn} from './model.mjs';
const unique=moves.filter(m=>m.axis>=6||m.direction<0);
const byLabel=new Map(unique.map(m=>[label(m),m]));
const mapOf=m=>destinations[2*m.axis+Number(m.direction>0)];
const key=p=>String.fromCharCode(...p);
const tripKey=([a,b,c])=>a<b&&a<c?key([a,b,c]):b<c?key([b,c,a]):key([c,a,b]);
const seedText=[
  'AL Bottom′ BR Bottom AL Bottom′ BR Bottom',
  'AL Bottom′ AR Bottom AL Bottom′ AR Bottom',
  'AL AR AL Bottom′ AL AR AL Bottom AL AR AL Bottom′ AL AR AL Bottom',
  'AR AL AR Bottom′ AR AL AR Bottom AR AL AR Bottom′ AR AL AR Bottom',
];
const compress=word=>{
  const out=[];
  for(const m of word){
    const prior=out.at(-1);
    if(prior?.axis!==m.axis){out.push(m);continue;}
    out.pop();
    if(m.axis>=6&&m.direction===prior.direction)out.push(inverse(m));
  }
  return out;
};
let catalogs;
function catalog(kind){
  const word=seedText[kind].split(' ').map(s=>byLabel.get(s));
  // Read the source→destination mapping of the proposed physical algorithm.
  const action=word.reduce((p,m)=>p.map(i=>mapOf(m)[i]),home());
  const support=Array.from(action).flatMap((x,i)=>x===i?[]:[i]);
  const a=support[0],b=action[a],c=action[b];
  if(support.length!==3||new Set([a,b,c]).size!==3||action[c]!==a||support.some(i=>!classes[kind].includes(i))){
    throw Error('Triple Fused Domino insertion seed is not a pure three-cycle.');
  }
  const first=[a,b,c],reverse=[a,c,b];
  const paths=new Map([[tripKey(first),word],[tripKey(reverse),word.slice().reverse().map(inverse)]]);
  const queue=[first,reverse];
  for(const triple of queue){
    const path=paths.get(tripKey(triple));
    for(const m of unique){
      const next=triple.map(i=>mapOf(m)[i]),k=tripKey(next);
      if(paths.has(k))continue;
      paths.set(k,compress([inverse(m),...path,m]));queue.push(next);
    }
  }
  const n=classes[kind].length, expected=n*(n-1)*(n-2)/3;
  if(paths.size!==expected)throw Error('Incomplete Triple Fused Domino three-cycle catalogue.');
  return paths;
}
const prepare=()=>catalogs??=classes.map((_,i)=>catalog(i));
export function statistics(){
  const maps=prepare(),counts=maps.map(m=>m.size);
  const factorial=n=>Array.from({length:n},(_,i)=>BigInt(i+1)).reduce((a,b)=>a*b,1n);
  const labeledStates=classes.reduce((s,c)=>s*factorial(c.length),9n)/4n;
  return {counts,labeledStates,upperBound:4+maps.reduce((s,m,i)=>s+(classes[i].length-2)*Math.max(...Array.from(m.values(),w=>w.length)),0)};
}
const parity=(state,orbit)=>orbit.reduce((p,i,j)=>p+orbit.slice(j+1).filter(k=>state[i]>state[k]).length,0)%2;
let near;
function shortSolve(state){
  if(!near){
    const start=home();near=new Map([[key(start),[]]]);
    for(const a of unique){
      const s=turn(start,a);near.set(key(s),[inverse(a)]);
      for(const b of unique){
        const k=key(turn(s,b));if(!near.has(k))near.set(k,[inverse(b),inverse(a)]);
      }
    }
  }
  const p=near.get(key(state));if(p)return p;
  for(const a of unique){
    const s=turn(state,a),found=near.get(key(s));if(found)return [a,...found];
    for(const b of unique){
      const out=near.get(key(turn(s,b)));if(out)return [a,b,...out];
    }
  }
}
export function solve(input,report=()=>{}){
  const state=fromState(input);
  let current=state,plan=shortSolve(state);
  if(!plan){
    plan=[];
    const execute=word=>{for(const m of word){current=turn(current,m);if(!current)throw Error('Illegal Triple Fused Domino turn.');plan.push(m);}};
    // Each marked hub plate has only one cyclic orientation degree.
    for(const [base,axis] of [[30,6],[33,7]]){
      const offset=current[base]-base;
      if(offset)execute([{axis,direction:offset===1?1:-1}]);
    }
    const parities=classes.map(c=>parity(current,c));
    if(parities[0]!==parities[1]||parities[0]!==((parities[2]+parities[3])%2)){
      throw Error('Unreachable coupled corner/edge parity in Triple Fused Domino.');
    }
    // Either arm half-turn swaps both corner-orbit parities and one edge orbit.
    if(parities[2])execute([byLabel.get('AR')]);
    if(parities[3])execute([byLabel.get('AL')]);
    const tables=prepare();
    for(const [kind,orbit] of classes.entries()){
      for(;;){
        const wrong=orbit.filter(i=>current[i]!==i);if(!wrong.length)break;
        if(wrong.length<3)throw Error('Unreachable Triple Fused Domino piece permutation.');
        let best,score=Infinity;
        for(const b of wrong){
          const a=current.indexOf(b);
          for(const c of wrong){
            if(c===a||c===b)continue;
            const word=tables[kind].get(tripKey([a,b,c]));
            const fixed=1+Number(current[b]===c)+Number(current[c]===a);
            const cost=word.length/fixed;
            if(cost<score){score=cost;best=word;}
          }
        }
        execute(best);
        report((kind+(1-wrong.length/orbit.length))/4,kind<2?'Restoring corner orbits':'Restoring edge orbits');
      }
    }
  }
  const result=compress(plan),replay=result.reduce(turn,state);
  if(!isSolved(replay))throw Error('Triple Fused Domino solution failed legal replay.');
  report(1,'Solution verified');
  return result;
}
