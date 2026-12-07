import { applyWord,home,exact,mobile,moves,pieces,pieceIndex,push,solved,undo,validate } from './model.mjs';

const commutator=(a,b)=>[...a,...b,...undo(a),...undo(b)];
export function simplify(word){
  const result=[];
  for(const id of word){
    let power=id%2?-1:1;
    while(result.length&&result.at(-1)>>1===id>>1)power+=result.pop()%2?-1:1;
    power=(power%4+6)%4-2;
    for(let i=0;i<Math.abs(power);i++)result.push(id&~1|Number(power<0));
  }
  return result;
}

function analyze(word){
  const p=applyWord(home,undo(word));
  const edges=[],corners=[];
  for(const piece of pieces)if(piece.some(id=>p[id]!==id)){
    (piece.length===2?edges:corners).push(piece);
  }
  return {p,word,edges,corners};
}

let seedCache;
function cycleSeeds(){
  if(seedCache)return seedCache;
  const comms=new Map(),groups={2:new Map(),3:new Map()};
  function add(item){
    for(const [kind,support] of [[2,item.edges],[3,item.corners]]){
      // Corners are placed first, so their cycles may mix edges. Edge cycles
      // leave every corner exactly fixed, including its twist.
      if(support.length!==3||kind===2&&item.corners.length)continue;
      const first=support[0][0],second=item.p[first],third=item.p[second];
      if(new Set([first,second,third].map(id=>pieceIndex[id])).size!==3||
         support.flat().some(id=>item.p[item.p[item.p[id]]]!==id))continue;
      const key=support.flat().map(id=>item.p[id]).join(',');
      if((groups[kind].get(key)?.word.length??Infinity)>item.word.length)groups[kind].set(key,item);
    }
  }
  for(let a=0;a<moves.length;a++)for(let b=0;b<moves.length;b++){
    const word=simplify(commutator([a],[b]));
    if(!word.length)continue;
    const item=analyze(word);add(item);
    if(item.edges.length||item.corners.length)comms.set(item.p.join(','),item);
  }
  for(const a of comms.values())for(let b=0;b<moves.length;b++){
    const word=simplify(commutator(a.word,[b]));
    if(word.length)add(analyze(word));
  }
  for(const a of comms.values())for(const b of comms.values()){
    const word=simplify(commutator(a.word,b.word));
    if(word.length)add(analyze(word));
  }
  return seedCache=groups;
}

const catalogs=new Map();
export function cycleCatalog(kind){
  if(catalogs.has(kind))return catalogs.get(kind);
  const slots=mobile.filter(piece=>piece.length===kind).flat(), width=slots.length;
  const local=new Int8Array(home.length).fill(-1);
  slots.forEach((id,i)=>{local[id]=i;});
  const transitions=push.map(p=>slots.map(id=>local[p[id]]));
  const pack=(a,b,c)=>(a*width+b)*width+c;
  const distance=new Uint8Array(width**3).fill(255);
  const via=new Uint8Array(distance.length), links=new Int32Array(distance.length), buckets=[];
  const seeds=[...cycleSeeds()[kind].values()].sort((a,b)=>a.word.length-b.word.length);
  if(!seeds.length)throw new Error('Could not derive Crazy 2×2 3-cycle seeds.');
  for(const [i,seed] of seeds.entries())for(const id of (kind===2?seed.edges:seed.corners).flat()){
    const key=pack(local[id],local[seed.p[id]],local[seed.p[seed.p[id]]]),cost=seed.word.length;
    if(cost>=distance[key])continue;
    distance[key]=cost;links[key]=-i-1;(buckets[cost]??=[]).push(key);
  }
  for(let cost=0;cost<buckets.length;cost++)for(const key of buckets[cost]??[]){
    if(distance[key]!==cost)continue;
    const a=Math.floor(key/width**2),b=Math.floor(key/width)%width,c=key%width;
    for(const [turn,p] of transitions.entries()){
      const next=pack(p[a],p[b],p[c]);
      if(distance[next]<=cost+2)continue;
      distance[next]=cost+2;links[next]=key+1;via[next]=turn;
      (buckets[cost+2]??=[]).push(next);
    }
  }
  const addr=(a,b,c)=>pack(local[a],local[b],local[c]);
  const result={
    cost:(a,b,c)=>distance[addr(a,b,c)],
    get(a,b,c){
      let key=addr(a,b,c);const suffix=[];
      if(!links[key])throw new Error('No legal Crazy 2×2 insertion cycle.');
      while(links[key]>0){suffix.push(via[key]);key=links[key]-1;}
      return simplify([...suffix.map(i=>i^1),...seeds[-links[key]-1].word,...suffix.reverse()]);
    },
    // Exposed for the exact orbit-coverage regression test.
    coverage:distance.reduce((count,cost)=>count+Number(cost<255),0),
  };
  catalogs.set(kind,result);return result;
}

