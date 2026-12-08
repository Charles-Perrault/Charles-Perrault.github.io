import { Cube } from './cube.mjs?v=14';
import { compactWeightedPlan } from './weighted-turns.mjs?v=ccm-1';

// Independent physical permutation certificate on the compressed coordinate
// grid. One byte plane at a time works with the simulator's Uint8 stickers.
function exactPermutation(n, word) {
 const area = n * n, length = 6 * area;
 const out = new Uint32Array(length);
 for (let byte = 0; 2 ** (8 * byte) < length; byte++) {
  const cube = new Cube(n, Array.from({ length: 6 }, (_, face) =>
    Uint8Array.from({ length: area }, (_, i) => ((face * area + i) >>> (8 * byte)) & 255)));
  for (const move of word) cube.apply(move);
  for (let face = 0; face < 6; face++) for (let i = 0; i < area; i++) {
   out[face * area + i] |= cube.faces[face][i] << (8 * byte);
  }
 }
 return out;
}
function inv(w){return w.slice().reverse().map(m=>({...m,turns:-m.turns}));}
function same(a,b){return a.axis===b.axis&&a.layer===b.layer&&a.turns===b.turns;}
const outer=(m,n)=>m.layer===0||m.layer===n-1;
const FACE=[['L','R'],['D','U'],['B','F']];
const FACE_NAMES='URFDLB';
function literal(a,s,b){return [a,s,b,{...s,turns:-s.turns},{...a,turns:-a.turns},s,{...b,turns:-b.turns},{...s,turns:-s.turns}];}

function classify(op,n){
 const {word,cycle}=op;
 if(word.length===1&&outer(word[0],n)&&word[0].layer===(word[0].endLayer??word[0].layer)){
  const m=word[0], f=FACE_NAMES.indexOf(FACE[m.axis][Number(m.layer!==0)]);
  return {type:'face',face:f,op};
 }
 if(!cycle||cycle.length!==3||word.length!==8||word.some(m=>(m.endLayer??m.layer)!==m.layer))return {type:'barrier',op};
 for(const reverse of [false,true]){
  const w=reverse?inv(word):word;
  const [a,s,b]=w;
  if(outer(a,n)||outer(b,n)||!outer(s,n)||a.axis!==b.axis||s.axis===a.axis||a.layer===b.layer||
   ![a,s,b].every(m=>Math.abs(m.turns)===1)|| !literal(a,s,b).every((m,i)=>same(m,w[i])))continue;
  return {type:'cycle',op,a,s,b,reverse,faceSet:new Set(cycle.map(i=>Math.floor(i/n**2))),
   signature:[a.axis,s.axis,s.layer,s.turns,a.turns,b.turns,Number(reverse)].join(':')};
 }
 return {type:'barrier',op};
}

function nativeRectangle(family,rows,cols){
 const {a,s,b,reverse}=family;
 const aa=rows.map(layer=>({...a,layer})),bb=cols.map(layer=>({...b,layer}));
 const word=[...aa,s,...bb,{...s,turns:-s.turns},...inv(aa),s,...inv(bb),{...s,turns:-s.turns}];
 return reverse?inv(word):word;
}

const verifyCache=new Map();
function verifyNative(n,family,rows,cols,original,word){
 const used=new Set([0,n-1,...rows,...cols]);
 for(const x of [...used])used.add(n-1-x);
 // A turn can only test named layers or their reflections, and otherwise
 // permutes/reflects coordinate variables. Three fresh pairs plus the
 // fixed midpoint realize every distinct-variable/reflection case.
 let added=0;
 for(let t=1;t<n-1-t&&added<3;t++)if(!used.has(t)){used.add(t);used.add(n-1-t);added++;}
 if(n%2)used.add((n-1)/2);
 const mapping=new Map([...used].sort((a,b)=>a-b).map((v,i)=>[v,i]));
 const rename=seq=>seq.map(m=>({axis:m.axis,layer:mapping.get(m.layer),turns:m.turns}));
 const canonicalWord=rename(word);
 // Each candidate has disjoint supports. Its serial certificate can be
 // canonicalized by layer order instead of depending on ready-set age.
 const canonicalOriginal=rename(original.slice().sort((a,b)=>a.a.layer-b.a.layer||a.b.layer-b.b.layer).flatMap(i=>i.op.word));
 const key=[mapping.size,...canonicalWord.flatMap(m=>[m.axis,m.layer,m.turns]),'s',
  ...canonicalOriginal.flatMap(m=>[m.axis,m.layer,m.turns])].join(',');
 if(verifyCache.has(key))return verifyCache.get(key);
 const a=exactPermutation(mapping.size,canonicalWord),b=exactPermutation(mapping.size,canonicalOriginal);
 const ok=a.every((x,i)=>x===b[i]);
 if(verifyCache.size>=4096)verifyCache.clear();
 verifyCache.set(key,ok);
 return ok;
}

