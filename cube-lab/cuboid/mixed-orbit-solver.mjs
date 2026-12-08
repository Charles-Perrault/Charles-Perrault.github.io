// Exact state-only solver for stable mixed parity. The odd-one-out
// dimension identifies the quarter-turn axis. In the normalized XYZ frame, X/Z are half-turns
// and Y is the only quarter-turn axis. Each piece retains |Y| and the
// unordered pair {|X|,|Z|}. The local kernel is computed using supported
// commutators, then one synchronized linear system resolves all quotients.
import { CompactShape } from './compact-shape.mjs?v=2';
import { action, stabilizer, solvePermutation } from '../gear-cube/stabilizer.mjs';
import { verifyStableShapeTurns } from './verify-virtual-shape.mjs?v=2';

const axes=[0,1,2], coordKey=p=>p.join(',');
const ident=n=>Uint16Array.from({length:n},(_,i)=>i);
const mul=(a,b)=>a.map(i=>b[i]);
const inverse=a=>{const map=a.slice();a.forEach((v,i)=>map[v]=i);return map;};
const invert=word=>word.slice().reverse().map(i=>i^1);
const odd=n=>n&1;
const exists=(a,b)=>a.every((v,i)=>v===b[i]);
const order=table=>table?.levels.reduce((o,l)=>o*BigInt(l.paths.size),1n)??1n;

class Unsupported extends Error {}
class Illegal extends Error {}

function tableFor(generators,base) {
  return stabilizer(generators.flatMap(({map,word},index)=>action(map,index).map(g=>{
    g.word.length=word.length;
    return g;
  })), base);
}
function fits(target,table,count=table?.base.length??0) {
  if(!table)return target.every((v,i)=>v===i);
  const left=target.slice();
  for(let i=0;i<count;i++){
    const base=table.base[i], at=left[base];
    if(at===base)continue;
    const step=table.levels[i].paths.get(at);
    if(!step)return false;
    for(let j=i+1;j<count;j++){
      const point=table.base[j];left[point]=step.backward[left[point]];
    }
  }
  return true;
}
function parity(n){let bit=0;while(n){bit^=1;n&=n-1;}return bit;}

