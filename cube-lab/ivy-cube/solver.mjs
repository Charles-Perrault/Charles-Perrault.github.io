import { IvyCube, ivyDestinations, ivyMoves } from './model.mjs';

// Compact, independent coordinates for the 360 even leaf permutations and
// 81 corner twists. Only these 29,160 states are enumerated, once per worker.
const leafKey=leaves=>leaves.reduce((k,c)=>k*6+c,0);
const twistKey=twists=>twists.reduce((k,c,i)=>k+c*3**i,0);
const ranks=new Int16Array(6**6).fill(-1), permutations=[];
function enumerate(prefix,remaining,odd=false){
  if(!remaining.length){
    if(!odd){ranks[leafKey(prefix)]=permutations.length;permutations.push(prefix);}
    return;
  }
  remaining.forEach((value,i)=>enumerate([...prefix,value],remaining.filter(n=>n!==value),Boolean(odd^(i%2))));
}
enumerate([],[0,1,2,3,4,5]);
export const ivyStateCount=360*81;
const stateKey=(leaves,twists)=>ranks[leafKey(leaves)]*81+twistKey(twists);
let tables;

function build(report){
  if(tables)return tables;
  const leafTransitions=permutations.map(leaves=>ivyDestinations.map(dest=>{
    const next=leaves.slice();dest.forEach((j,i)=>{next[j]=leaves[i];});
    return ranks[leafKey(next)];
  }));
  const twistTransitions=Array.from({length:81},(_,code)=>ivyMoves.map(({corner,direction})=>{
    const place=3**corner, old=Math.floor(code/place)%3;
    return code+((old+direction+3)%3-old)*place;
  }));
  const next=(code,move)=>81*leafTransitions[Math.floor(code/81)][move]+twistTransitions[code%81][move];
  const towardSolved=new Int8Array(ivyStateCount).fill(-1), distance=new Uint8Array(ivyStateCount);
  const queue=new Uint16Array(ivyStateCount);
  towardSolved[0]=8;
  let length=1;
  for(let i=0;i<length;i++){
    const from=queue[i];
    for(let move=0;move<8;move++){
      const to=next(from,move);
      if(towardSolved[to]>=0)continue;
      towardSolved[to]=move^1;
      distance[to]=distance[from]+1;
      queue[length++]=to;
    }
    if((i&4095)===4095)report((i+1)/ivyStateCount,'Indexing Ivy Cube positions');
  }
  if(length!==ivyStateCount)throw Error('Incomplete Ivy Cube state table.');
  return tables={towardSolved,distance,next};
}

export function ivyDistance(snapshot){
  if(!snapshot?.leaves||!snapshot?.twists)throw TypeError('Missing Ivy Cube state.');
  const model=new IvyCube(snapshot);
  return build(()=>{}).distance[stateKey(model.leaves,model.twists)];
}

export function solveIvy(snapshot,report=()=>{}){
  if(!snapshot?.leaves||!snapshot?.twists)throw TypeError('Missing Ivy Cube state.');
  const model=new IvyCube(snapshot);
  if(model.solved)return [];
  report(undefined,'Planning Ivy Cube solution');
  const {towardSolved,next}=build(report), moves=[];
  let code=stateKey(model.leaves,model.twists);
  while(code){
    const id=towardSolved[code], move=ivyMoves[id];
    if(!move||!model.turn(move))throw Error('Ivy Cube solution encountered an illegal move.');
    moves.push(move);code=next(code,id);
  }
  if(!model.solved)throw Error('Ivy Cube solution failed replay.');
  report(1,'Ivy Cube solution verified');
  return moves;
}