function conflicts(a,b){
 if(a.type==='face'&&b.type==='face')return true;
 if(a.type==='face')return b.faceSet.has(a.face);
 if(b.type==='face')return a.faceSet.has(b.face);
 return a.op.cycle.some(id=>b.op.cycle.includes(id));
}

function candidates(ready){
 const all=[],seen=new Set();
 const groups=new Map();
 for(const x of ready)if(x.type==='cycle'){
  const group=groups.get(x.signature)??[];
  group.push(x);groups.set(x.signature,group);
 }
 for(const group of groups.values()){
  if(group.length<2)continue;
  const aMap=new Map(),bMap=new Map();
  for(const x of group){
   const a=aMap.get(x.a.layer)??new Map(),b=bMap.get(x.b.layer)??new Map();
   a.set(x.b.layer,x);b.set(x.a.layer,x);aMap.set(x.a.layer,a);bMap.set(x.b.layer,b);
  }
  const add=(rows,cols)=>{
   if(rows.length*cols.length<2||rows.some(a=>cols.includes(a)))return;
   const nodes=rows.flatMap(a=>cols.map(b=>aMap.get(a)?.get(b)));
   if(nodes.some(item=>!item))return;
   const mask=nodes.map(x=>x.id).sort((a,b)=>a-b).join(',');
   if(seen.has(mask))return;
   seen.add(mask);
   const physical=new Set(nodes.flatMap(x=>x.op.cycle));
   if(physical.size!==3*nodes.length)return;
   rows.sort((a,b)=>a-b);cols.sort((a,b)=>a-b);
   const word=nativeRectangle(nodes[0],rows,cols);
   all.push({nodes,rows,cols,word,nominal:8*nodes.length-word.length});
  };
  for(const [a,left] of aMap)add([a],[...left.keys()]);
  for(const [b,right] of bMap)add([...right.keys()],[b]);
  const buckets=new Map();
  for(const [b,right] of bMap){
   const rows=[...right.keys()].sort((a,b)=>a-b);
   const key=rows.join(',');
   const bucket=buckets.get(key)??{rows,cols:[]};
   bucket.cols.push(b);buckets.set(key,bucket);
  }
  for(const {rows,cols} of buckets.values())if(rows.length>1&&cols.length>1)add(rows,cols);
  // Keep exact intersections of two rows even when additional ready rows
  // differ between those columns.
  const rowEntries=[...aMap.entries()];
  for(const [a,left] of rowEntries)for(const [b,right] of rowEntries)if(a<b){
   const cols=[...left.keys()].filter(x=>right.has(x));
   if(cols.length>1)add([a,b],cols);
  }
 }
 return all;
}

const flat=ops=>ops.flatMap(x=>x.op.word);
const firstOf=ready=>ready.reduce((a,b)=>a.id<b.id?a:b);
const order=(a,b)=>b.nominal-a.nominal||b.nodes.length-a.nodes.length||
 Math.min(...a.nodes.map(x=>x.id))-Math.min(...b.nodes.map(x=>x.id));
function count(n,word){
 let total=0;
 compactWeightedPlan(word,n,{append(m){total+=(m.endLayer??m.layer)-m.layer+1;}});
 return total;
}
function shortlist(n,choices,limit) {
 choices=choices.slice();
 choices.sort(order);
 const out=[];
 for(const option of choices){
   if(verifyNative(n,option.nodes[0],option.rows,option.cols,option.nodes,option.word))out.push(option);
   if(out.length>=limit)break;
 }
 return out;
}

