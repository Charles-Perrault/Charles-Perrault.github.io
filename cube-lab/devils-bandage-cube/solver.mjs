import {
  bandagePose,bandages,canTurnPose,centerFrame,composePermutation as compose,
  createState,faceMoves,inverseMove,inversePermutation as invert,isCanonical,isSolved,
  moveInWorld,poseKey,reframe,stickers,turn,validState,
} from './model.mjs';

const id=createState(),coord=p=>p.join(','), key=p=>String.fromCharCode(...p);
const invertWord=w=>w.slice().reverse().map(inverseMove);
const faceOnly=new Map(faceMoves.map(m=>[m.label,m]));
const positions=new Map();
for(const [i,{position}] of stickers.entries()){
  const name=coord(position);if(!positions.has(name))positions.set(name,[]);positions.get(name).push(i);
}
const glued=new Set(bandages.flat().map(coord));
const classes=[3,2].map(n=>[...positions].filter(([name,p])=>p.length===n&&!glued.has(name)).map(([,p])=>p));
const byPiece=new Int8Array(stickers.length).fill(-1);
classes.flat().forEach((p,i)=>p.forEach(s=>byPiece[s]=i));
function simplify(word){
  const out=[];
  for(const m of word){
    const last=out.at(-1);
    if(last?.face!==m.face){out.push(m);continue;}
    out.pop();
    const n=(last.turns+m.turns+4)%4;
    if(n)out.push(faceOnly.get(m.face+(n===3?"'":n===2?'2':'')));
  }
  return out;
}
const homeKey=poseKey(bandagePose(id));
function buildGraph(){
  const root={p:id,word:[]}, nodes=new Map([[homeKey,root]]), loops=new Map();
  for(const {p,word} of nodes.values()){
    const pose=bandagePose(p);
    for(const move of faceMoves){
      if(!canTurnPose(pose,move))continue;
      const next=compose(p,move.map), k=poseKey(bandagePose(next)),path=nodes.get(k);
      if(!path){nodes.set(k,{p:next,word:[...word,move]});continue;}
      const loop=compose(next,invert(path.p));if(isCanonical(loop))continue;
      const kLoop=key(loop), raw=simplify([...word,move,...invertWord(path.word)]);
      if(!loops.has(kLoop)||loops.get(kLoop).word.length>raw.length)loops.set(kLoop,{map:loop,word:raw});
    }
  }
  return {nodes,loops:[...loops.values()]};
}
const parity=(p,pieces)=>{
  const slots=pieces.map(([i])=>byPiece[p[i]]);
  return slots.reduce((s,v,i)=>s+slots.slice(i+1).filter(x=>v>x).length,0)%2;
};
const seedWords=[
  "B' D R F' R' D' B' D R F R' D' B2",
  "B' D R D R' D2 B' D R2 F' D' F D R2 D' B D2 R D' R' D' B' D R2 D' F' D F R2 D' B2",
];
const addr=(a,b,c)=>{
  if(b<a&&b<c)[a,b,c]=[b,c,a];
  else if(c<a&&c<b)[a,b,c]=[c,a,b];
  return (a*54+b)*54+c;
};
function catalog(kind,loops){
  const word=seedWords[kind].split(' ').map(m=>faceOnly.get(m));
  const seed=[word,invertWord(word)];
  const home=createState();
  for(const m of word)if(!turn(home,m))throw Error('A Devil’s Bandage insertion seed is blocked.');
  if(poseKey(bandagePose(invert(home)))!==homeKey)throw Error('An insertion seed disturbed the bandage layout.');
  const map=invert(home), parts=classes[kind], moved=parts.filter(p=>p.some(i=>map[i]!==i));
  const support=new Set(moved.flat());
  if(moved.length!==3||map.some((v,i)=>!support.has(i)?v!==i:map[map[v]]!==i||byPiece[i]===byPiece[v])){
    throw Error('A Devil’s Bandage insertion seed is not a pure 3-cycle.');
  }
  const a=moved[0][0],b=map[a],c=map[b];
  const dist=new Uint16Array(54**3).fill(65535),parent=new Int32Array(dist.length),via=new Int16Array(dist.length);
  const buckets=[];
  for(const [i,k] of [addr(a,b,c),addr(a,c,b)].entries()){
    dist[k]=word.length;parent[k]=-1-i;(buckets[word.length]??=[]).push(k);
  }
  let count=0,maxCost=0;
  for(let d=0;d<buckets.length;d++)for(const k of buckets[d]??[]){
    if(dist[k]!==d)continue;
    count++;maxCost=d;
    const p=Math.floor(k/54**2),q=Math.floor(k/54)%54,r=k%54;
    for(const [i,{map,word}] of loops.entries()){
      const to=addr(map[p],map[q],map[r]), cost=d+2*word.length;
      if(dist[to]<=cost)continue;
      dist[to]=cost;parent[to]=k+1;via[to]=i;(buckets[cost]??=[]).push(to);
    }
  }
  const expect=kind===0?3024:560;
  if(count!==expect)throw Error('The Devil’s Bandage insertion catalogue is incomplete.');
  return {
    count,maxCost,
    cost:(a,b,c)=>dist[addr(a,b,c)],
    word([a,b,c]){
      let k=addr(a,b,c);
      if(!parent[k])throw Error('No legal Devil’s Bandage insertion cycle.');
      const suffix=[];
      while(parent[k]>0){suffix.push(loops[via[k]].word);k=parent[k]-1;}
      return simplify([...suffix.flatMap(invertWord),...seed[-parent[k]-1],...suffix.reverse().flat()]);
    },
  };
}
let setup;
function prepare(report){
  if(setup)return setup;
  const {nodes,loops}=buildGraph();
  if(loops.some(({map})=>classes.some(p=>parity(map,p))))throw Error('Unexpected return-loop permutation parity.');
  report?.({fraction:.22,status:'Cataloguing corner insertions'});
  const c=catalog(0,loops);
  report?.({fraction:.40,status:'Cataloguing edge insertions'});
  const e=catalog(1,loops);
  return setup={nodes,catalogs:[c,e],numLoops:loops.length};
}
export function devilsBandageStatistics(){
  const {nodes,catalogs,numLoops}=prepare(),factorial=n=>Array.from({length:n},(_,i)=>BigInt(i+1)).reduce((a,b)=>a*b,1n);
  const fiberSize=factorial(8)/2n*3n**7n*(factorial(7)/2n)*2n**6n;
  const maxPoseMoves=Math.max(...Array.from(nodes.values(),p=>p.word.length));
  return {
    poses:nodes.size,loops:numLoops,cornerCycles:catalogs[0].count,edgeCycles:catalogs[1].count,
    fiberSize,positions:BigInt(nodes.size)*fiberSize,
    upperBound:maxPoseMoves+2*(8-1)*catalogs[0].maxCost+2*(7-1)*catalogs[1].maxCost,
  };
}
function bestCycle(catalog,a,b,free){
  let best=null, cost=Infinity;
  for(const c of free){
    if(byPiece[c]===byPiece[a]||byPiece[c]===byPiece[b])continue;
    const score=catalog.cost(a,b,c);
    if(score<cost){cost=score;best=[a,b,c];}
  }
  if(!best)throw Error('No free buffer for the Devil’s Bandage insertion.');
  return {words:[best],cost};
}
function insertion(catalog,a,b,free){
  if(byPiece[a]!==byPiece[b])return bestCycle(catalog,a,b,free);
  let best;
  for(const buffer of free){
    if(byPiece[buffer]===byPiece[b])continue;
    const first=bestCycle(catalog,a,buffer,free),second=bestCycle(catalog,buffer,b,free);
    const cost=first.cost+second.cost;
    if(!best||cost<best.cost)best={words:[first.words[0],second.words[0]],cost};
  }
  return best;
}
const publicMove=({face,axis,side,turns,quarter,label})=>({face,axis,side,turns,quarter,label});
function shortSolve(initial){
  const seen=new Set([key(initial)]);
  let front=[{state:initial,word:[]}];
  for(let depth=0;depth<5;depth++){
    const queue=[];
    for(const {state,word} of front)for(const m of faceMoves){
      if(m.face===word.at(-1)?.face)continue;
      const next=state.slice();if(!turn(next,m))continue;
      const k=key(next);if(seen.has(k))continue;
      const path=[...word,m];
      if(isCanonical(next))return path;
      seen.add(k);queue.push({state:next,word:path});
    }
    front=queue;
  }
}
export function solveDevilsBandage(input,report=()=>{}){
  if(!validState(input))throw Error('Invalid Devil’s Bandage Cube sticker state.');
  const frame=centerFrame(input),initial=reframe(input,frame);
  if(isCanonical(initial))return [];
  let result=shortSolve(initial);
  if(!result){
    report({fraction:0,status:'Finding the bandage layout'});
    const {nodes,catalogs}=prepare(report),snapshot=initial.slice();
    const target=nodes.get(poseKey(bandagePose(invert(snapshot))));
    if(!target)throw Error('This Devil’s Bandage layout is not reachable.');
    const plan=[];
    const execute=word=>{
      for(const m of word){
        if(!turn(snapshot,m))throw Error('A Devil’s Bandage insertion is illegal.');
        plan.push(m);
      }
    };
    execute(invertWord(target.word));
    const movable=new Set(classes.flat(2));
    if(snapshot.some((s,i)=>!movable.has(i)&&s!==i)||classes.some(p=>parity(snapshot,p)))throw Error('Unreachable Devil’s Bandage sticker permutation.');
    for(const [kind,pieces] of classes.entries()){
      const catalog=catalogs[kind],status=kind===0?'Restoring corners':'Restoring edges';
      let free=pieces.slice();
      while(free.length>2){
        let fixed=free.find(p=>p.every(i=>snapshot[i]===i));
        if(!fixed){
          const slots=free.flat();
          let chosen;
          for(const piece of free){
            const b=piece[0],a=snapshot.indexOf(b),pass=insertion(catalog,a,b,slots);
            if(!chosen||pass.cost<chosen.cost){chosen=pass;fixed=piece;}
          }
          for(const triple of chosen.words)execute(catalog.word(triple));
          if(fixed.some(i=>snapshot[i]!==i))throw Error('A Devil’s Bandage insertion failed to restore its piece.');
        }
        free=free.filter(p=>p!==fixed);
        report({fraction:.5+.24*kind+.24*(1-free.length/pieces.length),status});
      }
      if(free.some(p=>p.some(i=>snapshot[i]!==i))){
        const [[a],[b]]=free,aAt=snapshot.indexOf(a),bAt=snapshot.indexOf(b);
        if(byPiece[aAt]!==byPiece[a]||byPiece[bAt]!==byPiece[b])throw Error('Unreachable Devil’s Bandage cubelet parity.');
        const [c]=pieces.find(p=>p!==free[0]&&p!==free[1]);
        execute(catalog.word([aAt,b,c]));
        execute(catalog.word([b,a,snapshot.indexOf(b)]));
      }
      if(pieces.some(p=>p.some(i=>snapshot[i]!==i)))throw Error('Unreachable Devil’s Bandage sticker orientation.');
    }
    result=simplify(plan);
  }
  const world=Uint8Array.from(input),answer=result.map(m=>moveInWorld(m,frame));
  for(const m of answer)if(!turn(world,m))throw Error('Solution in the original center frame is illegal.');
  if(!isSolved(world))throw Error('Solution did not restore the original center frame.');
  report({fraction:1,status:'Solution verified'});
  return answer.map(publicMove);
}
