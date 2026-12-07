import { createState, faces, inverseId, isSolved, moves, stickers } from './model.mjs';

// All solver actions are physical cap and tip turns. Only the bounded ordered
// triple orbit is searched (for short conjugating setups), not puzzle states.
const projection = skip => moves.map(({map}) => map.subarray(skip,skip+60).map(x=>x-skip));
const tips = projection(0), centers = projection(60);
const deep = moves.flatMap(({tip,direction},i)=>!tip&&Math.abs(direction)===1?[i]:[]);
const shallow = moves.flatMap(({tip,direction},i)=>tip&&Math.abs(direction)===1?[i]:[]);
const reverse = word => [...word].reverse().map(inverseId);
const conjugate = (word, setup) => [...reverse(setup),...word,...setup];
const transform = (maps,word) => Uint8Array.from({length:60},(_,i)=>
  word.reduce((p,m)=>maps[m][p],i));
const triple = (a,b,c) => a*3600+b*60+c;
function decode(key) {
  const c=key%60, b=((key-c)/60)%60;
  return [(key-60*b-c)/3600,b,c];
}
function makeSeed(maps, kind) {
  const candidates = kind==='centers' ? deep : shallow;
  const setups=deep.map(m=>[m]);
  if(kind==='tips')for(const a of deep)for(const b of deep)if((a>>2)!==(b>>2))setups.push([a,b]);
  for(const setup of setups)for(const a of candidates)for(const b of candidates){
    const w=conjugate([b],setup), conjugated=transform(maps,w);
    let overlap=0;
    for(let i=0;i<60;i++)if(maps[a][i]!==i&&conjugated[i]!==i)overlap++;
    if(overlap!==(kind==='centers'?3:1))continue;
    const word=[a,...w,inverseId(a),...reverse(w)], map=transform(maps,word);
    const support=Array.from(map).filter((p,i)=>p!==i);
    if(support.length!==(kind==='centers'?9:3))continue;
    const p=map.findIndex((x,i)=>x!==i), q=map[p], r=map[q];
    if(p!==r && q!==r && map[r]===p &&
      (kind==='tips'||new Set([p,q,r].map(i=>Math.floor(i/3))).size===3))return {word,key:triple(p,q,r)};
  }
  throw new Error('Dogic local three-cycle calibration failed.');
}

function makeOrbit(maps, kind) {
  const {word,key}=makeSeed(maps,kind);
  const generators=kind==='centers'?deep:[...deep,...shallow];
  const max=60**3, queue=new Uint32Array(max), via=new Uint8Array(max).fill(255);
  const depth=new Uint8Array(max).fill(255);
  queue[0]=key;depth[key]=0;
  let tail=1;
  for(let head=0;head<tail;head++){
    const p=queue[head], [a,b,c]=decode(p);
    for(const move of generators){
      const map=maps[move], target=triple(map[a],map[b],map[c]);
      if(depth[target]!==255)continue;
      via[target]=move;
      depth[target]=depth[p]+1;
      queue[tail++]=target;
    }
  }
  const expected=kind==='centers'?60*57*54:60*59*58;
  if(tail!==expected)throw new Error('Dogic ordered three-piece orbit is incomplete.');
  function cycle(a,b,c){
    let best=triple(a,b,c), reversed=false;
    for(const [p,q,r,inv] of [[b,c,a,false],[c,a,b,false],[a,c,b,true],[c,b,a,true],[b,a,c,true]]){
      const k=triple(p,q,r);
      if(depth[k]<depth[best]){best=k;reversed=inv;}
    }
    if(depth[best]===255)throw new Error('Dogic three-cycle supports overlap.');
    const setup=[];
    for(let node=best;node!==key;){
      const m=via[node], map=maps[inverseId(m)];
      const [p,q,r]=decode(node);
      setup.push(m);
      node=triple(map[p],map[q],map[r]);
    }
    return conjugate(reversed?reverse(word):word, setup.reverse());
  }
  return { cycle, size:tail };
}
let centerOrbit, tipOrbit;
export function orbitSizes(){
  centerOrbit??=makeOrbit(centers,'centers');
  tipOrbit??=makeOrbit(tips,'tips');
  return [centerOrbit.size,tipOrbit.size];
}

const centerIds = new Map(faces.map((face,i)=>[[...face].sort((a,b)=>a-b).join(),i]));
function centerState(stickers){
  const placement=[], twist=[], seen=new Set();
  for(let face=0;face<20;face++){
    const colors=Array.from(stickers.slice(60+3*face,63+3*face));
    const piece=centerIds.get([...colors].sort((a,b)=>a-b).join());
    if(piece===undefined||seen.has(piece))throw new Error('Invalid Dogic center identities.');
    seen.add(piece);
    const offset=faces[piece].indexOf(colors[0]);
    if(!colors.every((c,i)=>c===faces[piece][(i+offset)%3]))throw new Error('A Dogic center is reflected.');
    placement.push(piece);twist.push(offset);
  }
  return {placement,twist};
}
const odd = p => p.reduce((parity,v,i)=>p.slice(0,i).reduce((s,u)=>s^(u>v),parity),0);

