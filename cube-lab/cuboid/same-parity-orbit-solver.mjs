// Same-parity padded lattice: every real slice is a quarter turn and each
// labeled cubie preserves its unordered multiset of absolute coordinates.
// Kernel commutators are confined to their depth-key sets. Solve one-key,
// two-key, and three-key coordinate blocks in that order, synchronizing
// the finite parity quotients once before any supported correction.
import { encodeCuboidTurn } from './mixed-orbit-solver.mjs?v=4';
import { verifyStableShapeTurns } from './verify-virtual-shape.mjs?v=2';

const axes=[0,1,2], permutations=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
const key=p=>p.join(','), ident=n=>Uint16Array.from({length:n},(_,i)=>i);
const identity=p=>p.every((x,i)=>x===i), mul=(a,b)=>a.map(i=>b[i]);
const inverse=a=>{const r=a.slice();a.forEach((v,i)=>r[v]=i);return r;};
const reverse=word=>word.slice().reverse().map(i=>i^1);
class Illegal extends Error {}

function rotate(p,axis,direction){
  const a=(axis+1)%3,b=(axis+2)%3,r=p.slice();
  r[a]=-direction*p[b];r[b]=direction*p[a];
  return r;
}
function rotateNormal(n,axis,direction){
  if(n>=6||(n>>1)===axis)return n;
  const f=n>>1,a=(axis+1)%3,b=(axis+2)%3,sg=n&1?-1:1;
  return 2*(f===a?b:a)+Number(sg*(f===a?direction:-direction)<0);
}

