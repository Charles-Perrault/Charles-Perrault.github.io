import { createState, inverseId, isSolved, moves, turn } from './model.mjs';

const inverse=word=>[...word].reverse().map(inverseId);
const deep=moves.flatMap(({tip,direction},i)=>!tip&&direction!==2?[i]:[]);
const code=(a,b,c)=>a*576+b*24+c;
function decode(key){
  const c=key%24, b=((key-c)/24)%24;
  return [(key-24*b-c)/576,b,c];
}
let lookup;
function edgeSetups(){
  // Adjacent caps share exactly one movable edge. Their commutator cycles
  // three edges and returns every axial ring/tip to its initial orientation.
  const a=0,b=12, word=[a,b,inverseId(a),inverseId(b)];
  const action=Uint8Array.from({length:72},(_,i)=>word.reduce((p,m)=>moves[m].map[p],i));
  if(action.filter((x,i)=>x!==i).length!==6||action.some((x,i)=>i>=24&&x!==i))
    throw new Error('Corner-turning octahedron edge calibration failed.');
  const p=action.findIndex((x,i)=>i!==x), q=action[p], r=action[q], seed=code(p,q,r);
  const via=new Uint8Array(24**3).fill(255), depth=new Uint8Array(24**3).fill(255);
  const queue=new Uint16Array(24**3);
  queue[0]=seed;depth[seed]=0;
  let tail=1;
  for(let head=0;head<tail;head++){
    const key=queue[head], [u,v,w]=decode(key);
    for(const m of deep){
      const map=moves[m].map, dest=code(map[u],map[v],map[w]);
      if(depth[dest]!==255)continue;
      depth[dest]=depth[key]+1;via[dest]=m;queue[tail++]=dest;
    }
  }
  if(tail!==24*22*20)throw new Error('Incomplete oriented edge triple orbit.');
  function cycle(a,b,c){
    let key=code(a,b,c), invert=false;
    for(const [x,y,z,inv] of [[b,c,a,false],[c,a,b,false],[a,c,b,true],[c,b,a,true],[b,a,c,true]]){
      const candidate=code(x,y,z);
      if(depth[candidate]<depth[key]){key=candidate;invert=inv;}
    }
    if(depth[key]===255)throw new Error('Invalid edge three-cycle.');
    const undo=[];
    while(key!==seed){
      const m=inverseId(via[key]), map=moves[m].map, [p,q,r]=decode(key);
      undo.push(m);
      key=code(map[p],map[q],map[r]);
    }
    return [...undo,...(invert?inverse(word):word),...inverse(undo)];
  }
  return {cycle,count:tail};
}
export function orientedOrbitSize(){ return (lookup??=edgeSetups()).count; }

const home=createState(), edgeIds=new Map();
for(let i=0;i<24;i+=2){
  edgeIds.set(8*home[i]+home[i+1],i);
  edgeIds.set(8*home[i+1]+home[i],i+1);
}
function edges(state){
  const placement=[], orientation=[], seen=new Set();
  for(let slot=0;slot<24;slot+=2){
    const id=edgeIds.get(8*state[slot]+state[slot+1]), piece=id>>1;
    if(id===undefined||seen.has(piece))throw new Error('Invalid corner-turning octahedron edge colors.');
    seen.add(piece);placement.push(piece);orientation.push(id&1);
  }
  return {placement,orientation};
}

export function solveCornerOctahedron(input,report){
  if(!(Array.isArray(input)||ArrayBuffer.isView(input))||input.length!==72||
    !Array.from(input).every(v=>Number.isInteger(v)&&v>=0&&v<8))
    throw new Error('Invalid corner-turning octahedron stickers.');
  const state=Uint8Array.from(input), result=[];
  function apply(sequence){
    for(const id of sequence){
      const {axis,tip,direction}=moves[id];
      turn(state,{axis,tip,direction});
      const previous=result.at(-1);
      if(previous!==undefined && Math.floor(previous/3)===Math.floor(id/3)){
        result.pop();
        const amount=(moves[previous].direction+direction+4)%4;
        if(amount)result.push(id-id%3+[0,0,2,1][amount]);
      }else result.push(id);
    }
  }
  function align(tip){
    for(let axis=0;axis<6;axis++){
      const start=(tip?48:24)+4*axis;
      if(home.subarray(start,start+4).every((x,i)=>x===state[start+i]))continue;
      const root=6*axis+3*Number(tip);
      const id=[root,root+1,root+2].find(m=>home.subarray(start,start+4).every((x,i)=>x===state[moves[inverseId(m)].map[start+i]]));
      if(id===undefined)throw new Error('Invalid corner-turning octahedron vertex orientation.');
      apply([id]);
    }
  }
  report?.(0,'Aligning corner-turning octahedron vertices');
  align(false);
  const {placement:p,orientation}=edges(state);
  let parity=0;
  for(let i=0;i<12;i++)for(let j=i+1;j<12;j++)parity^=Number(p[i]>p[j]);
  if(parity||orientation.reduce((s,n)=>s+n,0)%2)throw new Error('Unreachable edge parity or orientation.');
  report?.(.25,'Placing corner-turning octahedron edges');
  const {cycle}=lookup??=edgeSetups();
  for(let a=p.findIndex((x,i)=>x!==i);a!==-1;a=p.findIndex((x,i)=>x!==i)){
    const b=p.indexOf(a), c=p[a]===b?p.findIndex((x,i)=>x!==i&&i!==a&&i!==b):p[a];
    // Anchor the incoming edge to the correct orientation while placing it.
    const bSide=Number(state[2*b]!==home[2*a]);
    const cSide=Number(p[a]===c&&state[2*a]!==home[2*c]);
    apply(cycle(2*b+bSide,2*a,2*c+cSide));
    const t=p[c];p[c]=p[a];p[a]=p[b];p[b]=t;
  }
  report?.(.7,'Orienting corner-turning octahedron edges');
  const flipped=edges(state).orientation.flatMap((v,i)=>v?[i]:[]);
  for(let i=0;i<flipped.length;i+=2){
    const a=flipped[i], c=flipped[i+1], b=[0,1,2].find(k=>k!==a&&k!==c);
    // T and inverse T' differ by the choice of reference sticker at a.
    // Their product fixes all edge positions and flips exactly a and c.
    apply(cycle(2*a,2*b,2*c));
    apply(inverse(cycle(2*a+1,2*b,2*c)));
  }
  align(true);
  if(!isSolved(state))throw new Error('Corner-turning octahedron replay verification failed.');
  report?.(1,'Corner-turning octahedron solution ready');
  return result.map(id=>{const {axis,tip,direction}=moves[id];return {axis,tip,direction};});
}
