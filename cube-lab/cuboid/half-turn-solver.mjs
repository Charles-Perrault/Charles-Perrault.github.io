import { faces } from './model.mjs?v=5';
import { action, stabilizer, solvePermutation } from '../gear-cube/stabilizer.mjs';

// For rectangular cross-sections all moves are half turns. Absolute
// coordinates never change. As in the Gear Cube half-turn solver, solve
// the corners/common middle slices first, then bands, then center orbits.
// Unlike a cube, each axis can have its own length, parity and band count.
const axes = [0, 1, 2];
const coordinateKey = point => point.join();
const compose = (a,b) => a.map(i=>b[i]);
const identity = size => Uint16Array.from({length:size},(_,i)=>i);
const triple = ([xs,ys,zs]) => xs.flatMap(x=>ys.flatMap(y=>zs.map(z=>[x,y,z])));
const isIdentity = map => map.every((v,i)=>v===i);
const modes = new Map();

function inversePositions(model, points, offsets) {
  const { dimensions } = model;
  const slots = new Map(points.map((p,i)=>[coordinateKey(p),i]));
  const result = identity(points.length), seen = new Uint8Array(points.length);
  for (const [slot,p] of points.entries()) {
    const face = faces.findIndex(({axis,sign})=>p[axis]===(sign>0?dimensions[axis]-1:0));
    const {axis,sign,u,v}=faces[face], width=dimensions[u];
    const index=p[v]*width+p[u];
    // A half turn preserves each sticker's normal axis, so its identity
    // must come from one of the two faces normal to this same axis.
    const id=model.identities[face][index], first=offsets[2*axis], area=width*dimensions[v];
    const local=id-first;
    if (local<0||local>=2*area) throw new Error('A cuboid sticker left its half-turn orbit.');
    const home=[];
    home[axis]=local<area?dimensions[axis]-1:0;
    home[u]=(local%area)%width;
    home[v]=Math.floor((local%area)/width);
    const from=slots.get(coordinateKey(home));
    if (from===undefined||seen[from]) throw new Error('A cuboid piece left its half-turn orbit.');
    seen[from]=1;
    result[from]=slot;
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
  const points=triple(commonLevels.map((levels,i)=>i===axis?[-2,2]:levels)).filter(p=>p.some(v=>Math.abs(v)===1));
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

function setup(dimensions) {
  const key=dimensions.map(n=>[n%2,n>=4].map(Number).join('')).join('');
  if(modes.has(key))return modes.get(key);
  const levels=dimensions.map(n=>n%2?[-1,0,1]:[-1,1]);
  const common=axes.flatMap(axis=>levels[axis].map(level=>({axis,level})));
  const core=triple(levels).filter(p=>p.some(v=>Math.abs(v)===1));
  const bands=axes.filter(axis=>dimensions[axis]>=4).map(axis=>({axis,...bandTables(axis,levels,common)}));
  const base=Array.from({length:core.length},(_,i)=>i), starts=[];
  let size=core.length;
  for(const band of bands){starts.push(size);base.push(size);size+=band.quotient.length;}
  const maps=common.map((move,i)=>Uint16Array.from([
    ...moveMap(core,move), ...bands.flatMap((band,axis)=>band.destinations[i].map(j=>j+starts[axis])),
  ]));
  const table=tableFor(maps,common.map(()=>1),size,base);
  const result={common,core,bands,starts,table,size,centers:axes.map(centerTables)};
  modes.set(key,result);
  return result;
}

export function solveHalfTurnCuboid(start, report = () => {}) {
  report('Preparing rectangular orbit tables...');
  const tracker=Object.assign(Object.create(Object.getPrototypeOf(start)),start,{
    sides:start.sides.map(side=>side.slice()),
    identities:start.identities.map(side=>side.slice()),
  });
  const dimensions=tracker.dimensions, last=dimensions.map(n=>n-1);
  const {common,core,bands,starts,table,size,centers}=setup(dimensions);
  const inner=dimensions.map(n=>Array.from({length:Math.floor(n/2)-1},(_,i)=>i+1));
  const total = 1 + bands.reduce((sum, band) => sum + inner[band.axis].length, 0)
    + centers.reduce((sum, center) => sum + inner[center.innerAxes[0]].length * inner[center.innerAxes[1]].length, 0);
  let processed = 0, previousPercent = -1;
  const progress = () => {
    const fraction = processed++ / total, percent = Math.floor(fraction * 100);
    if (percent !== previousPercent) report('Solving rectangular orbits', fraction);
    previousPercent = percent;
  };
  progress();
  const offsets=[];
  let offset=0;
  for(const face of tracker.identities){offsets.push(offset);offset+=face.length;}
  const level=(axis,value,band)=>value===0?last[axis]/2:value===1?last[axis]:value===-1?0:value===2?last[axis]-band:band;
  const position=(point,byAxis)=>point.map((v,axis)=>level(axis,v,byAxis[axis]));
  const current=(points,byAxis)=>inversePositions(tracker,points.map(p=>position(p,byAxis)),offsets);
  const plan=[];
  function write(word,byAxis,apply=true) {
    for(const move of word){
      const turn={axis:move.axis,layer:level(move.axis,move.level,byAxis[move.axis]),direction:1};
      plan.push(turn);
      if(apply)tracker.turn(turn);
    }
  }
  const commonState=identity(size);
  commonState.set(current(core,[]));
  for(const [i,band] of bands.entries()){
    const byAxis=[];byAxis[band.axis]=inner[band.axis][0];
    const key=coordinateKey(coset(current(band.points,byAxis),band.table)), goal=starts[i], offset=band.classes.get(key);
    if(offset===undefined)throw new Error('Unknown cuboid band invariant.');
    commonState[goal]=goal+offset;commonState[goal+offset]=goal;
  }
  write(wordFor(commonState,table,common.map(move=>[move]),true),[]);
  progress();
  for(const band of bands)for(const index of inner[band.axis]){
    const byAxis=[];byAxis[band.axis]=index;
    const map=current(band.points,byAxis);
    if(!isIdentity(map))write(wordFor(map,band.table,band.words),byAxis);
    progress();
  }
  // Every remaining center orbit meets exactly two noncentral inner bands.
  // Corner and edge parity forces an even permutation on both sign orbits.
  // The 48-element local commutator group is exactly that even kernel.
  for(const center of centers)for(const a of inner[center.innerAxes[0]])for(const b of inner[center.innerAxes[1]]){
    const byAxis=[];byAxis[center.innerAxes[0]]=a;byAxis[center.innerAxes[1]]=b;
    const map=current(center.points,byAxis);
    if(isIdentity(map)){ progress(); continue; }
    let path=center.paths.get(coordinateKey(map));
    if(!path)throw new Error('A cuboid center violates its edge parity.');
    // These commutators act only on this center block, so later blocks
    // can be read directly from the same snapshot.
    for(;path.previous;path=path.previous)write(path.word.slice().reverse(),byAxis,false);
    progress();
  }
  return plan;
}