// Price a decision by immediate nominal saving plus the normalized next
// ready rectangle's saving. This is the fixed deterministic CCM ranking.
function successorScore(n, ready, allCurrent, first, prior, option) {
 const {nodes,word,nominal}=option??{nodes:[first],word:first.op.word,nominal:0};
 const releases=new Map();
 for(const node of nodes)for(const target of node.next)releases.set(target,(releases.get(target)??0)+1);
 const released=[...releases].flatMap(([target,hit])=>target.count===hit?[target]:[]);
 const changed=new Set([...nodes,...released].filter(x=>x.type==='cycle').map(x=>x.signature));
 const updated=ready.filter(x=>!nodes.includes(x)).concat(released);
 if(!updated.length)return nominal/30;
 const retained=allCurrent.filter(x=>!changed.has(x.nodes[0].signature));
 const altered=candidates(updated.filter(x=>changed.has(x.signature)));
 const next=retained.concat(altered).sort(order)[0];
 if(!next)return nominal/30;
 const context=[...prior.slice(-6),...word].slice(-10);
 const original=next.nodes.reduce((sum,x)=>sum+x.op.word.length,0);
 const normalized=count(n,[...context,...next.word])-count(n,context);
 return nominal/30+(original-normalized)/30;
}

// Only a window of center operations is retained. Non-verified macros and
// phase changes are barriers. Overlapping cycles and face turns touching
// a cycle's face create dependency edges, preserving serial semantics.
export function createCenterScheduler(n, onOutput) {
 const window=256, decisionEvery=8, decisionsPerWindow=10, candidateBudget=4;
 let block=[], trailing=[];
 const commit=word=>{
  for(const move of word)onOutput(move);
  trailing=trailing.concat(word).slice(-12);
 };
 function process(segment){
  if(segment.length<2){commit(flat(segment));return;}
  segment.forEach((node,i)=>{node.id=i;node.count=0;node.next=[];});
  for(let j=0;j<segment.length;j++)for(let i=0;i<j;i++)if(conflicts(segment[i],segment[j])){
   segment[j].count++;segment[i].next.push(segment[j]);
  }
  let ready=segment.filter(x=>x.count===0), out=[], batched=false;
  let considered=0, until=0;
  const context=trailing, future=segment.at(-1).future??[];
  while(ready.length){
   const first=firstOf(ready), eligible=considered<decisionsPerWindow&&until<=0;
   const allCurrent=candidates(ready);
   const selected=shortlist(n,allCurrent,eligible?candidateBudget:1);
   until--;
   let chosen=selected[0];
   if(eligible&&selected.length){
    considered++;until=decisionEvery;
    const alternatives=[...selected,null];
    const ranks=alternatives.map(option=>successorScore(n,ready,allCurrent,first,out.length?out:context,option));
    chosen=alternatives[ranks.indexOf(Math.max(...ranks))];
   }
   const nodes=chosen?.nodes??[first];
   ready=ready.filter(x=>!nodes.includes(x));
   for(const node of nodes)for(const target of node.next)if(--target.count===0)ready.push(target);
   out.push(...(chosen?.word??first.op.word));
   batched||=Boolean(chosen);
  }
  const base=flat(segment);
  const profitable=batched&&count(n,[...context,...out,...future])<count(n,[...context,...base,...future]);
  commit(profitable?out:base);
 }
 function accept(operation, future){
  const x=classify(operation,n);
  if(x.type==='barrier'||block.length&&block[0].op.phase!==operation.phase){
   process(block);block=[];
   if(x.type==='barrier'){commit(operation.word);return;}
  }
  block.push(x);
  if(block.length>=window){
   x.future=future.flatMap(o=>o.word).slice(0,12);
   process(block);block=[];
  }
 }
 const queued=[];
 let finished=false;
 function push(operation) {
   if(finished)throw Error('The center trace stream already finished.');
   queued.push(operation);
   if(queued.length===4){const next=queued.shift();accept(next,queued);}
 }
 function finish(){
   if(finished)throw Error('The center trace stream already finished.');
   finished=true;
   while(queued.length){const next=queued.shift();accept(next,queued);}
   process(block);block=[];
 }
 return {push,finish};
}