// Short unsupported-move words are never used: each seed is an explicit
// supported commutator. Conjugating it keeps its original support keys,
// but transports its three cubies to another ordered triple in that block.
function makeThreeCycles(p,primitive,candidates,comm,conjugate,depths){
  const {slots,stride}=p, n=slots.length, oriented=stride===1?1:depths===1?3:2;
  const normals=slots.map(pos=>{
    if(oriented===2){const f=2*pos.indexOf(0);return [f,f+1];}
    if(oriented===3){
      const f=axes.map(a=>2*a+Number(pos[a]<0));
      if(pos[0]*pos[1]*pos[2]<0)[f[1],f[2]]=[f[2],f[1]];
      return f;
    }
    return [0];
  });
  function projected(map){
    if(stride===1)return map;
    return Uint16Array.from({length:n*oriented},(_,i)=>{
      const slot=Math.floor(i/oriented), old=7*slot+normals[slot][i%oriented];
      const dest=Math.floor(map[old]/7), next=normals[dest].indexOf(map[old]%7);
      if(next<0)throw new Error('Cuboid oriented orbit left its reference pose.');
      return dest*oriented+next;
    });
  }
  const turns=p.maps.map(projected), components=[], group=new Int8Array(n).fill(-1);
  for(let i=0;i<n;i++)if(group[i]<0){
    const orbit=[i], at=components.length;
    group[i]=at;components.push(orbit);
    for(const from of orbit)for(const map of turns){
      const to=Math.floor(map[from*oriented]/oriented);
      if(group[to]<0){group[to]=at;orbit.push(to);}
    }
  }
  const seeds=Array(components.length).fill(null), unique=new Set(), pool=[];
  function add(g){
    const k=key(g.map);
    if(unique.has(k))return;
    unique.add(k);
    let mask=0n;
    for(let i=0;i<g.map.length;i++)if(g.map[i]!==i)mask|=1n<<BigInt(Math.floor(i/stride));
    if(!mask)return;
    pool.push({...g,mask});
  }
  function check(g){
    const support=new Set();
    for(let i=0;i<g.map.length;i++)if(g.map[i]!==i){
      if(g.map[g.map[g.map[i]]]!==i)return;
      support.add(Math.floor(i/stride));
      if(support.size>3)return;
    }
    if(support.size!==3)return;
    const at=group[[...support][0]];
    if(seeds[at]&&seeds[at].word.length<=g.word.length)return;
    const map=projected(g.map), a=map.findIndex((dest,i)=>Math.floor(dest/oriented)!==Math.floor(i/oriented));
    if(a<0)return;
    const b=map[a],c=map[b];
    if(map[c]!==a||new Set([a,b,c].map(i=>Math.floor(i/oriented))).size!==3)return;
    seeds[at]={...g,triple:[a,b,c]};
  }
  for(const g of depths===1?primitive:candidates)add(g);
  // [0,U,U] pair commutators can spin [0,0,U] centerline pieces on a
  // thin panel. Each such commutator fixes their positions, so taking a
  // commutator of two of them cancels these commuting axial spins.
  // Only use those second-order seeds here so all later conjugates and
  // paired flips also preserve any observed centerline stickers.
  if(depths!==1&&!(depths===2&&p.tags[0]===0))for(const g of pool)check(g);
  function checkPairs(){
    for(const [i,a] of pool.entries())for(let j=i+1;j<pool.length;j++){
      const b=pool[j], overlap=a.mask&b.mask;
      if(overlap&&!(overlap&(overlap-1n)))check(comm(a,b));
    }
  }
  if(seeds.some(s=>!s))checkPairs();
  if(seeds.some(s=>!s)){
    for(const a of pool.slice())for(const b of primitive)add(conjugate(a,b));
    checkPairs();
  }
  if(seeds.some(s=>!s))throw new Error('No supported three-cycle for a cuboid component.');

  const m=n*oriented, code=(a,b,c)=>m*m*a+m*b+c;
  const dec=key=>{const c=key%m,b=((key-c)/m)%m;return [(key-b*m-c)/(m*m),b,c];};
  const local=seeds.map(({triple,word},component)=>{
    const via=new Uint8Array(m**3).fill(255),depth=new Uint8Array(m**3).fill(255),queue=new Uint32Array(m**3);
    const root=code(...triple);
    queue[0]=root;depth[root]=0;
    let tail=1;
    for(let head=0;head<tail;head++){
      const i=queue[head],[a,b,c]=dec(i);
      for(const [g,map] of turns.entries()){
        const index=code(map[a],map[b],map[c]);
        if(depth[index]!==255)continue;
        via[index]=g;depth[index]=depth[i]+1;queue[tail++]=index;
      }
    }
    const size=components[component].length;
    if(tail!==size*(size-1)*(size-2)*oriented**3)throw new Error('Incomplete supported cuboid three-cycle orbit.');
    return {root,via,depth,word};
  });
  function cycle(a,b,c){
    const {root,via,depth,word}=local[group[Math.floor(a/oriented)]];
    let best=code(a,b,c), backwards=false;
    for(const [p,q,r,inv] of [[b,c,a,false],[c,a,b,false],[b,a,c,true],[a,c,b,true],[c,b,a,true]]){
      const next=code(p,q,r);
      if(depth[next]<depth[best]){best=next;backwards=inv;}
    }
    if(depth[best]===255)throw new Error('Cuboid three-cycle crossed coordinate components.');
    const undo=[];
    while(best!==root){
      const g=via[best]^1, map=turns[g], [p,q,r]=dec(best);
      undo.push(g);best=code(map[p],map[q],map[r]);
    }
    return [...undo,...(backwards?reverse(word):word),...reverse(undo)];
  }
  // A position-only tile has no orientation variable; for the two marked
  // cases recover the physical axis map candidates directly from SO(3,Z).
  const orientationMaps=slots.map(home=>slots.map((dest,slot)=>{
    if(oriented===1)return [];
    return centerTurns().flatMap(({basis})=>{
      if(!axes.every(i=>home[0]*basis[0][i]+home[1]*basis[1][i]+home[2]*basis[2][i]===dest[i]))return [];
      const normalsAfter=Array.from({length:6},(_,normal)=>{
        const a=normal>>1,to=basis[a].findIndex(Boolean),sg=(normal&1)?-1:1;
        return 2*to+Number(sg*basis[a][to]<0);
      });
      return [normalsAfter];
    });
  }));
  return {oriented,normals,cycle,components,group,orientationMaps,turns};
}