const patterns=new Map();
function makePattern(equal,middle,zero=false) {
  const key=4*Number(zero)+2*Number(equal)+Number(middle);
  if(patterns.has(key))return patterns.get(key);
  const u=zero?0:1,v=equal?u:3,w=middle?0:2, slots=[], unique=new Set();
  for(const [a,b] of [[u,v],[v,u]]) for(const x of [-a,a]) for(const z of [-b,b]) for(const y of [-w,w]){
    const p=[x,y,z], k=coordKey(p);
    if(!unique.has(k)){unique.add(k);slots.push(p);}
  }
  const coords=new Map(slots.map((p,i)=>[coordKey(p),i]));
  const base=[...Array(7*slots.length).keys()], I=ident(base.length);
  const turnDefs=[];
  for(const mag of new Set([u,v]))for(const axis of [0,2])for(const level of new Set([-mag,mag]))
    turnDefs.push({axis,level,tag:mag});
  for(const level of new Set([-w,w]))turnDefs.push({axis:1,level,tag:-1});
  const mapOf=(move,direction)=>Uint16Array.from(base,i=>{
    const {axis,level}=move, p=slots[Math.floor(i/7)], n=i%7;
    if(p[axis]!==level)return i;
    const q=p.slice(), a=(axis+1)%3,b=(axis+2)%3;
    const quarter=axis===1;
    q[a]=quarter?-direction*p[b]:-p[a];
    q[b]=quarter? direction*p[a]:-p[b];
    let normal=n;
    if(n<6 && (n>>1)!==axis){
      const f=n>>1, sg=n&1?-1:1;
      const to=quarter?(f===a?b:a):f, sign=quarter?sg*(f===a?direction:-direction):-sg;
      normal=2*to+Number(sign<0);
    }
    return 7*coords.get(coordKey(q))+normal;
  });
  const turns=turnDefs.flatMap(t=>[1,-1].map(direction=>({...t,direction,map:mapOf(t,direction)})));
  const byTurn=new Map(turns.map((p,i)=>[`${p.axis},${p.level},${p.direction}`,i]));
  const primitive=turns.filter((_,i)=>!(i&1)).map((p,i)=>({...p,word:[2*i]}));
  const bracket=(a,b)=>({map:mul(mul(mul(a.map,b.map),inverse(a.map)),inverse(b.map)),
    word:[...a.word,...b.word,...invert(a.word),...invert(b.word)]});
  const conjugate=(a,b)=>({map:mul(mul(inverse(b.map),a.map),b.map),word:[...invert(b.word),...a.word,...b.word]});
  const candidates=[];
  for(const a of primitive)for(const b of primitive)if(a.tag!==b.tag){
    const c=bracket(a,b);
    if(equal)candidates.push(c);
    else for(const d of primitive)if(d.tag!==a.tag&&d.tag!==b.tag)candidates.push(bracket(c,d));
  }
  const support=[], distinct=new Map();
  function remember(g) {
    if(exists(g.map,I))return false;
    const key=coordKey(g.map);
    if(distinct.has(key))return false;
    distinct.set(key,g);
    return true;
  }
  let chain;
  function insert(g) {
    if(fits(g.map,chain))return;
    support.push(g);
    chain=tableFor(support,base);
  }
  for(const g of candidates)if(remember(g))insert(g);
  for(const g of support)for(const p of primitive){
    const c=conjugate(g,p);
    if(remember(c))insert(c);
  }
  const full=tableFor(primitive,base), size=order(full)/order(chain);
  const expected=middle?(equal?4n:8n):2n;
  if(size!==expected)throw new Error('Mixed cuboid quotient calibration failed.');
  const reps=[I], findCoset=map=>reps.findIndex(r=>fits(mul(map,inverse(r)),chain));
  for(const rep of reps)for(const p of primitive){
    const map=mul(rep,p.map);
    if(findCoset(map)<0)reps.push(map);
  }
  if(BigInt(reps.length)!==expected)throw new Error('Mixed cuboid coset census failed.');
  const rhs=reps.map(r=>inverse(r));
  const qMul=reps.map(a=>reps.map(b=>findCoset(mul(a,b))));
  const qTurn=turns.map(t=>findCoset(t.map));
  // Equal-magnitude blocks have only two keys. Their local corrections
  // are processed earlier. On the equator a correction can additionally
  // change both parity bits of an incident unequal-magnitude quotient.
  // Remove that single C2 effect by a Schreier kernel on a shadow block.
  const candidatesForFactor=[...support, ...Array.from(distinct.values()).filter(g=>!support.includes(g)).slice(0,64)];
  let macros=candidatesForFactor;
  if(equal&&middle){
    const shadow=makePattern(false,true), mask=new Map();
    function shadowEffect(g,mag) {
      let q=0;
      for(const i of g.word){
        const {axis,level,direction}=turns[i];
        const target=shadow.byTurn.get(`${axis},${Math.sign(level)*mag},${direction}`);
        q=shadow.qMul[q][shadow.qTurn[target]];
      }
      return q;
    }
    for(const g of macros){
      const a=shadowEffect(g,1),b=shadowEffect(g,3);
      if(a!==b)throw new Error('Equal equator action disagrees on shadow rank.');
      mask.set(g,a);
    }
    const rep=macros.find(g=>mask.get(g));
    if(rep){
      const nonzero=mask.get(rep);
      if(shadow.qMul[nonzero][nonzero]!==0||macros.some(g=>![0,nonzero].includes(mask.get(g))))
        throw new Error('Equal equator shadow character is not binary.');
      const generators=[];
      for(const prefix of [null,rep])for(const g of macros){
        const suffix=Boolean(prefix)!==Boolean(mask.get(g))?rep:null;
        const map=mul(mul(prefix?.map??I,g.map),suffix?inverse(suffix.map):I);
        if(!exists(map,I))generators.push({map,word:[...(prefix?.word??[]),...g.word,...(suffix?invert(suffix.word):[])]});
      }
      const used=new Set();
      macros=generators.sort((a,b)=>a.word.length-b.word.length).filter(g=>{
        const key=coordKey(g.map);
        if(used.has(key))return false;
        used.add(key);return true;
      });
      if(order(tableFor(macros,base))!==order(chain))throw new Error('Equal equator shadow kernel cannot realize local group.');
    }
  }
  const layouts=new Map();
  const withMarkers=provided=>{
    const key=coordKey(provided);
    if(!layouts.has(key))layouts.set(key,tableFor(macros,provided));
    return layouts.get(key);
  };
  const qY0=middle?qTurn[byTurn.get('1,0,1')]:0;
  const binaryQuotient=[0];
  const hMoves=primitive.filter(p=>!(middle&&p.axis===1));
  for(const q of binaryQuotient)for(const p of hMoves){
    const target=qMul[q][qTurn[p.word[0]]];
    if(!binaryQuotient.includes(target))binaryQuotient.push(target);
  }
  if (![1,2,4].includes(binaryQuotient.length) ||
      hMoves.some(a=>hMoves.some(b=>qMul[qTurn[a.word[0]]][qTurn[b.word[0]]]!==qMul[qTurn[b.word[0]]][qTurn[a.word[0]]])) ||
      hMoves.some(p=>qMul[qTurn[p.word[0]]][qTurn[p.word[0]]]!==0) ||
      turns.some((p,i)=>qTurn[i]!==qTurn[i^1]) ||
      primitive.some(p=>qTurn[p.word[0]]!==qTurn[byTurn.get(`${p.axis},${-p.level},1`)])) {
    throw new Error('Mixed cuboid synchronized quotient is not binary.');
  }
  if(middle && (qMul[qY0][qY0]!==0 || binaryQuotient.includes(qY0) ||
     hMoves.some(p=>{
       const other=p.axis===0?2:0, swapped=qTurn[byTurn.get(`${other},${p.level},1`)];
       return qMul[qMul[qY0][qTurn[p.word[0]]]][qY0]!==swapped;
     })))throw new Error('Mixed cuboid equator quotient conjugation failed.');
  const repsByBit=binaryQuotient.length===4?
    [0,binaryQuotient[1],binaryQuotient[2],qMul[binaryQuotient[1]][binaryQuotient[2]]]:binaryQuotient;
  const result={slots, coords, turns, byTurn, rhs, qMul, qY0, qTurn, repsByBit, macros, withMarkers};
  patterns.set(key,result);
  return result;
}

