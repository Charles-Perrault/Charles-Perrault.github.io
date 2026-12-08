import ThreeByThree from '../vendor/cubejs/solve.mjs';
import { home, slots, diskPolygons, turn, apply, solved, reverse, alignFor, layerMove, discMove, faceNames } from './model.mjs';
const length=6*slots;
const identity=Uint8Array.from({length},(_,i)=>i);
const labeled=()=>({...home(),disks:identity});
const permutation=word=>apply(labeled(),word).disks;
const invert=p=>p.map((_,i)=>p.indexOf(i));
const compose=(a,b)=>b.map(i=>a[i]);
const comm=(a,b)=>[...a,...b,...reverse(a),...reverse(b)];
const rotateDisc=(face,d=1)=>Array.from({length:4},()=>discMove(face,d));
const normalizedLayer=(f,d=1)=>{
  const enter=alignFor(home(),f);
  return [...enter,layerMove(f,d),...reverse(enter)];
};
const moveWords=Array.from({length:6},(_,f)=>[rotateDisc(f),rotateDisc(f,-1),normalizedLayer(f),normalizedLayer(f,-1)]).flat();
const base=moveWords.map(word=>({word,pull:permutation(word)}));
const diskWords=base.filter((_,i)=>i%4<2);
const layers=base.filter((_,i)=>i%4>=2);
// Independent disc turns commute until a core slice turns. Compress
// each maximal disc block, removing full disc revolutions as well.
export function simplify(word){
  const out=[], d=new Int16Array(6);
  const flush=()=>{
    for(let f=0;f<6;f++){
      let n=((d[f]%20)+20)%20;if(n>10)n-=20;
      for(let i=0;i<Math.abs(n);i++)out.push(discMove(f,Math.sign(n)));
    }
    d.fill(0);
  };
  for(const m of word){if(m.kind==='disc')d[m.face]+=m.direction;else{flush();out.push(m);}}
  flush();
  return out;
}
const support = p=>Array.from(p.keys()).filter(i=>p[i]!==i);
export const orbits=[1,2].map(bits=>Array.from(identity).filter(i=>diskPolygons[0][i%slots].mask.toString(2).split('1').length-1===bits));
const conjugate=(a,b)=>[...a,...b,...reverse(a)];

export function inspectSeeds(){
  const d=diskWords, candidates=[];
  for(const t of layers)for(const a of d)for(const b of d){
    const word=comm(a.word,conjugate(t.word,b.word));
    const pull=permutation(word), touched=support(pull);
    if(touched.length) candidates.push({ word,pull,touched });
  }
  return candidates;
}