function completeBlock(p,target,provided){
  const {stride,positionMarker,fast}=p, {oriented,normals,components,group,orientationMaps}=fast;
  const n=p.slots.length, homeTo=new Int16Array(n).fill(-1), twist=new Int8Array(n).fill(-1), occupant=new Int16Array(n).fill(-1);
  const observed=new Set(provided);
  for(let from=0;from<n;from++){
    const index=stride*from+positionMarker;
    if(!observed.has(index))continue;
    const to=Math.floor(target[index]/stride);
    if(group[to]!==group[from]||occupant[to]>=0)throw new Illegal('An imported cubie left its labeled parity component.');
    homeTo[from]=to;occupant[to]=from;
    if(oriented===1)continue;
    const normalMatches=orientationMaps[from][to].filter(map=>{
      for(let s=0;s<6;s++){
        const marker=from*stride+s;
        if(observed.has(marker)&&map[s]!==target[marker]%stride)return false;
      }
      return true;
    });
    if(!normalMatches.length)throw new Illegal('An imported cubie has no proper orientation in its target slot.');
    const options=new Set(normalMatches.map(map=>normals[to].indexOf(map[normals[from][0]])));
    if(options.size===1)twist[from]=options.values().next().value;
  }

  for(const set of components){
    const free=set.filter(p=>homeTo[p]<0), empty=set.filter(p=>occupant[p]<0);
    free.forEach((p,i)=>{homeTo[p]=empty[i];occupant[empty[i]]=p;});
    let parity=0;
    for(let i=0;i<set.length;i++)for(let j=i+1;j<set.length;j++)parity^=Number(homeTo[set[i]]>homeTo[set[j]]);
    // Parity on this sparse component is the same comparing the two sorted
    // lists of domain and image slots, regardless of our grouping order.
    let homeParity=0;
    for(let i=0;i<set.length;i++)for(let j=i+1;j<set.length;j++)homeParity^=Number(set[i]>set[j]);
    if(parity!==homeParity){
      if(free.length<2)throw new Illegal('Imported cuboid component has a forbidden odd placement.');
      const [p,q]=free;
      [homeTo[p],homeTo[q]]=[homeTo[q],homeTo[p]];
      occupant[homeTo[p]]=p;occupant[homeTo[q]]=q;
    }
    const turnSum=set.reduce((s,i)=>s+Math.max(0,twist[i]),0), unknown=set.filter(i=>twist[i]<0);
    if(!unknown.length&&turnSum%oriented)throw new Illegal('Imported cuboid orientation total is impossible.');
    unknown.forEach((i,j)=>twist[i]=j?0:(oriented-turnSum%oriented)%oriented);
  }
  return {homeTo,twist,occupant};
}

function solveSupportedBlock(p,target,provided){
  const {oriented,cycle,components}=p.fast;
  const {homeTo,twist,occupant}=completeBlock(p,target,provided);
  const result=[];
  function apply(a,b,c){
    result.push(...cycle(a,b,c));
    const slots=[a,b,c].map(i=>Math.floor(i/oriented)), pieces=slots.map(i=>occupant[i]);
    const marks=[a%oriented,b%oriented,c%oriented];
    for(let i=0;i<3;i++){
      const to=(i+1)%3,piece=pieces[i], dest=slots[to];
      homeTo[piece]=dest;occupant[dest]=piece;
      twist[piece]=(twist[piece]+marks[to]-marks[i]+oriented)%oriented;
    }
  }
  for(const set of components){
    for(;;){
      const a=set.find(i=>occupant[i]!==i);
      if(a===undefined)break;
      const b=homeTo[a];
      const c=occupant[a]===b?set.find(i=>i!==a&&i!==b&&occupant[i]!==i):occupant[a];
      if(c===undefined)throw new Error('Cuboid odd pair remained after parity calibration.');
      // Fix the arriving piece at a, and the piece going to c when c is home.
      const cMark=occupant[a]===c?(oriented-twist[c])%oriented:0;
      apply(b*oriented+twist[a],a*oriented,c*oriented+cMark);
    }
    const last=set.at(-1);
    for(const a of set)if(a!==last&&twist[a]){
      const b=set.find(i=>i!==a&&i!==last), correction=oriented-twist[a];
      apply(a*oriented,b*oriented,last*oriented);
      apply(a*oriented+correction,last*oriented,b*oriented);
    }
    if(set.some(i=>homeTo[i]!==i||twist[i]))throw new Error('Same-parity symbolic orbit failed exact home pose.');
  }
  return result;
}

