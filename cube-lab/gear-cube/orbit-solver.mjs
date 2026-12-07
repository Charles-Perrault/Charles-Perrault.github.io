import { Cube, faceCoordinates } from '../cube.mjs';
import { action, stabilizer, solvePermutation } from './stabilizer.mjs';

const axes = [0, 1, 2];
const coordinateKey = point => point.join();
const compose = (a,b) => a.map(i=>b[i]);
const identity = size => Uint16Array.from({length:size},(_,i)=>i);
const triple = ([xs,ys,zs]) => xs.flatMap(x=>ys.flatMap(y=>zs.map(z=>[x,y,z])));
const isIdentity = map => map.every((v,i)=>v===i);
const modes = new Map();

// A half turn preserves absolute coordinates and each sticker's normal axis.
// Three home-sign bits identify a cubie within its orbit at every size.
export function trackHalfTurns(size) {
  const last=size-1;
  const signs=direction=>{
    const axis=direction.findIndex(Boolean);
    return Uint8Array.from({length:size},(_,i)=>2*(direction[axis]>0?i:last-i)>last?1<<axis:0);
  };
  const faces=faceCoordinates.map(({normal,row,col})=>{
    const fixed=normal.reduce((bits,v,axis)=>bits|(v>0?1<<axis:0),0);
    const rows=signs(row),columns=signs(col),data=new Uint8Array(size*size);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)data[y*size+x]=fixed|rows[y]|columns[x];
    return data;
  });
  return new Cube(size,faces);
}

function inversePositions(tracker, points) {
  const last=tracker.size-1, slots=new Map(points.map((p,i)=>[coordinateKey(p),i]));
  const result=identity(points.length);
  for(const [slot,p] of points.entries()){
    const face=faceCoordinates.findIndex(({normal})=>axes.some(axis=>
      normal[axis]!==0 && p[axis]===(normal[axis]>0?last:0)));
    const {row,col}=faceCoordinates[face];
    const at=direction=>{const axis=direction.findIndex(Boolean);return direction[axis]>0?p[axis]:last-p[axis];};
    const signs=tracker.stickerAt(face,at(row),at(col));
    const home=p.map((v,axis)=>(signs>>axis&1)?Math.max(v,last-v):Math.min(v,last-v));
    const id=slots.get(coordinateKey(home));
    if(id===undefined)throw new Error('A Gear Cube piece left its half-turn orbit.');
    result[id]=slot;
  }
  return result;
}

function moveMap(points, {axis,level}) {
  const slots=new Map(points.map((p,i)=>[coordinateKey(p),i]));
  return Uint16Array.from(points,p=>p[axis]!==level ? slots.get(coordinateKey(p))
    : slots.get(coordinateKey(p.map((v,i)=>i===axis?v:-v))));
}

function tableFor(maps, lengths, size, base=Array.from({length:size},(_,i)=>i)) {
  const moves=maps.flatMap((map,id)=>action(map,id).map(entry=>{
    entry.word.length=lengths[id];
    return entry;
  }));
  return stabilizer(moves,base);
}

function wordFor(map, table, words, partial=false) {
  return solvePermutation(map,table,{partial}).flatMap(id=>
    id%2 ? words[id>>1].slice().reverse() : words[id>>1]);
}

function conjugates(initial, turns) {
  const result=[], seen=new Set();
  function insert(map,word) {
    const key=coordinateKey(map);
    if(isIdentity(map)||seen.has(key))return;
    seen.add(key);result.push({map,word});
  }
  for(const entry of initial)insert(entry.map,entry.word);
  for(const entry of result)for(const {map,move} of turns){
    insert(compose(compose(map,entry.map),map),[move,...entry.word,move]);
  }
  return result;
}

// Canonicalize a permutation modulo the band-local subgroup. At each
// position, choose the smallest value that still fixes the earlier inputs.
function coset(permutation, table) {
  let result=permutation;
  for(const [index,level] of table.levels.entries()){
    let best=table.base[index];
    for(const point of level.paths.keys())if(result[point]<result[best])best=point;
    result=compose(level.paths.get(best).map,result);
  }
  return result;
}

function bandTables(axis, commonLevels, commonMoves) {
  const points=triple(axes.map(i=>i===axis?[-2,2]:commonLevels)).filter(p=>p.some(v=>Math.abs(v)===1));
  const innerMoves=[-2,2].map(level=>({axis,level}));
  const turns=[...commonMoves,...innerMoves].map(move=>({move,map:moveMap(points,move)}));
  const local=conjugates(turns.slice(-2).map(({map,move})=>({map,word:[move]})),turns);
  const words=local.map(g=>g.word);
  const table=tableFor(local.map(g=>g.map),words.map(w=>w.length),points.length);
  const home=identity(points.length), quotient=[home], classes=new Map([[coordinateKey(home),0]]);
  const destinations=commonMoves.map(()=>[]);
  for(const p of quotient)for(const [i,{map}] of turns.slice(0,commonMoves.length).entries()){
    const representative=coset(compose(p,map),table), key=coordinateKey(representative);
    if(!classes.has(key)){classes.set(key,quotient.length);quotient.push(representative);}
    destinations[i].push(classes.get(key));
  }
  return {points,words,table,quotient,classes,destinations};
}