function frameFor(dimensions,normalizedThin=false){
  if(!Array.isArray(dimensions)||dimensions.length!==3||dimensions.some(n=>!Number.isSafeInteger(n)||n<1))return null;
  const odds=axes.filter(i=>odd(dimensions[i]));
  const volume=dimensions.reduce((a,b)=>a*b,1), order=Math.max(...dimensions);
  if(![1,2].includes(odds.length))return null;
  const y=odds.length===1?odds[0]:axes.find(i=>!odds.includes(i)), frame=[(y+2)%3,y,(y+1)%3];
  // A mixed-parity quarter must rotate the only occupied level.
  // Choose the least *nonzero* magnitude shared by the two transverse
  // dimensions (1 on an even pair, 2 on an odd pair). At a fixed |Y|,
  // every signed slot of the equal-horizontal-magnitude block is filled
  // at home. Until a parity change that block stays full, hence BOTH
  // transverse axes always occupy both signs and cannot be sole-level.
  // The odd-man-out axis has equal cross parity even when it is a sole
  // level, so it never triggers parity swapping. This also covers a
  // one-thick board with two even transverse dimensions.
  const stableProbe=dimensions[frame[0]]>=2&&dimensions[frame[2]]>=2;
  if(!stableProbe&&volume<=order**2&&!normalizedThin)return null;
  return {frame, reverse:axes.map(i=>frame.indexOf(i)), dims:frame.map(i=>dimensions[i])};
}
export const mixedOrbitSupported=dimensions=>Boolean(frameFor(dimensions));