const tableCache=new Map();
function pattern(depths,hasZero){
  const cacheKey=`${depths}:${Number(hasZero)}`;
  if(tableCache.has(cacheKey))return tableCache.get(cacheKey);
  const tags=(depths===1?[1]:depths===2?(hasZero?[0,3]:[1,3]):(hasZero?[0,2,3]:[1,2,3]));
  const specs=depths===1?[[1,1,1]]:depths===2?
    (hasZero?[[0,3,3]]:[[1,1,3],[1,3,3]]):[tags];
  const slots=[], lookup=new Map();
  for(const spec of specs)for(const perm of permutations){
    const [a,b,c]=perm.map(i=>spec[i]);
    for(const x of [-a,a])for(const y of [-b,b])for(const z of [-c,c]){
      const p=[x,y,z], k=key(p);
      if(!lookup.has(k)){lookup.set(k,slots.length);slots.push(p);}
    }
  }
  // For three distinct magnitudes, distinct nonzero axes determine the
  // rigid sticker frame; for a repeated nonzero magnitude, handedness
  // selects the unique axis order. Only all-equal and [0,U,U] need explicit
  // orientation markers beyond the labeled position.
  const stride=depths===1||(depths===2&&hasZero)?7:1, positionMarker=stride-1;
  const base=Array.from({length:slots.length*stride},(_,i)=>i), I=ident(base.length);
  base.sort((a,b)=>Number(b%stride===positionMarker)-Number(a%stride===positionMarker));
  const moves=tags.flatMap(tag=>axes.flatMap(axis=>Array.from(new Set([-tag,tag])).flatMap(level=>
    [1,-1].map(direction=>({axis,tag,level,direction})))));
  const indexed=new Map(moves.map((m,i)=>[key([m.axis,m.level,m.direction]),i]));
  const maps=moves.map(({axis,level,direction})=>Uint16Array.from(I,i=>{
    const p=slots[Math.floor(i/stride)];
    return p[axis]===level?stride*lookup.get(key(rotate(p,axis,direction)))+
      (stride===7?rotateNormal(i%7,axis,direction):0):i;
  }));
  const primitive=moves.flatMap((m,i)=>i%2?[]:[{...m,map:maps[i],word:[i]}]);
  const comm=(a,b)=>({map:mul(mul(mul(a.map,b.map),inverse(a.map)),inverse(b.map)),
    word:[...a.word,...b.word,...reverse(a.word),...reverse(b.word)]});
  const conjugate=(a,b)=>({map:mul(mul(inverse(b.map),a.map),b.map),
    word:[...reverse(b.word),...a.word,...b.word]});

  const candidates=[];
  if(depths!==1)for(const a of primitive)for(const b of primitive)if(a.tag!==b.tag){
    const pair=comm(a,b);
    if(depths===2)candidates.push(pair);
    else for(const c of primitive)if(c.tag!==a.tag&&c.tag!==b.tag)candidates.push(comm(pair,c));
  }
  const p={tags,slots,lookup,moves,indexed,maps,stride,positionMarker};
  p.fast=makeThreeCycles(p,primitive,candidates,comm,conjugate,depths);
  const {oriented,components,turns}=p.fast;
  const sorted=components.map(c=>c.slice().sort((a,b)=>a-b));
  // On each component, the certified ordered three-cycle orbit gives all
  // even placements. Oppositely anchored cycles restore all orientations
  // with zero sum. Every primitive preserves the sum (verified below),
  // so the remaining quotient is precisely its image in component parities.
  function componentParity(map){
    let mask=0;
    for(const [component,list] of sorted.entries()){
      const pose=list.map(i=>map[i*oriented]);
      if(pose.reduce((sum,d)=>sum+d%oriented,0)%oriented)
        throw new Error('A Cuboid primitive failed the oriented orbit sum rule.');
      let odd=0;
      for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)odd^=Number(pose[i]>pose[j]);
      mask|=odd<<component;
    }
    return mask;
  }
  const effect=turns.map(componentParity), reps=new Map([[0,I]]);
  for(const [q,r] of reps)for(const primitive of moves.keys()){
    const next=q^effect[primitive];
    if(!reps.has(next))reps.set(next,mul(r,maps[primitive]));
  }
  const keys=Array.from(reps.keys()).sort((a,b)=>a-b), size=depths===2&&!hasZero?4:2;
  if(keys.length!==size)throw new Error('Same-parity coordinate quotient census failed.');
  const bits=new Map(tags.map(tag=>[tag,keys.indexOf(effect[moves.findIndex(m=>m.tag===tag)])]));
  if(moves.some((m,i)=>keys.indexOf(effect[i])!==bits.get(m.tag)))
    throw new Error('Same-parity coordinate sign quotient failed.');
  const inverseReps=keys.map(i=>inverse(reps.get(i)));
  const result={...p,bits,inverseReps};
  tableCache.set(cacheKey,result);
  return result;
}

