import {home,scramble,solved,turn} from './model.mjs';
import {solve} from './solver.mjs';
for(const [seed,length] of [[481,30],[73,36],[96,45],[124,60],[8013,75],[82,90],[164,100],[427,120],[6514,150],[78,180],[919,215],[64135,250]]){
 let s=seed;
 const random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);
 const state=JSON.parse(JSON.stringify(scramble(home(),length,random).reduce(turn,home())));
 const start=performance.now(), path=solve(state), ms=performance.now()-start;
 const replay=solved(path.reduce(turn,state));
 if(!replay)throw Error('Exact replay failed.');
 console.log({seed,length,turns:path.length,ms:Number(ms.toFixed(1)),replay});
}
