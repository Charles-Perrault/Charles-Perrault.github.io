import { Cube } from '../cube.mjs';
// ponytail: bounded search handles short states; a half-turn reduction solver is needed for general large cubes.
export function solveHalfTurns(cube) {
  const n=cube.size;
  const deadline=performance.now()+2500;
  const stateLimit=Math.max(2,Math.min(15000,Math.floor(24_000_000/(12*n*n))));
  const key=c=>{let s='';for(let f=0;f<6;f++)for(let r=0;r<n;r++)for(let col=0;col<n;col++)s+=String.fromCharCode(65+c.stickerAt(f,r,col));return s;};
  const start=key(cube),goal=new Cube(n),end=key(goal);
  if(start===end||cube.isSolved())return [];
  const moves=Array.from({length:3*n},(_,i)=>({axis:Math.floor(i/n),layer:i%n,turns:2}));
  const sides=[{nodes:new Map([[start,null]]),layer:[{cube:cube.clone(),key:start}]},{nodes:new Map([[end,null]]),layer:[{cube:goal,key:end}]}];
  const trace=(nodes,k)=>{const result=[];for(let link;(link=nodes.get(k));k=link.parent)result.push(link.move);return result;};
  for(let depth=0;depth<6;depth++){
    const side=depth%2,{nodes,layer}=sides[side],other=sides[1-side].nodes,next=[];
    for(const item of layer)for(const move of moves){
      if(performance.now()>deadline)throw new Error('Half-turn search reached its time budget.');
      const nextCube=item.cube.clone();nextCube.apply(move);const k=key(nextCube);
      if(nodes.has(k))continue;
      if(!side&&nextCube.isSolved())return [...trace(nodes,item.key).reverse(),move];
      if (other.has(k)) {
        nodes.set(k,{parent:item.key,move});
        return [...trace(sides[0].nodes,k).reverse(),...trace(sides[1].nodes,k)];
      }
      if(nodes.size>=stateLimit){
        if(depth===0)continue;
        throw new Error('Half-turn search reached its state budget.');
      }
      nodes.set(k,{parent:item.key,move});
      next.push({cube:nextCube,key:k});
    }
    sides[side].layer=next;
  }
  throw new Error('Solver resource limit: bounded half-turn search reached its depth limit; this does not establish that the state is unreachable.');
}