export function sameParityOrbitSupported(dimensions){
  return Array.isArray(dimensions)&&dimensions.length===3&&
    dimensions.filter(n=>n===1).length<=1&&
    dimensions.every(n=>Number.isSafeInteger(n)&&n>=1&&(n&1)===(dimensions[0]&1));
}

const signedAxisCoordinates=[[1,0,0],[0,1,0],[0,0,1]];
let rigidTurns;
function centerTurns(){
  if(rigidTurns)return rigidTurns;
  const queue=[{basis:signedAxisCoordinates,word:[]}], known=new Set([key(signedAxisCoordinates)]);
  for(const {basis,word} of queue)for(const axis of axes)for(const direction of [1,-1]){
    const next=basis.map(p=>rotate(p,axis,direction)), k=key(next);
    if(known.has(k))continue;
    known.add(k);queue.push({basis:next,word:[...word,{axis,direction}]});
  }
  if(queue.length!==24)throw new Error('Incomplete cuboid centerline rotations.');
  return rigidTurns=queue;
}
const parity=n=>{let bit=0;while(n){bit^=1;n&=n-1;}return bit;};

function synchronize(blocks,absKeys){
  const indexes=new Map(absKeys.map((v,i)=>[v,1n<<BigInt(i)])), pivots=new Map();
  for(const {depths,p,allowed} of blocks){
    if(!allowed.length)throw new Illegal('An imported coordinate orbit is impossible.');
    if(allowed.length===3)throw new Error('An imported parity projection was not affine.');
    for(let row=1;row<p.inverseReps.length;row++){
      let value=parity(allowed[0]&row);
      if(!allowed.every(v=>parity(v&row)===value))continue;
      let a=depths.reduce((n,d,i)=>parity(p.bits.get(p.tags[i])&row)?n|(indexes.get(d)??0n):n,0n);
      while(a){
        const pivot=a&-a;
        if(!pivots.has(pivot)){pivots.set(pivot,[a,value]);break;}
        const [b,known]=pivots.get(pivot);a^=b;value^=known;
      }
      if(!a&&value)throw new Illegal('Imported coordinate orbits violate a shared slice parity.');
    }
  }
  let solved=0n;
  for(const bit of [...pivots.keys()].sort((a,b)=>a>b?-1:1)){
    const [a,want]=pivots.get(bit);
    let q=0;
    for(let v=a&solved;v;v&=v-1n)q^=1;
    if(q!==want)solved|=bit;
  }
  return absKeys.flatMap(depth=>solved&indexes.get(depth)?[{axis:0,coordinate:depth,direction:1}]:[]);
}

function forPieces(model,visit){
  const {dimensions:[nx,ny,nz],positions,paint,homePaint}=model;
  let id=0;
  for(let x=0;x<nx;x++)for(let y=0;y<ny;y++)for(let z=0;z<nz;z++,id++)
    visit([2*x-nx+1,2*y-ny+1,2*z-nz+1],positions.map(axis=>axis[id]),homePaint[id],paint[id],id);
}
function restoreCenterLines(model,apply) {
  if(!(model.order&1))return;
  const centers=[],thin=model.dimensions.includes(1);
  forPieces(model,(home,current,homePaint,paint,id)=>{
    const axis=home.findIndex(Boolean);
    if(home.filter(Boolean).length<=1)centers.push({home,current,homePaint,paint,id,axis});
  });
  for(const {basis,word} of centerTurns()){
    const make=(v,i)=>v[0]*basis[0][i]+v[1]*basis[1][i]+v[2]*basis[2][i];
    if(!centers.every(({home,current,homePaint,paint,axis})=>{
      if(!axes.every(i=>home[i]===make(current,i)))return false;
      // A nonzero centerline position on a one-layer panel can have
      // transverse painted normals. Its individual spin is checked next.
      if(thin&&axis!==-1)return true;
      let result=0;
      for(let f=0;f<6;f++){
        const color=(paint>>(3*f))&7;
        if(!color)continue;
        const axis=f>>1, to=basis[axis].findIndex(Boolean);
        result|=color<<(3*(2*to+Number(basis[axis][to]*(f&1?-1:1)<0)));
      }
      return result===homePaint;
    }))continue;

    for(const move of word)apply({...move,coordinate:0});
    if(thin)for(const {home,axis,id} of centers){
      if(axis<0||model.isAtHome(id))continue;
      const coordinate=home[axis], layer=model.levels(axis).indexOf(coordinate);
      let count=0;
      // No other centerline piece resides in this one nonzero slice.
      do{
        if(!model.turn({axis,layer,direction:1},true))throw new Error('Cuboid thin centerline probe failed legality.');
        count++;
      }while(count<4&&!model.isAtHome(id));
      if(count===4)throw new Illegal('A thin Cuboid centerline has an impossible spin.');
      for(let i=0;i<count;i++)if(!model.turn({axis,layer,direction:-1},true))
        throw new Error('Cuboid thin centerline probe did not undo exactly.');
      if(count===3)apply({axis,coordinate,direction:-1});
      else for(let i=0;i<count;i++)apply({axis,coordinate,direction:1});
    }
    return;
  }
  throw new Illegal('The imported centerlines do not share one rigid rotation.');
}