export function importMixedCuboidSnapshot(snapshot) {
  if(!frameFor(snapshot?.dimensions))throw new Unsupported('This lattice is not supported by the mixed parity solver.');
  const {dimensions,pieces}=snapshot;
  let model;
  try { model=new CompactShape(dimensions); }
  catch(error){throw new Unsupported(error.message);}
  if(!Array.isArray(pieces)||pieces.length!==model.pieceCount)throw new Illegal('Incorrect cuboid piece inventory.');
  model.grid.fill(0);
  for(const axis of axes)model.counts[axis].fill(0);
  const bias=model.bias;
  for(const [id,piece] of pieces.entries()){
    if(!Array.isArray(piece?.position)||piece.position.length!==3||piece.position.some((v,i)=>
      !Number.isSafeInteger(v)||Math.abs(v)>bias||(v&1)!==model.parity[i])||
      !Array.isArray(piece?.stickers)||piece.stickers.length!==6||piece.stickers.some(c=>!Number.isInteger(c)||c< -1||c>5))
      throw new Illegal('Invalid cuboid coordinate or sticker.');
    let paint=0, have=0;
    for(const [n,c] of piece.stickers.entries())if(c>=0) {
      if(have&(1<<c))throw new Illegal('Duplicate cuboid sticker color.');
      have|=1<<c;paint|=(c+1)<<(3*n);
    }
    let want=0;
    for(let n=0;n<6;n++){
      const c=(model.homePaint[id]>>(3*n))&7;
      if(c)want|=1<<(c-1);
    }
    if(have!==want)throw new Illegal('A cuboid piece lost its original sticker colors.');
    const at=model.index(...piece.position);
    if(model.grid[at])throw new Illegal('Two cuboid pieces occupy one cell.');
    model.grid[at]=id+1;model.paint[id]=paint;
    piece.position.forEach((v,axis)=>{model.positions[axis][id]=v;model.counts[axis][v+bias]++;});
    model.unsolved+=Number(!model.isAtHome(id));
  }
  model.surfaceDirty=true;
  return model;
}

function blocksFor(model,frame,normalizedThin=false) {
  const {dims,frame:order,reverse}=frame, blocks=new Map();
  let axialFlip;
  const normalize=(axis,normal)=>2*axis[normal>>1]+(normal&1);
  const {dimensions,positions,paint}=model;
  const colorAt=(id,normal)=>((paint[id]>>(3*normal))&7)-1;
  let id=0;
  for(let a=0;a<dimensions[0];a++)for(let b=0;b<dimensions[1];b++)for(let c=0;c<dimensions[2];c++,id++){
    const previous=[a,b,c], home=order.map(i=>2*previous[i]-dimensions[i]+1);
    const p=order.map(i=>positions[i][id]);
    const [u,v]=[Math.abs(home[0]),Math.abs(home[2])].sort((a,b)=>a-b),w=Math.abs(home[1]);
    const [m,n]=[Math.abs(p[0]),Math.abs(p[2])].sort((a,b)=>a-b);
    if(Math.abs(p[1])!==w||m!==u||n!==v)throw new Illegal('A cuboid piece left its signed coordinate orbit.');
    if(v===0){
      if(normalizedThin){
        if(!model.isAtHome(id))throw new Illegal('The thin Cuboid centerline does not match its normalized placement.');
        continue;
      }
      // A centerline cubie only has a possible Y-facing sticker. Turns
      // about Y are invisible there; X0 or Z0 swap its Y sign and that sticker.
      const swap=Number(home[1]!==p[1]);
      if(axialFlip!==undefined&&swap!==axialFlip)throw new Illegal('Imported centerline has inconsistent end flips.');
      axialFlip=swap;
      if(w===dims[1]-1){
        const original=normalize(order,2+Number(home[1]<0));
        const current=normalize(order,2+Number(p[1]<0));
        if(colorAt(id,current)!==original)throw new Illegal('Imported centerline sticker is not on its physical axis.');
      }
      continue;
    }
    const key=coordKey([u,v,w]);
    let block=blocks.get(key);
    if(!block){
      const pattern=makePattern(u===v,w===0,u===0);
      block={u,v,w,pattern,targets:ident(pattern.slots.length*7),provided:[]};
      blocks.set(key,block);
    }
    const {pattern,targets,provided}=block;
    const abstract=([x,y,z])=>[Math.sign(x)*(Math.abs(x)===u?1:3), 2*Math.sign(y), Math.sign(z)*(Math.abs(z)===u?1:3)];
    const from=7*pattern.coords.get(coordKey(abstract(home))), to=7*pattern.coords.get(coordKey(abstract(p)));
    if(!Number.isInteger(from)||!Number.isInteger(to))throw new Illegal('Cuboid coordinate normalization failed.');
    targets[from+6]=to+6;
    provided.push(from+6);
    for(let f=0;f<6;f++){
      const normal=f>>1,sign=f&1?-1:1;
      if(home[normal]!==sign*(dims[normal]-1))continue;
      const color=normalize(order,f);
      let physical=0;
      while(physical<6&&colorAt(id,physical)!==color)physical++;
      if(physical===6)throw new Illegal('A cuboid sticker has the wrong original color.');
      const marker=from+f;
      provided.push(marker);
      targets[marker]=to+normalize(reverse,physical);
    }
  }
  for(const block of blocks.values()){
    block.provided.sort((a,b)=>a-b);
    block.table=block.pattern.withMarkers(block.provided);
    block.allowed=block.pattern.rhs.map(map=>fits(mul(block.targets,map),block.table,block.provided.length));
    if(!block.allowed.some(Boolean))throw new Illegal('A cuboid block violates local placement or orientation invariants.');
  }
  return {blocks:[...blocks.values()],axialFlip};
}