// A commutator of a disc cycle and a neighboring disc cycle transported
// across a layer turn is a 3-cycle on one orbit times two transpositions on
// the other. Its square isolates the former; its cube isolates the latter.
function pureSeeds(){
  const candidates=inspectSeeds();
  const singles=[], doubles=[];
  const unique=new Set();
  const save=(out,word)=>{
    word=simplify(word);
    const pull=permutation(word), key=pull.join();
    if(unique.has(key))return;
    unique.add(key);
    out.push({word,pull,touched:support(pull)});
  };
  for(const {word,touched} of candidates){
    if(touched.length!==7)continue;
    save(singles,[...word,...word]);
    save(doubles,[...word,...word,...word]);
  }
  // Pair two double transpositions with one shared point. Their
  // commutator is a single 3-cycle, with all other pieces unchanged.
  const triples=[];
  for(const a of doubles)for(const b of diskWords){
    if(a.touched.filter(i=>b.pull[i]!==i).length!==1)continue;
    save(triples,comm(a.word,b.word));
  }
  singles.sort((a,b)=>a.word.length-b.word.length);
  triples.sort((a,b)=>a.word.length-b.word.length);
  if(!singles.length||!triples.length)throw new Error('Missing Pentacle pure 3-cycle');
  return [singles,triples];
}
let cached;
export function buildCycleCatalog(){
  if(cached)return cached;
  const catalog=pureSeeds().map((seeds,kind)=>{
    const orbit=orbits[kind], n=orbit.length, loc=new Map(orbit.map((p,i)=>[p,i]));
    const encode=(a,b,c)=>(a*n+b)*n+c;
    const trans=base.map(m=>invert(m.pull)).map(p=>orbit.map(i=>loc.get(p[i])));
    const parent=new Int32Array(n**3).fill(-1),via=new Int16Array(n**3);
    const q=[];
    const add=(key, prev,t)=>{if(parent[key]!==-1)return;parent[key]=prev;via[key]=t;q.push(key);};
    const expanded=seeds.flatMap(({word,pull})=>[{word,push:invert(pull)},{word:reverse(word),push:pull}]);
    expanded.forEach(({push},i)=>{
      const pts=support(push);
      if(pts.length!==3||pts.some(p=>!loc.has(p)))throw new Error('Cycle not pure');
      pts.forEach(p=>add(encode(loc.get(p),loc.get(push[p]),loc.get(push[push[p]])),-2,i));
    });
    for(let i=0;i<q.length;i++){
      const key=q[i],a=Math.floor(key/n**2),b=Math.floor(key/n)%n,c=key%n;
      trans.forEach((t,j)=>add(encode(t[a],t[b],t[c]),key,j));
    }
    if(q.length!==n*(n-1)*(n-2))throw new Error(`Only ${q.length} triples covered in orbit ${kind}.`);
    return {count:q.length, seek(a,b,c){
      let k=encode(loc.get(a),loc.get(b),loc.get(c));
      const moves=[];
      while(parent[k]>=0){moves.push(via[k]);k=parent[k];}
      if(parent[k]!==-2)throw new Error('No Pentacle cycle');
      return [...moves.flatMap(j=>reverse(base[j].word)),...expanded[via[k]].word,...moves.reverse().flatMap(j=>base[j].word)];
    }};
  });
  return cached=catalog;
}
const parity = p=>{
  let odd=0;
  for(let i=0;i<p.length;i++)for(let j=0;j<i;j++)odd^=Number(p[j]>p[i]);
  return odd;
};
function goalLabels(colors,orbit){
  const buckets=Array.from({length:6},()=>[]);
  for(const slot of orbit)if(colors[slot]!==Math.floor(slot/slots))buckets[Math.floor(slot/slots)].push(slot);
  const target=identity.slice();
  for(const slot of orbit){
    if(colors[slot]===Math.floor(slot/slots))continue;
    const id=buckets[colors[slot]]?.shift();
    if(id===undefined)throw new Error('Incorrect color counts in a Pentacle disc orbit');
    target[slot]=id;
  }
  if(parity(orbit.map(i=>target[i]))){
    const a=orbit[0],b=orbit.find(i=>i!==a&&colors[i]===colors[a]);
    [target[a],target[b]]=[target[b],target[a]];
  }
  return target;
}
export function validate(snapshot){
  const obj = typeof snapshot==='string' ? JSON.parse(snapshot) : snapshot;
  if(!obj || obj.core?.length!==54 || obj.disks?.length!==length || obj.phase?.length!==6)throw new Error('Invalid Pentacle snapshot dimensions.');
  if(new Set(obj.core).size!==54 || [...obj.core].some(x=>!Number.isInteger(x)||x<0||x>=54)||
     [...obj.disks].some(x=>!Number.isInteger(x)||x<0||x>5)||[...obj.phase].some(x=>!Number.isInteger(x)||x<0||x>3))
     throw new Error('Invalid Pentacle sticker or disc phase.');
  for(const o of orbits)for(let f=0;f<6;f++) if(o.filter(i=>obj.disks[i]===f).length!==5) throw new Error('Incorrect disc color counts.');
  for(let f=0;f<6;f++)if(obj.disks[f*slots]!==f || Math.floor(obj.core[9*f+4]/9)!==f)throw new Error('A fixed face center has moved.');
  const colors=coreText(obj), cubies=ThreeByThree.fromString(colors);
  if(cubies.asString()!==colors || new Set(cubies.cp).size!==8 || new Set(cubies.ep).size!==12 ||
     cubies.co.reduce((a,b)=>a+b,0)%3 || cubies.eo.reduce((a,b)=>a+b,0)%2 ||
     parity(cubies.cp)!==parity(cubies.ep)) throw new Error('The 3×3 core cannot be reached by legal moves.');
  return {core:Uint8Array.from(obj.core),disks:Uint8Array.from(obj.disks),phase:Uint8Array.from(obj.phase)};
}
const coreText=s=>Array.from(s.core,x=>faceNames[Math.floor(x/9)]).join('');
const coreHome=coreText(home());
let ready=false;
export function solve(snapshot,onProgress=()=>{}){
  let state=validate(snapshot);
  if(solved(state))return [];
  const plan=[];
  const add=word=>{state=apply(state,word);plan.push(...word);};
  onProgress('Aligning discs');
  for(let face=0;face<6;face++){
    let phase=state.phase[face];
    if(phase>2)phase-=4;
    add(Array.from({length:Math.abs(phase)},()=>discMove(face,-Math.sign(phase))));
  }
  if(coreText(state)!==coreHome){
    onProgress('Solving the 3×3 core');
    if(!ready){ThreeByThree.initSolver();ready=true;}
    const word=ThreeByThree.fromString(coreText(state)).solve();
    for(const token of word.trim().split(/\s+/)){
      const face=faceNames.indexOf(token[0]);
      if(face<0)throw new Error('The 3×3 core did not return a solution.');
      const q=normalizedLayer(face,token.endsWith("'")?-1:1);
      add(q);
      if(token.endsWith('2'))add(q);
    }
    if(coreText(state)!==coreHome)throw new Error('The 3×3 core did not solve.');
  }
  onProgress('Routing the star fragments');
  const tables=buildCycleCatalog();
  for(const [k,orbit] of orbits.entries()){
    const p=goalLabels(state.disks,orbit);
    for(;;){
      const wrong=orbit.filter(i=>p[i]!==i);
      if(!wrong.length)break;
      if(wrong.length<3)throw new Error('Unexpected odd Pentacle disc permutation.');
      const [target]=wrong, source=wrong.find(i=>p[i]===target);
      const third=wrong.find(i=>i!==target&&i!==source);
      add(tables[k].seek(source,target,third));
      [p[target],p[third],p[source]]=[p[source],p[target],p[third]];
    }
  }
  const simplified=simplify(plan);
  if(!solved(state)||!solved(apply(validate(snapshot),simplified)))throw new Error('Pentacle solution failed replay verification.');
  return simplified;
}