function readBlocks(model){
  const blocks=new Map(), absKeys=[];
  for(let x=1-(model.order&1);x<model.order;x+=2)if(x>0)absKeys.push(x);
  forPieces(model,(home,current,homePaint,paint)=>{
    if(home.filter(Boolean).length<=1)return; // handled by shared rigid rotation
    const depths=[...new Set(home.map(Math.abs))].sort((a,b)=>a-b), id=key(depths);
    if(key(home.map(Math.abs).sort((a,b)=>a-b))!==key(current.map(Math.abs).sort((a,b)=>a-b)))
      throw new Illegal('A cuboid cubie left its absolute-coordinate orbit.');
    let block=blocks.get(id);
    if(!block){
      const p=pattern(depths.length,depths[0]===0), abstract=new Map(depths.map((d,i)=>[d,p.tags[i]]));
      block={id,depths,p,abstract,provided:[],target:ident(p.slots.length*p.stride)};
      blocks.set(id,block);
    }
    const {p,abstract,provided,target}=block;
    const slot=pos=>p.lookup.get(key(pos.map(x=>Math.sign(x)*abstract.get(Math.abs(x)))));
    const source=p.stride*slot(home), dest=p.stride*slot(current);
    if(!Number.isInteger(source)||!Number.isInteger(dest))throw new Illegal('Cuboid depth orbit mapping failed.');
    const marker=p.positionMarker;
    target[source+marker]=dest+marker;provided.push(source+marker);
    if(p.stride===1)return;
    for(let n=0;n<6;n++){
      const color=(homePaint>>(3*n))&7;
      if(!color)continue;
      let f=0;
      while(f<6&&((paint>>(3*f))&7)!==color)f++;
      if(f===6)throw new Illegal('An imported cuboid piece lost its original sticker color.');
      target[source+n]=dest+f;provided.push(source+n);
    }
  });
  for(const b of blocks.values()){
    const {stride,positionMarker}=b.p;
    b.provided.sort((a,c)=>Number(c%stride===positionMarker)-Number(a%stride===positionMarker)||a-c);
    b.allowed=b.p.inverseReps.flatMap((r,i)=>{
      try{completeBlock(b.p,mul(b.target,r),b.provided);return [i];}
      catch(error){if(error instanceof Illegal)return [];throw error;}
    });
  }
  return {blocks:[...blocks.values()].sort((a,b)=>a.depths.length-b.depths.length),absKeys};
}

class Codes {
  constructor(){this.buffer=new Uint32Array(4096);this.length=0;}
  add(x){
    if(this.length===this.buffer.length){
      const next=new Uint32Array(this.length*2);
      next.set(this.buffer);this.buffer=next;
    }
    this.buffer[this.length++]=x;
  }
  values(){return this.buffer.subarray(0,this.length);}
}
class VirtualWords extends Codes {
  constructor(){super();this.axis=-1;this.run=new Map();}
  commit(){
    for(const [x,sign] of this.run){
      const base=(x&65535)<<3|this.axis<<1;
      if(sign===2){this.add(base);this.add(base);}
      else this.add(base|Number(sign===3));
    }
    this.run.clear();
  }
  append({axis,coordinate,direction}){
    if(this.axis!==axis){this.commit();this.axis=axis;}
    const next=((this.run.get(coordinate)||0)+direction+4)%4;
    if(next)this.run.set(coordinate,next);else this.run.delete(coordinate);
  }
  values(){this.commit();return super.values();}
}

