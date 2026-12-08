// Compact Schreier stabilizer for transforms that move an entire home slot
// and left-multiply its rigid frame. The identity-frame base points
// determine the whole permutation; there's no need to carry thousands of
// oriented positions in each generator.
const empty={length:0};
const reverse=word=>word.length?(word.inverse??{inverse:word,length:word.length}):word;
const total=(a,b)=>Math.min(Number.MAX_SAFE_INTEGER,a+b);
function join(...word){
 const parts=word.filter(w=>w.length);
 return parts.length>1?{parts,length:parts.reduce((n,w)=>total(n,w.length),0)}:parts[0]??empty;
}
export function group(M,generators,report=()=>{},{ordering="direct",extra=0}={}){
 const n=M.pieces.length, identity={slots:Uint16Array.from({length:n},(_,i)=>i),delta:new Uint16Array(n),word:empty};
 const at=(slot,pose)=>pose*n+slot;
 const base=Array.from({length:n},(_,i)=>i);
 if(ordering==='reverse')base.reverse();
 else if(ordering==='small'||ordering==='large'){
   const orbits=base.map(()=>new Set());
   for(const g of generators)for(const i of base)orbits[i].add(at(g.slots[i],g.delta[i]));
   const direction=ordering==='small'?1:-1;
   base.sort((a,b)=>direction*(orbits[a].size-orbits[b].size));
 }
 const mapPoint=(motion,encoded)=>{
  const slot=encoded%n, pose=Math.floor(encoded/n);
  return at(motion.slots[slot],M.compose(motion.delta[slot],pose));
 };
 function compose(before,after){
  const combined={slots:new Uint16Array(n),delta:new Uint16Array(n),word:join(before.word,after.word)};
  for(let i=0;i<n;i++){
   const via=before.slots[i];
   combined.slots[i]=after.slots[via];
   combined.delta[i]=M.compose(after.delta[via],before.delta[i]);
  }
  return combined;
 }
 function invert(position){
  const inv={slots:new Uint16Array(n),delta:new Uint16Array(n),word:reverse(position.word)};
  for(let i=0;i<n;i++){
    inv.slots[position.slots[i]]=i;
    inv.delta[position.slots[i]]=M.inverse(position.delta[i]);
  }
  return inv;
 }
 const levels=[],basis=Array.from({length:n},()=>[]);
 function transversal(start,gs){
  const paths=new Map([[start,{path:identity,back:identity}]]),queue=new Set([start]);
  while(queue.size){
   let current,min=Infinity;
   for(const point of queue){
    const length=paths.get(point).path.word.length;
    if(length<min){min=length;current=point;}
   }
   queue.delete(current);
   const {path}=paths.get(current);
   for(const action of gs){
    const dest=mapPoint(action,current);
    if((paths.get(dest)?.path.word.length??Infinity)<=total(min,action.word.length))continue;
    const next=compose(path,action);
    paths.set(dest,{path:next,back:invert(next)});
    queue.add(dest);
   }
  }
  return paths;
 }
 function rebuild(end){
  const gs=[];
  for(let i=n-1;i>=0;i--){
   gs.push(...basis[i]);
   if(i<=end)levels[i]={gs:gs.slice(),paths:transversal(base[i],gs)};
  }
 }
 function sift(initial,start){
  const sequence=initial.slice();
  for(let i=start;i<n;i++){
   let dest=base[i];
   for(const motion of sequence)dest=mapPoint(motion,dest);
   if(dest===base[i])continue;
   const trail=levels[i].paths.get(dest);
   if(!trail)return {fail:i,sequence};
   sequence.push(trail.back);
  }
  return {fail:-1,sequence};
 }
 let accepted=0;
 function add(residue,at){
  const fixed=residue.reduce(compose);
  basis[at].push(fixed,invert(fixed));
  rebuild(at);
 }
 function close(start){
  for(let i=start;i>=0;i--){
   const {gs,paths}=levels[i];
   outer:for(const [dest,{path}] of paths)for(const action of gs){
    const endpoint=paths.get(mapPoint(action,dest));
    if(path===identity&&endpoint.path===action)continue;
    const {fail,sequence}=sift([path,action,endpoint.back],i+1);
    if(fail!==-1){add(sequence,fail);i=fail+1;break outer;}
   }
  }
 }
 if(extra>0){
   const seen=base.map(()=>new Set());
   for(const g of generators){
     const i=base.findIndex(slot=>g.slots[slot]!==slot||g.delta[slot]!==0);
     if(i<0||seen[i].size>=extra)continue;
     const slot=base[i], destination=at(g.slots[slot],g.delta[slot]);
     if(seen[i].has(destination))continue;
     const motion={slots:g.slots,delta:g.delta,word:{sequence:g.sequence,length:g.sequence.length}};
     basis[i].push(motion,invert(motion));
     seen[i].add(destination);
   }
 }
 rebuild(n-1);
 if(extra>0)close(n-1);
 for(const [i,g] of generators.entries()){
  if(i&&i%4096===0)report(`Proving closed-loop coverage: ${i.toLocaleString()} (basis ${accepted})`);
  const motion={slots:g.slots,delta:g.delta,word:{sequence:g.sequence,length:g.sequence.length}};
  const {fail,sequence}=sift([motion],0);
  if(fail!==-1){accepted++;add(sequence,fail);close(fail);}
 }
 return {accepted, solve(slots,delta,maxMoves=1_000_000){
   const motion={slots,delta,word:empty}, {fail,sequence}=sift([motion],0);
   if(fail!==-1)throw Error('Unreachable Half Helicopter 2×2×2 piece poses.');
   const actions=sequence.slice(1);
   const estimate=actions.reduce((sum,m)=>total(sum,m.word.length),0);
   if(maxMoves===0)return estimate;
   const moves=[],stack=actions.reverse().map(m=>[m.word,false]);
   while(stack.length){
    const [word,rev]=stack.pop();
    if(!word.length)continue;
    if(word.inverse)stack.push([word.inverse,!rev]);
    else if(word.parts)for(const child of (rev?word.parts:word.parts.toReversed()))stack.push([child,rev]);
    else{
     for(const id of rev?word.sequence.toReversed().map(id=>M.moves[id].inverse):word.sequence){
      if(M.moves[moves.at(-1)]?.inverse===id)moves.pop();
      else moves.push(id);
     }
     if(moves.length>maxMoves)throw Error('The current exact solution is too long for interactive playback.');
    }
   }
   return moves;
 }};
}