function primitiveFor(block,{axis,coordinate,direction}) {
  const {pattern,u,v,w}=block, a=Math.abs(coordinate);
  if(axis===1){
    if(a!==w)return undefined;
    return pattern.byTurn.get(`1,${2*Math.sign(coordinate)},${direction}`);
  }
  if(a!==u&&a!==v)return undefined;
  return pattern.byTurn.get(`${axis},${Math.sign(coordinate)*(a===u?1:3)},${direction}`);
}

function solveBinary(equations) {
  // Equations are (bitmask over variables, right-hand bit). BigInt lets the
  // order scale without accidental 32-bit truncation.
  const pivot=new Map();
  for(let [bits,wanted] of equations){
    while(bits){
      const bit=bits&-bits;
      if(!pivot.has(bit)){pivot.set(bit,[bits,wanted]);break;}
      const [known,expected]=pivot.get(bit);
      bits^=known;wanted^=expected;
    }
    if(!bits&&wanted)return null;
  }
  let solution=0n;
  for(const bit of [...pivot.keys()].sort((a,b)=>a>b?-1:1)){
    const [bits,value]=pivot.get(bit);
    let selected=bits&solution, actual=0;
    while(selected){selected&=selected-1n;actual^=1;}
    if(actual!==value)solution|=bit;
  }
  return solution;
}

function synchronize(blocks,dims,axialFlip) {
  const variables=[];
  const xy=Math.max(dims[0],dims[2]);
  for(let h=1-(dims[0]&1);h<xy;h+=2)for(const axis of [0,2])variables.push({axis,coordinate:h,direction:1});
  for(let w=(dims[1]&1)?2:1;w<dims[1];w+=2)variables.push({axis:1,coordinate:w,direction:1});
  for(const swap of (dims[1]&1)?[0,1]:[0]){
    const equations=axialFlip===undefined?[]:[[3n,axialFlip]];
    let possible=true;
    for(const block of blocks){
      const {pattern,allowed}=block, swapClass=swap?pattern.qY0:0;
      const okay=pattern.repsByBit.flatMap((q,i)=>allowed[pattern.qMul[q][swapClass]]?[i]:[]);
      if(!okay.length){possible=false;break;}
      const maskCount=pattern.repsByBit.length;
      if(maskCount===4&&okay.length===3)throw new Unsupported('Non-affine cuboid equator assignment.');
      const columns=variables.map(v=>{
        const id=primitiveFor(block,v);
        return id===undefined?0:pattern.repsByBit.indexOf(pattern.qTurn[id]);
      });
      if(columns.includes(-1))throw new Error('Cuboid quotient generator lookup failed.');
      for(let row=1;row<maskCount;row++){
        const wanted=parity(okay[0]&row);
        if(!okay.every(i=>parity(i&row)===wanted))continue;
        const bits=columns.reduce((n,v,i)=>parity(v&row)?n|(1n<<BigInt(i)):n,0n);
        equations.push([bits,wanted]);
      }
    }
    if(!possible)continue;
    const solution=solveBinary(equations);
    if(solution===null)continue;
    // The target lies in K·(binary word)·Y0. Undo Y0 first, then its
    // commuting quotient bits. Real primitive moves need not commute.
    return [...(swap?[{axis:1,coordinate:0,direction:-1}]:[]),
      ...variables.filter((_,i)=>Boolean(solution&(1n<<BigInt(i))))];
  }
  throw new Illegal('An imported cuboid violates synchronized slice parities.');
}

