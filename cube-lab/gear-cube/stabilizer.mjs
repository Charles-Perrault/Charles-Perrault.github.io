const compose=(a,b)=>a.map(i=>b[i]);
const inverse=a=>{const b=new Uint16Array(a.length);a.forEach((v,i)=>b[v]=i);return b;};
const empty={length:0};
const reverse=w=>!w.length?w:w.inverse??{inverse:w,length:w.length};
const join=(...words)=>{const parts=words.filter(w=>w.length);return parts.length<2?parts[0]??empty:{parts,length:parts.reduce((n,w)=>n+w.length,0)};};
function transversal(point,generators,identity){
 const paths=new Map([[point,{map:identity,backward:identity,word:empty}]]),frontier=new Set([point]);
 while(frontier.size){
  let current,best=Infinity;for(const point of frontier){const cost=paths.get(point).word.length;if(cost<best){best=cost;current=point;}}
  frontier.delete(current);const path=paths.get(current);
  for(const g of generators){const next=g.map[current],cost=path.word.length+g.word.length;if((paths.get(next)?.word.length??Infinity)<=cost)continue;const map=compose(path.map,g.map);paths.set(next,{map,backward:inverse(map),word:join(path.word,g.word)});frontier.add(next);}
 }
 return paths;
}
export function stabilizer(generators,base){
 const identity=Uint16Array.from({length:generators[0].map.length},(_,i)=>i),groups=base.map(()=>[]),levels=[];
 const first=map=>base.findIndex(i=>map[i]!==i);
 for(const action of generators){const index=first(action.map);if(index>=0)groups[index].push(action);}
 function rebuild(end=base.length-1){let gs=[];for(let i=base.length-1;i>=0;i--){gs.push(...groups[i]);if(i<=end)levels[i]={generators:gs.slice(),paths:transversal(base[i],gs,identity)};}}
 rebuild();
 for(let i=base.length-1;i>=0;i--){
  const {generators:gs,paths}=levels[i];let added=false;
  outer:for(const [point,path] of paths)for(const action of gs){
   const target=paths.get(action.map[point]);let residue=compose(compose(path.map,action.map),target.backward);const words=[path.word,action.word,reverse(target.word)];
   for(let j=i+1;j<base.length;j++){
    const dest=residue[base[j]];if(dest===base[j])continue;
    const step=levels[j].paths.get(dest);
    if(!step){const word=join(...words),backward=inverse(residue);groups[j].push({map:residue,backward,word},{map:backward,backward:residue,word:reverse(word)});rebuild(j);i=j+1;added=true;break outer;}
    residue=compose(residue,step.backward);words.push(reverse(step.word));
   }
  }
  if(added)continue;
 }
 return {base,levels};
}
export function solvePermutation(perm,table){
 const words=[];let remaining=perm;
 for(let i=0;i<table.base.length;i++){
  const dest=remaining[table.base[i]];if(dest===table.base[i])continue;
  const step=table.levels[i].paths.get(dest);if(!step)throw Error('No legal solution for this state.');
  remaining=compose(remaining,step.backward);words.push(reverse(step.word));
 }
 if(remaining.some((v,i)=>v!==i))throw Error('Incomplete permutation reduction.');
 const pending=words.slice().reverse().map(w=>[w,false]),moves=[];
 while(pending.length){const [w,rev]=pending.pop();if(!w.length)continue;if(w.inverse)pending.push([w.inverse,!rev]);else if(w.parts){for(const p of rev?w.parts:w.parts.slice().reverse())pending.push([p,rev]);}else moves.push(w.move^Number(rev));if(moves.length>1000000)throw Error('Solution exceeds one million moves.');}
 return moves;
}
export function action(map,move){const backward=inverse(map);const forward={map,backward,word:{move:move*2,length:1}};return map.every((v,i)=>v===backward[i])?[forward]:[forward,{map:backward,backward:map,word:{move:move*2+1,length:1}}];}
