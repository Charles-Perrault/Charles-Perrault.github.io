import { Cube } from '../cube.mjs';
// ponytail: bounded search handles short states; a half-turn reduction solver is needed for general large cubes.
export function solveHalfTurns(cube) {
  const n=cube.size;
  if(n>16) throw new Error('Solver resource limit: state solving is available only through size 16.');
  const key=c=>{let s='';for(let f=0;f<6;f++)for(let r=0;r<n;r++)for(let col=0;col<n;col++)s+=String.fromCharCode(65+c.stickerAt(f,r,col));return s;};
  const start=key(cube),goal=new Cube(n),end=key(goal);
  if(start===end||cube.isSolved())return [];
  const moves=Array.from({length:3*n},(_,i)=>({axis:Math.floor(i/n),layer:i%n,turns:2}));
  const sides=[{nodes:new Map([[start,null]]),layer:[{cube:cube.clone(),key:start}]},{nodes:new Map([[end,null]]),layer:[{cube:goal,key:end}]}];
  const trace=(nodes,k)=>{const result=[];for(let link;(link=nodes.get(k));k=link.parent)result.push(link.move);return result;};
  for(let depth=0;depth<6;depth++){
    const side=depth%2,{nodes,layer}=sides[side],other=sides[1-side].nodes,next=[];
    for(const item of layer)for(const move of moves){
      const nextCube=item.cube.clone();nextCube.apply(move);const k=key(nextCube);
      if(nodes.has(k))continue;
      nodes.set(k,{parent:item.key,move});
      if(other.has(k))return [...trace(sides[0].nodes,k).reverse(),...trace(sides[1].nodes,k)];
      next.push({cube:nextCube,key:k});
      if(nodes.size>15000)throw new Error('Solver resource limit: half-turn search exceeded 15,000 states; this does not establish that the state is unreachable.');
    }
    sides[side].layer=next;
  }
  throw new Error('Solver resource limit: bounded half-turn search reached its depth limit; this does not establish that the state is unreachable.');
}