function reduceCoordinates(word,move) {
  const last=word.at(-1);
  if(!last||last.axis!==move.axis||last.coordinate!==move.coordinate){word.push(move);return;}
  word.pop();
  if(move.axis!==1)return; // Two identical half-turns cancel independent of sign.
  const count=(move.direction+last.direction+4)%4;
  if(count===1||count===3)word.push({...move,direction:count===1?1:-1});
  if(count===2)word.push({...move,direction:1},{...move,direction:1});
}

class PackedBuilder {
  constructor(){ this.values=new Uint32Array(2048);this.length=0; }
  push(value){
    if(this.length===this.values.length){
      const next=new Uint32Array(this.values.length*2);
      next.set(this.values);this.values=next;
    }
    this.values[this.length++]=value;
  }
  finish(){return this.values.subarray(0,this.length);}
}

// Accumulate all commuting cuts of a single axis in one run, then store
// virtual turns compactly instead of keeping an object per macro move.
class CoordinateBuilder extends PackedBuilder {
  constructor(){super();this.axis=-1;this.levels=new Map();}
  flush(){
    for(const [coordinate,n] of this.levels){
      const token=((coordinate&65535)<<3)|(this.axis<<1);
      if(n===2){super.push(token);super.push(token);}
      else super.push(token|Number(n===3));
    }
    this.levels.clear();
  }
  append({axis,coordinate,direction}){
    if(axis!==this.axis){this.flush();this.axis=axis;}
    const modulus=axis===1?4:2;
    const value=((this.levels.get(coordinate)??0)+direction+modulus)%modulus;
    if(value)this.levels.set(coordinate,value);else this.levels.delete(coordinate);
  }
  finish(){this.flush();return super.finish();}
}
export const encodeCuboidTurn=({axis,layer,direction})=>(layer<<3)|(axis<<1)|Number(direction<0);
export const decodeCuboidTurn=code=>({axis:(code>>1)&3,layer:code>>>3,direction:code&1?-1:1});

const paintMap=axes.flatMap(axis=>[1,-1,2].map(amount=>{
  const a=(axis+1)%3,b=(axis+2)%3;
  return Array.from({length:6},(_,n)=>{
    const normal=n>>1, sign=n&1?-1:1;
    if(normal===axis)return n;
    if(amount===2)return n^1;
    return 2*(normal===a?b:a)+Number(sign*(normal===a?amount:-amount)<0);
  });
}));
function movedPaint(color,axis,amount){
  const map=paintMap[axis*3+(amount===1?0:amount===-1?1:2)];
  let next=0;
  for(let n=0;n<6;n++)next|=((color>>(3*n))&7)<<(3*map[n]);
  return next;
}

