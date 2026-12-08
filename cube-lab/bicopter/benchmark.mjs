import { spawnSync } from 'node:child_process';
const variants=process.argv.slice(2).length?process.argv.slice(2):['base','ban1','ban2','plus'];
for(const variant of variants){
 for(const [seed,length] of [[123,60],[1293,80],[2390,100],[334,100],[422,120],[173,150],[1718,180],[8283,200]]) {
  const script=`
  globalThis.location={search:'?variant=${variant}&research=1'};
  const {homePacked,scramble,turnPacked,snapshot,solvedPacked}=await import('./model.mjs');
  const {solve}=await import('./solver.mjs');
  let seed=${seed};
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const home=homePacked(), moves=scramble(home,${length},random), state=moves.reduce(turnPacked,home);
  const distinct=new Set(moves.map(m=>m.axis+':'+m.to)).size;
  const start=performance.now(), solution=solve(JSON.parse(JSON.stringify(snapshot(state))));
  console.log({variant:'${variant}',seed:${seed},length:${length},distinct,turns:solution.length,ms:Math.round(performance.now()-start),replay:solvedPacked(solution.reduce(turnPacked,state))});
  `;
  const res=spawnSync(process.execPath,['--max-old-space-size=768','--input-type=module','-e',script],{cwd:new URL('./',import.meta.url),timeout:5000,maxBuffer:3000});
  if(res.status===0)console.log(res.stdout.toString().replace(/\n/g,' ').trim());
  else console.log({variant,seed,length,status:res.status,signal:res.signal,error:res.error?.code,last:res.stderr.toString().split('\n')[0]});
 }
}
