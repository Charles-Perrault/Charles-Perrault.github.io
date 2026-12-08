import {action,stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {makePuzzle} from './model.mjs';

export function createSolver(){
  const p=makePuzzle(),{home,moves,axialId,N,shapeKey,valid,solved,turn,legal,loopPermutation,homePointers,statePointers}=p;
  const inverse=path=>path.toReversed().map(i=>moves[i].inverse);
  const key=s=>String.fromCharCode(...s);
  let table,words,paths,near,info;
  function reduce(path){
    const blocks=[];
    for(const m of path){
      const a=moves[m],b=blocks.at(-1);
      if(a.kind==='axial'){
        if(!b?.axial)blocks.push({axial:true,amounts:[0,0,0]});
        const tops=blocks.at(-1).amounts;
        tops[a.layer]=(tops[a.layer]+a.orientation)%N;
        if(tops.every(x=>x===0))blocks.pop();
      }else if(b?.side===m)blocks.pop();
      else blocks.push({side:m});
    }
    return blocks.flatMap(b=>b.axial?b.amounts.flatMap((s,i)=>s?[axialId.get(i+':'+s)]:[]):[b.side]);
  }
  function neighborhood(state,fn){
    const root={state,path:[]},q=[root],seen=new Set();
    for(const item of q){
      const k=key(item.state);
      if(seen.has(k))continue;
      seen.add(k);
      const answer=fn(k,item.path);
      if(answer)return answer;
      if(item.path.length>=2)continue;
      for(const move of legal(item.state))q.push({state:turn(item.state,move),path:[...item.path,move]});
    }
    return null;
  }
  function quick(state){
    if(!near){
      near=new Map();
      neighborhood(home(),(k,path)=>{near.set(k,inverse(path));return null;});
    }
    return neighborhood(state,(k,path)=>near.has(k)?[...path,...near.get(k)]:null);
  }
  function prepare(report=()=>{}){
    if(table)return info;
    report(.12,'Cataloging legal layer phases');
    const nodes=[{state:home(),path:[]}];
    paths=new Map([[shapeKey(nodes[0].state),[]]]);
    for(const {state,path} of nodes)for(const m of legal(state)){
      const s=turn(state,m), k=shapeKey(s);
      if(!paths.has(k)){const full=[...path,m];paths.set(k,full);nodes.push({state:s,path:full});}
    }
    const unique=new Map();
    for(const {state,path} of nodes)for(const m of legal(state)){
      const target=shapeKey(turn(state,m));
      const word=reduce([...path,m,...inverse(paths.get(target))]);
      if(!word.length)continue;
      const map=loopPermutation(word);
      if(new Set(map).size!==map.length)throw Error('A Penta Mixup Gimmick shape loop is not bijective.');
      if(map.every((x,i)=>x===i))continue;
      const k=map.join(',');
      if(!unique.has(k)||unique.get(k).word.length>word.length)unique.set(k,{map,word});
    }
    report(.35,'Preparing exact permutation actions');
    words=[];
    const generators=[];
    for(const {map,word} of [...unique.values()].sort((a,b)=>a.word.length-b.word.length)){
      generators.push(...action(map,words.length));
      words.push(word);
    }
    if(!generators.length)throw Error('Missing Penta Mixup Gimmick generators.');
    // Beginning on the far ring gives much shorter orbit transversals
    // for these particular cuts; this does not change the group.
    table=stabilizer(generators,homePointers.toReversed());
    return info={shapes:paths.size,generators:words.length,positions:generators[0].map.length,
      groupOrder:table.levels.reduce((n,t)=>n*BigInt(t.paths.size),1n)};
  }
  function solve(state,report=()=>{}){
    if(!valid(state))throw Error('Invalid Penta Mixup Gimmick snapshot.');
    if(solved(state))return [];
    const short=quick(state);
    let plan=short;
    if(!short){
      prepare(report);
      const from=paths.get(shapeKey(state));
      if(!from)throw Error('Unreachable Penta Mixup Gimmick layer phase.');
      const align=inverse(from);
      const aligned=align.reduce((s,m)=>s&&turn(s,m),state);
      if(!aligned)throw Error('Penta Mixup Gimmick layer-phase restore was blocked.');
      const positions=statePointers(aligned);
      if(positions.includes(undefined)||new Set(positions).size!==positions.length)throw Error('Unreachable colored piece occupancy.');
      const perm=table.levels[0].paths.get(table.base[0]).map.map((_,i)=>i);
      positions.forEach((at,i)=>{perm[homePointers[i]]=at;});
      report(.7,'Solving the fully labeled pieces');
      const word=solvePermutation(perm,table,{partial:true,maxMoves:Infinity});
      plan=reduce([...align,...word.flatMap(id=>id%2?inverse(words[id>>1]):words[id>>1])]);
    }
    const replay=plan.reduce((s,m)=>s&&turn(s,m),state);
    if(!replay||!solved(replay))throw Error('Penta Mixup Gimmick legal replay failed.');
    report(1,'Solution verified');
    return plan;
  }
  return {p,prepare,solve};
}