function improveImported(model, quarterAxis, limit, report) {
  // A voluntary, strictly improving shortcut, not an assumption that the
  // scramble was short. The constructive path handles any residual state.
  const result=[];
  const {positions,paint,homePaint,dimensions:[nx,ny,nz],pieceCount,bias}=model;
  const size=2*bias+1, scores=new Int32Array(4*size), kinds=axes.flatMap(axis=>
    (axis===quarterAxis?[1,-1]:[2]).map(amount=>({axis,amount,a:(axis+1)%3,b:(axis+2)%3})));
  const homes=new Int16Array(3);
  for(let round=0;round<limit&&model.unsolved;round++){
    scores.fill(0);
    for(let id=0;id<pieceCount;id++){
      homes[0]=2*Math.floor(id/(ny*nz))-nx+1;
      homes[1]=2*(Math.floor(id/nz)%ny)-ny+1;
      homes[2]=2*(id%nz)-nz+1;
      const oldPaint=paint[id], desired=homePaint[id];
      const home=Number(oldPaint===desired&&positions[0][id]===homes[0]&&positions[1][id]===homes[1]&&positions[2][id]===homes[2]);
      for(let k=0;k<4;k++){
        const {axis,amount,a,b}=kinds[k], position=positions[axis][id];
        let matches=false;
        if(position===homes[axis]){
          const u=positions[a][id],v=positions[b][id];
          matches=(amount===2?-u:-amount*v)===homes[a]&&(amount===2?-v:amount*u)===homes[b]
            &&(!oldPaint||movedPaint(oldPaint,axis,amount)===desired);
        }
        scores[k*size+position+bias]+=Number(matches)-home;
      }
    }
    let best=0,index=-1;
    for(let i=0;i<scores.length;i++)if(scores[i]>best){best=scores[i];index=i;}
    if(index<0)break;
    const {axis,amount}=kinds[Math.floor(index/size)], coordinate=index%size-bias;
    const move={axis,layer:model.levels(axis).indexOf(coordinate),direction:amount===-1?-1:1};
    const before=model.unsolved;
    if(!model.turn(move,true)||model.unsolved!==before-best)throw new Error('Imported state shortcut failed exact replay.');
    result.push(move);
    if(round%10===0)report('Reducing misplaced imported cuboid pieces…',.03+.06*round/limit);
  }
  return result;
}

function restoreThinCenterline(model,setup){
  const {frame}=setup, [x,y,z]=frame, center=[];
  let flip;
  const [nx,ny,nz]=model.dimensions;
  let id=0;
  for(let a=0;a<nx;a++)for(let b=0;b<ny;b++)for(let c=0;c<nz;c++,id++){
    const home=[2*a-nx+1,2*b-ny+1,2*c-nz+1];
    if(home[x]||home[z])continue;
    const p=model.positions[y][id];
    if(model.positions[x][id]||model.positions[z][id]||Math.abs(p)!==Math.abs(home[y]))
      throw new Illegal('An imported thin Cuboid centerline cubie left its positional orbit.');
    const swapped=Number(p!==home[y]);
    if(flip!==undefined&&flip!==swapped)throw new Illegal('Imported thin Cuboid centerline has inconsistent sign flips.');
    flip=swapped;center.push([id,home[y]]);
  }
  const result=[];
  function turn(m,record=true){
    if(!model.turn(m,true))throw Error('A thin Cuboid centerline move failed exact replay.');
    if(record)result.push(m);
  }
  if(flip){
    const levels=model.levels(x), layer=levels.indexOf(0), move={axis:x,layer,direction:1};
    const amount=2/model.factor(x,levels);
    for(let i=0;i<amount;i++)turn(move);
  }
  for(const [id,coordinate] of center){
    if(model.isAtHome(id))continue;
    const layer=model.levels(y).indexOf(coordinate);
    let fixed=false;
    for(const [direction,count] of [[1,1],[-1,1],[1,2]]){
      const move={axis:y,layer,direction};
      for(let i=0;i<count;i++)turn(move,false);
      if(model.isAtHome(id)){
        for(let i=0;i<count;i++)result.push(move);
        fixed=true;break;
      }
      for(let i=0;i<count;i++)turn({...move,direction:-direction},false);
    }
    if(!fixed)throw new Illegal('An imported thin Cuboid centerline cubie has an impossible spin.');
  }
  return result;
}

export function solveMixedShapeSnapshot(snapshot,report=()=>{},options) {
  const dimensions=snapshot?.dimensions;
  if(!Array.isArray(dimensions)||dimensions.length!==3||dimensions.some(d=>!Number.isSafeInteger(d)||d<1))
    return {status:'invalid',message:'An imported cuboid needs three positive whole dimensions.'};
  if(!frameFor(dimensions))
    return {status:'unsupported',message:'Requires mixed parity and a stable slice lattice.'};
  try{
    return solveMixedShapeModel(importMixedCuboidSnapshot(snapshot),report,options);
  }catch(error){
    if(error instanceof Unsupported)return {status:'unsupported',message:error.message};
    if(error instanceof Illegal)return {status:'invalid',message:error.message};
    throw error;
  }
}

