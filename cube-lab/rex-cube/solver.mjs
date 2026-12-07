import { RexCube, rexCornerName, rexCorners, rexMoves, rexOrbitBounds, rexDestinations, rexPetals, rexPieceCount } from './model.mjs';

const identity=Array.from({length:rexPieceCount},(_,i)=>i);
const compose=(a,b)=>a.map(i=>b[i]);
const inverse=a=>{const b=a.slice();a.forEach((j,i)=>{b[j]=i;});return b;};
const reverse=word=>word.slice().reverse().map(m=>m^1);
const canonicalKey=([a,b,c])=>a<b&&a<c?`${a},${b},${c}`:b<c?`${b},${c},${a}`:`${c},${a},${b}`;
function push(word,move){
  if((word.at(-1)>>1)!==(move>>1)||!word.length)word.push(move);
  else if(word.pop()===move)word.push(move^1);
}
const compact=word=>{const out=[];for(const move of word)push(out,move);return out;};
const effect=word=>word.reduce((p,i)=>compose(p,rexDestinations[i]),identity);
function commutator(a,b){
  return { map:compose(compose(compose(a.map,b.map),inverse(a.map)),inverse(b.map)),
    word:compact([...a.word,...b.word,...reverse(a.word),...reverse(b.word)]) };
}
function pickCycle(table,map,word,orbit,allowOther=[]){
  const [start,end]=rexOrbitBounds[orbit];
  if(map.some((j,i)=>j!==i&&(i<start||i>=end)&&
      !allowOther.some(other=>i>=rexOrbitBounds[other][0]&&i<rexOrbitBounds[other][1])))return;
  const ids=[];
  for(let i=start;i<end;i++)if(map[i]!==i)ids.push(i);
  if(ids.length!==3)return;
  const a=ids[0],b=map[a],c=map[b];
  if(map[c]!==a)return;
  const triple=[a,b,c], key=canonicalKey(triple), before=table.get(key);
  if(!before||before.word.length>word.length)table.set(key,{triple,word});
}
function orbitWords(seeds,orbit){
  if(!seeds.size)throw Error('No Rex three-cycle generator for a piece orbit.');
  // Multi-source integer-cost shortest path on just the oriented triples.
  // Conjugating the selected cycle by g sends its three slots through g,
  // leaving the protected *other* piece orbits protected.
  const queue=[], records=new Map();
  const add=(triple,word)=>{
    const key=canonicalKey(triple), before=records.get(key);
    // Compare only nonnegative costs. Simplification comes after planning.
    if(before&&before.word.length<=word.length)return;
    const record={triple,word};records.set(key,record);
    (queue[word.length]??=[]).push(record);
  };
  for(const {triple,word} of seeds.values())add(triple,word);
  for(let depth=0;depth<queue.length;depth++)for(const {triple,word} of queue[depth]??[]){
    if(records.get(canonicalKey(triple)).word!==word)continue;
    for(const [move,g] of rexDestinations.entries()){
      add(triple.map(i=>g[i]),[move^1,...word,move]);
    }
  }
  const n=rexOrbitBounds[orbit][1]-rexOrbitBounds[orbit][0];
  if(records.size!==n*(n-1)*(n-2)/3)throw Error('Incomplete Rex three-cycle lookup.');
  return new Map([...records.entries()].map(([key,{word}])=>[key,compact(word)]));
}