function centerTables(outerAxis) {
  const points=triple(axes.map(axis=>axis===outerAxis?[-1,1]:[-2,2]));
  const turns=axes.flatMap(axis=>(axis===outerAxis?[-1,1]:[-2,2]).map(level=>{
    const move={axis,level};
    return {move,map:moveMap(points,move)};
  }));
  const [a,b]=axes.filter(axis=>axis!==outerAxis);
  const commutators=[];
  for(const x of turns.filter(g=>g.move.axis===a))for(const y of turns.filter(g=>g.move.axis===b)){
    const pair=compose(x.map,y.map);
    commutators.push({map:compose(pair,pair),word:[x.move,y.move,x.move,y.move]});
  }
  const generators=conjugates(commutators,turns), home=identity(points.length);
  const root={map:home,previous:null};
  const paths=new Map([[coordinateKey(home),root]]);
  for(const previous of paths.values())for(const {map,word} of generators){
    const next=compose(previous.map,map), key=coordinateKey(next);
    if(!paths.has(key))paths.set(key,{map:next,previous,word});
  }
  if(paths.size!==48)throw new Error('Incomplete Gear Cube center commutators.');
  return {points,paths,innerAxes:[a,b]};
}

function setup(odd) {
  if(modes.has(odd))return modes.get(odd);
  const levels=odd?[-1,0,1]:[-1,1];
  const common=axes.flatMap(axis=>levels.map(level=>({axis,level})));
  const core=triple(axes.map(()=>levels)).filter(p=>p.some(v=>Math.abs(v)===1));
  const bands=axes.map(axis=>bandTables(axis,levels,common));
  const base=Array.from({length:core.length},(_,i)=>i), starts=[];
  let size=core.length;
  for(const band of bands){starts.push(size);base.push(size);size+=band.quotient.length;}
  const maps=common.map((move,i)=>Uint16Array.from([
    ...moveMap(core,move), ...bands.flatMap((band,axis)=>band.destinations[i].map(j=>j+starts[axis])),
  ]));
  const table=tableFor(maps,common.map(()=>1),size,base);
  const result={common,core,bands,starts,table,size,centers:axes.map(centerTables)};
  modes.set(odd,result);
  return result;
}

export function solveHalfTurns(tracker) {
  const n=tracker.size,last=n-1,mid=last/2;
  const {common,core,bands,starts,table,size,centers}=setup(n%2!==0);
  const inner=Array.from({length:Math.floor(n/2)-1},(_,i)=>i+1);
  const level=(value,band)=>value===0?mid:value===1?last:value===-1?0:value===2?last-band:band;
  const position=(point,byAxis)=>point.map((v,axis)=>level(v,byAxis[axis]));
  const plan=[];
  function write(word,byAxis,apply=true) {
    for(const move of word){
      const turn={axis:move.axis,layer:level(move.level,byAxis[move.axis]),turns:2};
      plan.push(turn);
      if(apply)tracker.apply(turn);
    }
  }
  const commonState=identity(size);
  commonState.set(inversePositions(tracker,core.map(p=>position(p,[]))));
  if(inner.length)for(const [axis,band] of bands.entries()){
    const byAxis=[];byAxis[axis]=inner[0];
    const current=inversePositions(tracker,band.points.map(p=>position(p,byAxis)));
    const key=coordinateKey(coset(current,band.table)), goal=starts[axis], offset=band.classes.get(key);
    if(offset===undefined)throw new Error('Unknown Gear Cube band invariant.');
    commonState[goal]=goal+offset;commonState[goal+offset]=goal;
  }
  write(wordFor(commonState,table,common.map(move=>[move]),true),[]);
  for(const [axis,band] of bands.entries())for(const index of inner){
    const byAxis=[];byAxis[axis]=index;
    const current=inversePositions(tracker,band.points.map(p=>position(p,byAxis)));
    if(!isIdentity(current))write(wordFor(current,band.table,band.words),byAxis);
  }
  // Every remaining center orbit meets exactly two noncentral inner bands.
  // Corner and edge parity forces an even permutation on both sign orbits.
  // The 48-element local commutator group is exactly that even kernel.
  for(const center of centers)for(const a of inner)for(const b of inner){
    const byAxis=[];byAxis[center.innerAxes[0]]=a;byAxis[center.innerAxes[1]]=b;
    const current=inversePositions(tracker,center.points.map(p=>position(p,byAxis)));
    if(isIdentity(current))continue;
    let path=center.paths.get(coordinateKey(current));
    if(!path)throw new Error('A Gear Cube center violates its edge parity.');
    // These commutators act only on this center block, so later blocks
    // can be read directly from the same snapshot.
    for(;path.previous;path=path.previous)write(path.word.slice().reverse(),byAxis,false);
  }
  return plan;
}