// This variant owns and consumes a model that was already validated and
// reconstructed by the transferable-pose importer. Never pass a live UI model.
export function solveMixedShapeModel(model,report=()=>{},{packed=false,normalizedThin=false}={}) {
  const setup=frameFor(model?.dimensions,normalizedThin);
  if(!setup)return {status:'unsupported',message:'Requires mixed parity and a stable slice lattice.'};
  if(model.parity.some((p,i)=>p!==((model.dimensions[i]-1)&1)))
    return {status:'invalid',message:'This cuboid could not reach the imported slice parity.'};
  const result=packed?new PackedBuilder():[];
  const collect=move=>result.push(packed?encodeCuboidTurn(move):move);
  const solved=()=>({status:'solved',...(packed?{packedMoves:result.finish()}:{moves:result})});
  try{
    report('Checking imported cuboid coordinates and sticker inventory…',0);
    if(model.solved)return solved();
    const one=model.oneTurnSolution();
    if(one){
      if(!model.turn(one[0],true)||!model.solved)throw new Error('Imported cuboid one-turn replay failed.');
      report('Exact imported cuboid solution verified.',1);
      one.forEach(collect);return solved();
    }
    const first=normalizedThin?restoreThinCenterline(model,setup):improveImported(model,setup.frame[1],Math.min(3*model.order,70),report);
    first.forEach(collect);
    if(model.solved){
      report('Exact imported cuboid solution verified.',1);
      return solved();
    }
    const {blocks,axialFlip}=blocksFor(model,setup,normalizedThin);
    report('Synchronizing legal slice parities…',.15);
    const correction=synchronize(blocks,setup.dims,axialFlip), all=new CoordinateBuilder(), earlier=new Map();
    correction.forEach(move=>all.append(move));
    report('Solving the independent cuboid coordinate orbits…',.2);
    blocks.sort((a,b)=>Number(b.u===b.v)-Number(a.u===a.v));
    blocks.forEach((block,index)=>{
      const {u,v,w,pattern,table}=block;
      let target=block.targets;
      const advance=word=>{
        for(const move of word){
          const i=primitiveFor(block,move);
          if(i!==undefined)target=mul(target,pattern.turns[i].map);
        }
      };
      advance(correction);
      if(u!==v){
        // At most two smaller-key blocks can touch this orbit. They may
        // alter its arrangement, but they preserve its prescribed quotient.
        const prior=[earlier.get(coordKey([u,w])),earlier.get(coordKey([v,w]))].filter(Boolean);
        prior.sort((a,b)=>a.index-b.index);
        for(const {word} of prior)advance(word);
      }
      let local=target;
      const word=[];
      for(const token of solvePermutation(target,table,{partial:true})){
        const macro=pattern.macros[token>>1].word, use=token&1?invert(macro):macro;
        for(const i of use){
          local=mul(local,pattern.turns[i].map);
          const {axis,level,direction}=pattern.turns[i], sign=Math.sign(level);
          const coordinate=axis===1?sign*w:sign*(Math.abs(level)===1?u:v);
          reduceCoordinates(word,{axis,coordinate,direction});
        }
      }
      if(block.provided.some(m=>local[m]!==m))throw Error('Cuboid local plan failed exact symbolic replay.');
      if(u===v&&word.length)earlier.set(coordKey([u,w]),{index,word});
      for(const move of word)all.append(move);
      if(!(index%Math.max(1,Math.round(blocks.length/40))))report('Solving the independent cuboid coordinate orbits…',.2+.25*index/blocks.length);
    });
    report('Verifying every move against the imported cuboid…',.45);
    verifyStableShapeTurns(model,all.finish(),setup.frame,collect,fraction=>
      report('Verifying every move against the imported cuboid…',.45+.54*fraction),normalizedThin);
    report('Exact imported cuboid solution verified.',1);
    return solved();
  }catch(error){
    if(error instanceof Unsupported)return {status:'unsupported',message:error.message};
    if(error instanceof Illegal)return {status:'invalid',message:error.message};
    throw error;
  }
}