let tables;
function buildTables(){
  if(tables)return tables;
  const seeds=rexOrbitBounds.map(()=>new Map());
  const actions=rexDestinations.map((map,i)=>({map,word:[i]}));
  for(const {map,word} of actions)pickCycle(seeds[0],map,word,0,[1,2,3]);
  const pairs=[];
  for(const a of actions)for(const b of actions){
    if((a.word[0]>>1)===(b.word[0]>>1))continue;
    const action=commutator(a,b);
    if(action.map.some((j,i)=>i!==j))pairs.push(action);
  }
  // Nested commutators yield ten-turn isolated petal triples, allowing
  // only the six face centers to change. Those centers are solved last.
  for(const a of pairs)for(const b of actions){
    const {map,word}=commutator(a,b);
    pickCycle(seeds[2],map,word,2,[1]);
    pickCycle(seeds[3],map,word,3,[1]);
  }
  const byName=new Map(rexCorners.map((_,id)=>[[...rexCornerName(id)].sort().join(''),id]));
  // One center-only 3-cycle from the Rex solution phase in Jaap Scherphuis's
  // notes. Its actual permutation and all conjugations are checked here.
  const centers="URF' UFL' URF' UFL' DLF' UFL' DLF' DFR' DLF' DFR' URF' DFR'".split(' ').map(token=>
    2*byName.get([...token.slice(0,3)].sort().join(''))+Number(token.endsWith("'")));
  for(const word of [centers,reverse(centers)])pickCycle(seeds[1],effect(word),word,1);
  return tables=seeds.map((table,orbit)=>orbitWords(table,orbit));
}
function choosePetalTarget(model,orbit){
  const [start,end]=rexOrbitBounds[orbit], target=identity.slice(), pairs=Array.from({length:6},()=>[]);
  for(let i=start;i<end;i++)pairs[rexPetals[i-18].face].push(i);
  let odd=false;
  const score=(a,b,p)=>Number(p[a]===a)+Number(p[b]===b)-Number(p[a]===b)-Number(p[b]===a);
  const ordered=pairs.map(([a,b])=>({a,b,score:score(a,b,model.permutation)})).sort((a,b)=>Math.abs(a.score)-Math.abs(b.score));
  for(const {a,b,score} of ordered)if(score<0){[target[a],target[b]]=[b,a];odd=!odd;}
  // The two petals of each face color are indistinguishable. Choose an
  // even assignment and preserve already-correct face colors where possible.
  if(odd){const {a,b}=ordered[0];[target[a],target[b]]=[target[b],target[a]];}
  return target;
}
function sortOrbit(model,orbit,target,plans,emit){
  const [start,end]=rexOrbitBounds[orbit], wanted=inverse(target);
  while(true){
    const p=model.permutation.map(id=>wanted[id]), wrong=[];
    for(let i=start;i<end;i++)if(p[i]!==i)wrong.push(i);
    if(!wrong.length)return;
    if(wrong.length<3)throw Error('Rex position has odd parity in a piece orbit.');
    let best=null, score=Infinity;
    for(const i of wrong){
      const a=p.indexOf(i);
      for(const b of wrong){
        if(b===a||b===i)continue;
        const move=plans.get(canonicalKey([a,i,b]));
        const fixes=1+Number(p[i]===b)+Number(p[b]===a);
        const cost=move.length-4*fixes;
        if(cost<score){best=move;score=cost;}
      }
    }
    emit(best);
  }
}
export function solveRex(snapshot,report=()=>{}){
  if(!snapshot?.permutation)throw TypeError('Missing Rex Cube state.');
  const model=new RexCube(snapshot.permutation);
  if(model.solved)return [];
  report(undefined,'Planning Rex Cube solution');
  const macros=buildTables(), solution=[];
  const run=word=>{
    for(const id of word){
      if(!model.turn(rexMoves[id]))throw Error('Rex solver found an invalid turn.');
      push(solution,id);
    }
  };
  const phases=[[0,'Placing Rex edges'],[2,'Placing the first petal orbit'],[3,'Placing the second petal orbit'],[1,'Placing Rex face centers']];
  phases.forEach(([orbit,label],i)=>{
    report(i/phases.length,label);
    sortOrbit(model,orbit,orbit>=2?choosePetalTarget(model,orbit):identity,macros[orbit],run);
  });
  const moves=solution.map(id=>rexMoves[id]);
  const replay=new RexCube(snapshot.permutation);
  if(!moves.every(m=>replay.turn(m))||!replay.solved)throw Error('Rex Cube solution failed replay.');
  report(1,'Rex Cube solution verified');
  return moves;
}