export function solveSameParityShapeModel(model,report=()=>{},{packed=false}={}){
  if(!sameParityOrbitSupported(model?.dimensions))return {status:'unsupported',
    message:'This parity solver requires three dimensions of the same parity and at most one length-one axis.'};
  if(model.parity.some((p,i)=>p!==((model.dimensions[i]-1)&1)))return {status:'invalid',message:'Impossible imported slice lattice.'};
  const output=packed?new Codes():[];
  const record=m=>packed?output.add(encodeCuboidTurn(m)):output.push(m);
  const solved=()=>{
    report('Exact imported cuboid solution verified.',1);
    return {status:'solved',...(packed?{packedMoves:output.values()}:{moves:output})};
  };
  if(model.solved)return solved();
  function apply({axis,coordinate,direction}){
    const levels=model.levels(axis), layer=levels.indexOf(coordinate);
    if(layer<0)return;
    const move={axis,layer,direction};
    if(model.factor(axis,levels)!==1||!model.turn(move,true))
      throw new Error('Same-parity virtual turn did not lift to a real occupied slice.');
    record(move);
  }
  const one=model.oneTurnSolution();
  if(one){
    if(!model.turn(one[0],true)||!model.solved)throw new Error('Imported one-turn solution failed exact replay.');
    record(one[0]);return solved();
  }
  try{
    report('Solving the shared cuboid center lines…',.02);
    restoreCenterLines(model,apply);
    if(model.solved)return solved();
    report('Building exact same-parity coordinate orbit tables…',.08);
    const {blocks,absKeys}=readBlocks(model);
    const parityWord=synchronize(blocks,absKeys), ordered=new VirtualWords(), earlier=new Map();
    // Each occupied thin pair/triple is a strict partial assignment with
    // enough unoccupied slots to absorb either labeled parity and twist.
    if(model.dimensions.includes(1)&&parityWord.length)throw new Illegal('A thin Cuboid block has an impossible partial parity.');
    parityWord.forEach(move=>ordered.append(move));
    for(const [index,b] of blocks.entries()){
      const {depths,abstract,p,provided}=b;
      let target=b.target;
      const advance=word=>{
        for(const {axis,coordinate,direction} of word){
          const d=abstract.get(Math.abs(coordinate));
          if(d===undefined)continue;
          const move=p.indexed.get(key([axis,Math.sign(coordinate)*d,direction]));
          target=mul(target,p.maps[move]);
        }
      };
      advance(parityWord);
      const subsets=[];
      for(let n=1;n<(1<<depths.length)-1;n++){
        const previous=earlier.get(key(depths.filter((_,i)=>n&(1<<i))));
        if(previous)subsets.push(previous);
      }
      subsets.sort((a,b)=>a.index-b.index);
      for(const previous of subsets)advance(previous.word);
      const word=[], steps=solveSupportedBlock(p,target,provided);
      let exact=target;
      for(const id of steps){
        const {axis,level,direction}=p.moves[id];
        const coordinate=Math.sign(level)*depths[p.tags.indexOf(Math.abs(level))];
        word.push({axis,coordinate,direction});exact=mul(exact,p.maps[id]);
      }
      if(provided.some(i=>exact[i]!==i))throw new Error('Same-parity local correction failed exact symbolic replay.');
      if(depths.length<3&&word.length)earlier.set(b.id,{word,index});
      word.forEach(move=>ordered.append(move));
      if(index%Math.max(1,Math.round(blocks.length/50))===0)report('Placing same-parity coordinate orbits…',.2+.33*index/blocks.length);
    }
    verifyStableShapeTurns(model,ordered.values(),axes,record,fraction=>
      report('Verifying same-parity cuboid turns…',.54+.45*fraction));
    return solved();
  }catch(error){
    if(error instanceof Illegal)return {status:'invalid',message:error.message};
    throw error;
  }
}
