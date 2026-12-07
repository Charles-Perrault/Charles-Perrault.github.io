import { action, stabilizer, solvePermutation } from '../gear-cube/stabilizer.mjs';

const axes = [0,1,2];
const keyOf = marker => marker.join(',');
const opposite = move => ({...move,direction:-move.direction});
const normCode = (axis,sign) => 2*axis+Number(sign<0);

function transform(marker,{axis,coordinate,direction,factor}) {
  if(marker[axis]!==coordinate)return marker;
  const a=(axis+1)%3,b=(axis+2)%3;
  const next=marker.slice(), normal=marker[3], vector=Math.floor(normal/2);
  next[a]=factor===2?-marker[a]:-direction*marker[b];
  next[b]=factor===2?-marker[b]:direction*marker[a];
  if(normal<6&&vector!==axis){
    const sign=normal%2?-1:1;
    const normalAxis=factor===2?vector:vector===a?b:a;
    next[3]=normCode(normalAxis,sign*(factor===2?-1:vector===a?direction:-direction));
  }
  return next;
}

// With an unchanged parity lattice, a modeled slice turn is a fixed
// permutation of virtual cells, regardless of which cells are occupied.
// Occupancy is encoded by assigning the real pieces their home markers;
// vacant slots never need fake pieces or invented sticker orientations.
export function solvePaddedShape(start, home, options) {
  const {dimensions}=home, parities=dimensions.map(n=>(n-1)%2);
  const markers=[], destinations=[];
  for(const [id,piece] of home.pieces.entries()){
    const target=start.pieces[id], normals=[];
    piece.stickers.forEach((color,i)=>{if(color>=0)normals.push(i);});
    if(!normals.length)normals.push(6);
    for(const normal of normals){
      const destination=normal===6?6:target.stickers.indexOf(piece.stickers[normal]);
      if(destination<0) return null;
      markers.push([...piece.position,normal]);
      destinations.push([...target.position,destination]);
    }
  }
  if (start.pieces.some(({position})=>position.some((value,axis)=>
    Math.abs(value%2)!==parities[axis]))) return null;

  const moves=axes.flatMap(axis=>{
    const width=Math.max(...dimensions.filter((_,j)=>parities[j]===parities[axis]));
    const factor=parities[(axis+1)%3]===parities[(axis+2)%3]?1:2;
    return Array.from({length:width},(_,i)=>({axis,coordinate:2*i-width+1,direction:1,factor}));
  });
  const ids=new Map(markers.map((marker,id)=>[keyOf(marker),id]));
  const baseSize=markers.length;
  for(const marker of markers)for(const move of moves){
    options.check();
    const target=transform(marker,move);
    if(target===marker)continue;
    const key=keyOf(target);
    if(!ids.has(key)){
      if(markers.length>=options.maxEntries/moves.length/4)return null;
      ids.set(key,markers.length);
      markers.push(target);
    }
  }
  const Ids=markers.length<=65536?Uint16Array:Uint32Array;
  const target=Ids.from(markers,(_,id)=>id), seen=new Set();
  for(const [id,marker] of destinations.entries()){
    const slot=ids.get(keyOf(marker));
    if(slot===undefined||seen.has(slot))return null;
    target[id]=slot;
    seen.add(slot);
  }
  const generate=move=>Ids.from(markers,marker=>ids.get(keyOf(transform(marker,move))));
  const generators=moves.flatMap((move,id)=>action(generate(move),id)).filter(
    generator=>generator.map.some((slot,id)=>slot!==id));
  if(!generators.length)return null;
  const magnitude= ([x,y,z]) => [Math.abs(x),Math.abs(y),Math.abs(z)].sort((a,b)=>b-a);
  const ranks=markers.map(m=>magnitude(m));
  const base=Array.from({length:baseSize},(_,i)=>i).sort((a,b)=>{
    for (let i=0;i<3;i++) if(ranks[a][i]!==ranks[b][i]) return ranks[b][i]-ranks[a][i];
    return a-b;
  });
  // Seed the same legal group with geometrically local commutators.
  // A shorter transversal here prevents explosive return words later.
  const original=generators.filter(g=>!(g.word.move&1));
  const seenMaps=new Set();
  const maxSeeds=Math.max(generators.length,Math.min(1000,Math.floor(options.maxEntries/markers.length/16)));
  function record(map,parts) {
    if(map.every((value,i)=>value===i))return;
    const key=map.join(',');
    if(seenMaps.has(key))return;
    seenMaps.add(key);
    const backward=map.slice();map.forEach((value,i)=>backward[value]=i);
    generators.push({map,backward,word:{parts,length:parts.length}});
  }
  const reverse=word=>({...word,move:word.move^1});
  pairs: for(const [i,a] of original.entries())for(const b of original.slice(i+1)){
    if(generators.length>=maxSeeds) break pairs;
    options.check();
    if(moves[a.word.move>>1].axis===moves[b.word.move>>1].axis)continue;
    const map=a.map.map(p=>b.backward[a.backward[b.map[p]]]);
    record(map,[a.word,b.word,reverse(a.word),reverse(b.word)]);
  }
  const commutators=generators.slice().filter(g=>g.word.length===4);
  nested: for(const a of commutators)for(const b of original){
    if(generators.length>=maxSeeds) break nested;
    options.check();
    const map=a.map.map(p=>b.backward[a.backward[b.map[p]]]);
    if(map.reduce((n,v,i)=>n+Number(v!==i),0)>18) continue;
    record(map,[...a.word.parts,b.word,...a.word.parts.toReversed().map(reverse),reverse(b.word)]);
  }
  options.report('Placing cuboid pieces on their padded-lattice orbits…');
  const group=stabilizer(generators,base,options);
  const word=solvePermutation(target,group,{...options,partial:true});

  // Virtual parallel cuts commute: collect each coordinate's net turns
  // before mapping back to the real model's dynamically indexed slices.
  const runs=[];
  for(const id of word){
    const move=id%2?opposite(moves[id>>1]):moves[id>>1];
    if(runs.at(-1)?.axis!==move.axis)runs.push({axis:move.axis,cut:new Map()});
    const cut=runs.at(-1).cut;
    const count=((cut.get(move.coordinate)?.count??0)+move.direction*move.factor+4)%4;
    if(count)cut.set(move.coordinate,{move,count});
    else cut.delete(move.coordinate);
    if(!cut.size)runs.pop();
  }
  const compact=runs.flatMap(({cut})=>[...cut.values()].map(({move,count})=>({
    ...move,factor:count===2?2:1,direction:count===3?-1:1,
  })));
  const draft=Object.assign(Object.create(Object.getPrototypeOf(start)),start), plan=[];
  for(const move of compact){
    options.check();
    const levels=draft.levels(move.axis), layer=levels.indexOf(move.coordinate);
    if(layer<0)continue; // an empty virtual slice has no effect.
    const factor=draft.factor(move.axis,levels);
    if(move.factor%factor)return null; // portable only on the certified lattice.
    const turn={axis:move.axis,layer,direction:move.direction};
    for(let i=0;i<move.factor/factor;i++){
      if(!draft.turn(turn))return null;
      plan.push(turn);
    }
  }
  return draft.solved?plan:null;
}
