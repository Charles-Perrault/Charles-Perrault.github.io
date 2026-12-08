import {home,moves,scramble,solved,turn} from './model.mjs';
import {solve} from './solver.mjs';
const cases=[[701,30],[182,40],[4001,60],[718,70],[81,90],[997,100],[65921,130],[8188,150],[8183,180],[4651,200],[7306,225],[9694,250]];
for(const [seed,length] of cases){
  let s=seed;
  const random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
  const generated=scramble(home(),length,random);
  const state=JSON.parse(JSON.stringify(generated.reduce(turn,home())));
  const start=performance.now(), solution=solve(state), ms=performance.now()-start;
  const replay=solution.reduce(turn,state);
  if(!solved(replay))throw Error('Replay did not solve seed '+seed);
  console.log({seed,length,flips:generated.filter(id=>moves[id].kind==='side').length,
    solution:solution.length,ms:Number(ms.toFixed(1)),replay:true});
}