function sortEven(p,cycle){
  for(;;){
    const a=p.findIndex((x,i)=>x!==i);
    if(a<0)return;
    const b=p.indexOf(a), c=p[a]===b ? p.findIndex((x,i)=>x!==i && i!==a&&i!==b) : p[a];
    if(c<0)throw new Error('Odd Dogic three-cycle permutation.');
    cycle(b,a,c);
    const t=p[c];p[c]=p[a];p[a]=p[b];p[b]=t;
  }
}

function assignTips(data){
  const p=new Array(60).fill(-1);
  for(let color=0;color<12;color++){
    const src=[],dst=[];
    for(let i=0;i<60;i++){
      if(data[i]===color&&stickers[i].vertex===color)p[i]=i;
      else {
        if(data[i]===color)src.push(i);
        if(stickers[i].vertex===color)dst.push(i);
      }
    }
    if(src.length!==dst.length)throw new Error('Incorrect Dogic tip color counts.');
    src.forEach((i,k)=>{p[i]=dst[k];});
  }
  // The model uses colors, not imaginary unique IDs for the five identical
  // tip pieces. Choose an even labeling; prefer swapping two unsettled labels.
  if(odd(p)){
    let best=Infinity, pair;
    for(let a=0;a<60;a++)for(let b=a+1;b<60;b++)if(data[a]===data[b]){
      const cost=Number(p[a]===a)+Number(p[b]===b);
      if(cost<best){best=cost;pair=[a,b];}
    }
    const [a,b]=pair;[p[a],p[b]]=[p[b],p[a]];
  }
  return p;
}

export function solveDogic(input,progress){
  if(!(Array.isArray(input)||ArrayBuffer.isView(input))||input.length!==120||
    !Array.from(input).every(v=>Number.isInteger(v)&&v>=0&&v<12))
    throw new Error('Invalid Dogic sticker colors.');
  let data=Uint8Array.from(input), copy=data.slice();
  // Verify even permutation and zero orientation sum of the actual center pieces.
  const {placement,twist}=centerState(data);
  if(odd(placement)||twist.reduce((a,b)=>a+b,0)%3)throw new Error('Unreachable Dogic center state.');
  assignTips(data);
  if(isSolved(data))return [];
  const word=[];
  function apply(seq){
    for(const m of seq){
      moves[m].map.forEach((dst,src)=>{copy[dst]=data[src];});
      [data,copy]=[copy,data];
      // Merge adjacent powers of the same layer, including cancellations.
      const prev=word.at(-1);
      if(prev!==undefined&&(prev>>2)===(m>>2)){
        word.pop();
        const power=(moves[prev].direction+moves[m].direction+5)%5;
        if(power)word.push((m&~3)+[0,0,2,3,1][power]);
      }else word.push(m);
    }
  }
  progress?.(0,'Preparing Dogic center setups');
  centerOrbit??=makeOrbit(centers,'centers');
  progress?.(.25,'Placing Dogic centers');
  const cc=centerOrbit.cycle;
  sortEven(placement,(b,a,c)=>{
    // Fit a's incoming sticker to its home orientation. When the active
    // cycle also fixes c, orient c correctly in the same three-cycle.
    const bCorner=Array.from(data.subarray(60+3*b,63+3*b)).indexOf(faces[a][0]);
    const cCorner=placement[a]===c ? faces[c].indexOf(data[60+3*a]) : 0;
    apply(cc(3*b+bCorner,3*a,3*c+cCorner));
  });
  // cc(a0,b0,c0) followed by inverse cc(at,b0,c0) twists a by
  // +t and c by −t and leaves every position in place.
  for(let a=0;a<19;a++){
    const offset=faces[a].indexOf(data[60+3*a]);
    if(offset){
      const b=a===18?17:18, c=19;
      apply(cc(3*a,3*b,3*c));
      apply(reverse(cc(3*a+offset,3*b,3*c)));
    }
  }
  if(!createState().slice(60).every((v,i)=>data[i+60]===v))
    throw new Error('Dogic center verification failed.');
  progress?.(.5,'Preparing Dogic tip setups');
  tipOrbit??=makeOrbit(tips,'tips');
  progress?.(.85,'Matching Dogic tip colors');
  // First exploit actual tip turns when they directly match more colors.
  for(let axis=0;axis<12;axis++){
    let best=0, selected;
    for(let m=8*axis+4;m<8*axis+8;m++){
      let gain=0;
      for(let i=0;i<60;i++)if(tips[m][i]!==i)
        gain+=Number(data[i]===stickers[tips[m][i]].vertex)-Number(data[i]===stickers[i].vertex);
      if(gain>best){best=gain;selected=m;}
    }
    if(best)apply([selected]);
  }
  sortEven(assignTips(data),(a,b,c)=>apply(tipOrbit.cycle(a,b,c)));
  if(!isSolved(data))throw new Error('Dogic solve verification failed.');
  progress?.(1,'Dogic solution ready');
  return word.map(i=>{const {axis,tip,direction}=moves[i];return {axis,tip,direction};});
}
