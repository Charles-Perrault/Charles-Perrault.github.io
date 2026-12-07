function compose(a,b){
 const result=new a.constructor(a.length);
 for(let i=0;i<a.length;i++)result[i]=b[a[i]];
 return result;
}
const inverse=a=>{const b=a.slice();a.forEach((v,i)=>b[v]=i);return b;};
export class SolverLimitError extends Error {
 constructor(message){super(message);this.name='SolverLimitError';}
}
export class SolverUnreachableError extends Error {
 constructor(){super('No legal solution for this state.');this.name='SolverUnreachableError';}
}
const empty={length:0};
const reverse=w=>!w.length?w:w.inverse??{inverse:w,length:w.length};
const wordLength=(a,b)=>Math.min(Number.MAX_SAFE_INTEGER,a+b);
const join=(...words)=>{const parts=words.filter(w=>w.length);return parts.length<2?parts[0]??empty:{parts,length:parts.reduce((n,w)=>wordLength(n,w.length),0)};};
function transversal(point,generators,identity,check,reserve){
 const paths=new Map([[point,{map:identity,backward:identity,word:empty}]]),frontier=new Set([point]);
 while(frontier.size){
  let current,best=Infinity;for(const point of frontier){const cost=paths.get(point).word.length;if(cost<best){best=cost;current=point;}}
  frontier.delete(current);const path=paths.get(current);
  for(const g of generators){check();const next=g.map[current],cost=wordLength(path.word.length,g.word.length);if((paths.get(next)?.word.length??Infinity)<=cost)continue;if(!paths.has(next))reserve(2*identity.length);const map=compose(path.map,g.map);paths.set(next,{map,backward:inverse(map),word:join(path.word,g.word)});frontier.add(next);}
 }
 return paths;
}
export function stabilizer(generators,base,{maxMilliseconds=Infinity,maxEntries=Infinity,check:externalCheck}={}){
 const deadline=performance.now()+maxMilliseconds;let ticks=0;
 const check=()=>{if((ticks++&255)===0){externalCheck?.();if(performance.now()>deadline)throw new SolverLimitError('Solver planning time budget exhausted.');}};
 const sample=generators[0].map,identity=sample.map((_,i)=>i),levels=[];
 const requestedBaseLength=base.length;
 if(base.length<identity.length){
  // Close the chain on all moved points, even when sifting only a prefix.
  const covered=new Set(base);
  base=base.slice();
  for(let i=0;i<identity.length;i++){
   check();
   if(!covered.has(i)&&generators.some(g=>g.map[i]!==i))base.push(i);
  }
 }
 const groups=base.map(()=>[]);
 let entries=(1+2*generators.length)*identity.length;
 const reserve=count=>{entries+=count;if(entries>maxEntries)throw new SolverLimitError('Solver permutation memory budget exhausted.');};
 reserve(0);
 const first=map=>base.findIndex(i=>map[i]!==i);
 for(const action of generators){const index=first(action.map);if(index>=0)groups[index].push(action);}
 function rebuild(end=base.length-1){
  const gs=[];
  for(let i=base.length-1;i>=0;i--){
   check();
   gs.push(...groups[i]);
   if(i>end)continue;
   entries-=2*identity.length*((levels[i]?.paths.size??1)-1);
   reserve(gs.length-(levels[i]?.generators.length??0));
   levels[i]={generators:gs.slice(),paths:transversal(base[i],gs,identity,check,reserve)};
  }
 }
 rebuild();
 for(let i=base.length-1;i>=0;i--){
  const {generators:gs,paths}=levels[i];let added=false;
  outer:for(const [point,path] of paths)for(const action of gs){
   check();
   const target=paths.get(action.map[point]);
   if(path===target && path.map===identity)continue;
   const maps=[path.map,action.map,target.backward],words=[path.word,action.word,reverse(target.word)];
   for(let j=i+1;j<base.length;j++){
    let dest=base[j];
    for(const map of maps)dest=map[dest];
    if(dest===base[j])continue;
    const step=levels[j].paths.get(dest);
    if(!step){reserve(2*identity.length);const residue=maps.reduce(compose),word=join(...words),backward=inverse(residue);groups[j].push({map:residue,backward,word},{map:backward,backward:residue,word:reverse(word)});rebuild(j);i=j+1;added=true;break outer;}
    maps.push(step.backward);words.push(reverse(step.word));
   }
  }
  if(added)continue;
 }
 return {base,levels,requestedBaseLength};
}
export function solvePermutation(perm,table,{maxMoves=1000000,partial=false,check}={}){
 const words=[];let remaining=perm;
 const levels=partial?table.requestedBaseLength:table.base.length;
 for(let i=0;i<levels;i++){
  if((i&255)===0)check?.();
  const dest=remaining[table.base[i]];if(dest===table.base[i])continue;
  const step=table.levels[i].paths.get(dest);if(!step)throw new SolverUnreachableError();
  remaining=compose(remaining,step.backward);words.push(reverse(step.word));
 }
 if(!partial&&remaining.some((v,i)=>v!==i))throw new SolverUnreachableError();
 const pending=words.slice().reverse().map(w=>[w,false]),moves=[];
 let steps=0;
 while(pending.length){if((steps++&255)===0)check?.();const [w,rev]=pending.pop();if(!w.length)continue;if(w.inverse)pending.push([w.inverse,!rev]);else if(w.parts){for(const p of rev?w.parts:w.parts.slice().reverse())pending.push([p,rev]);}else moves.push(w.move^Number(rev));if(moves.length>maxMoves)throw new SolverLimitError('Solver move budget exhausted.');}
 return moves;
}
export function action(map,move){const backward=inverse(map);const forward={map,backward,word:{move:move*2,length:1}};return map.every((v,i)=>v===backward[i])?[forward]:[forward,{map:backward,backward:map,word:{move:move*2+1,length:1}}];}