function bestCycle(catalog,source,target,free){
  let cost=255,c;
  for(const id of free){
    if(pieceIndex[id]===pieceIndex[source]||pieceIndex[id]===pieceIndex[target])continue;
    const d=catalog.cost(source,target,id);
    if(d<cost){cost=d;c=id;}
  }
  if(c===undefined)throw new Error('No free Crazy 2×2 insertion cycle.');
  return catalog.get(source,target,c);
}

function insert(catalog,source,target,free){
  if(pieceIndex[source]!==pieceIndex[target])return bestCycle(catalog,source,target,free);
  let best;
  for(const buffer of free){
    if(pieceIndex[buffer]===pieceIndex[target])continue;
    const next=simplify([...bestCycle(catalog,source,buffer,free),...bestCycle(catalog,buffer,target,free)]);
    if(!best||next.length<best.length)best=next;
  }
  return best;
}

export function solveCrazy(state,report=()=>{}){
  validate(state);
  if(solved(state))return [];
  let labels=Uint8Array.from(state);const word=[];
  const execute=turns=>{labels=applyWord(labels,turns);word.push(...turns);};
  let fixed=0;
  const cornerLabels=mobile.filter(p=>p.length===3).map(p=>pieceIndex[state[p[0]]]);
  const odd=cornerLabels.reduce((value,x,i)=>value^
    (cornerLabels.slice(i+1).filter(y=>x>y).length%2),0);
  // Quarter turn toggles the common corner/edge permutation parity.
  if(odd)execute([0]);
  for(const kind of [3,2]){
    const name=kind===3?'Restoring Crazy 2×2 corners':'Restoring Crazy 2×2 edges';
    report(fixed/16,name);
    const catalog=cycleCatalog(kind), group=mobile.filter(p=>p.length===kind);
    let free=group.slice();
    while(free.length>2){
      const finished=free.find(p=>p.every(id=>labels[id]===id));
      if(finished)free=free.filter(p=>p!==finished);
      else{
        let best,targetPiece;
        for(const p of free){
          const target=p[0], source=labels.indexOf(target);
          const candidate=insert(catalog,source,target,free.flat());
          if(!best||candidate.length<best.length){best=candidate;targetPiece=p;}
        }
        execute(best);
        if(targetPiece.some(id=>labels[id]!==id))throw new Error('Crazy 2×2 insertion failed cubie orientation verification.');
        free=free.filter(p=>p!==targetPiece);
      }
      report(++fixed/16,name);
    }
    if(free.some(p=>p.some(id=>labels[id]!==id))){
      const [[a],[b]]=free, aAt=labels.indexOf(a),bAt=labels.indexOf(b);
      if(pieceIndex[aAt]!==pieceIndex[a]||pieceIndex[bAt]!==pieceIndex[b])
        throw new Error('Unreachable Crazy 2×2 permutation parity.');
      const [c]=group.find(p=>p!==free[0]&&p!==free[1]);
      execute(catalog.get(aAt,b,c));
      execute(catalog.get(b,a,labels.indexOf(b)));
      if(group.some(p=>p.some(id=>labels[id]!==id)))throw new Error('Unreachable Crazy 2×2 orientation parity.');
    }
    fixed+=2;
  }
  report(1,'Verifying complete Crazy 2×2 replay');
  const solution=simplify(word);
  if(!exact(applyWord(state,solution)))throw new Error('Crazy 2×2 solution did not replay to solved.');
  return solution;
}
