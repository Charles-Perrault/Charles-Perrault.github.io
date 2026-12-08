import {home,scramble,apply,solved,available,serialize} from './model.mjs';
import {solve} from './solver.mjs';
const cases=[[20,17],[20,551],[24,23],[24,901],[30,81],[30,147],[32,349],[32,503]];
const seededStart=process.argv.includes('--ordinary-first');
const single=process.argv.slice(2).find(x=>!x.startsWith('--'));
const selected=single?cases.filter(c=>c[1]===Number(single)):cases;
for(const [n,seed] of selected){
 let a=seed;const rng=()=>{a=(Math.imul(a,1664525)+1013904223)>>>0;return a/2**32;};
 const prior=seededStart?apply(home(),scramble(home(),85,rng,"ordinary")):home();
 const w=scramble(prior,n,rng),s=apply(prior,w),start=performance.now();
 const plan=solve(JSON.parse(JSON.stringify(serialize(s))),()=>{},{exactDepth:0});
 console.log(JSON.stringify({seed,n:w.length,seededStart,mixedAxes:new Set(w.filter(m=>m.angle!==Math.PI).map(m=>m.axis)).size,axes:new Set(w.map(x=>x.axis)).size,unlocked:available(s).length,plan:plan?.length??null,ms:Math.round(performance.now()-start),verified:!!plan&&solved(apply(s,plan))}));
}
