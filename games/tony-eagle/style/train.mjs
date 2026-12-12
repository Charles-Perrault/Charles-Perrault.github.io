import fs from 'node:fs';
import path from 'node:path';
import {compileMap} from './map.mjs';
import {newRun,policyStep,move,WEIGHTS,HIDDEN,INPUTS,NORMAL_START} from './style-sim.mjs';
const map=compileMap(JSON.parse(fs.readFileSync(new URL('./assets/scene.json',import.meta.url))));
const [dest,runArg='0',popArg='50',limitArg,capArg='10000']=process.argv.slice(2);
const run=+runArg,pop=+popArg,limit=Date.parse(limitArg)||Date.now()+120000,cap=+capArg;
let seed=(123183+run*192303)>>>0;
function rnd(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/2**32;}
const out=HIDDEN*(INPUTS+1), bias=k=>out+k*(HIDDEN+1)+HIDDEN;
function fresh(){
 const w=Array.from({length:WEIGHTS},()=>.75*(rnd()-.5));
 w[bias(0)]=.75+.25*rnd();w[bias(1)]*=.4;w[bias(2)]=.12+.30*(rnd()-.5);
 w[16]+=2; w[out+2*(HIDDEN+1)]+=.5;
 return w;
}
function mutate(a,b,scale,cross){
 return a.map((v,i)=>Math.max(-7,Math.min(7,(cross&&rnd()<.24?b[i]:v)+(rnd()<.30?(rnd()+rnd()+rnd()-1.5)*scale:0))));
}
const starts=[NORMAL_START,[26,9,-1.45],[69,-10,2.55],[50,12,-.35],[69,5,2.85],[22,34,2.75]];
const truth=[[NORMAL_START,97],[NORMAL_START,154],[starts[1],143],[starts[2],187]];
const blind=[[NORMAL_START,8001],[NORMAL_START,9203],[starts[1],8305],[starts[4],8700],[starts[5],9850],[starts[3],9590]];
function episode(w,start,seed,ticks,record=false){
 const s=newRun(map,seed,start,record);
 if(s.y < -900)throw Error('invalid start '+start+' seed '+seed);
 for(let f=0;f<ticks;f++)policyStep(s,map,w);
 return {score:Math.round(s.score),spots:s.seen.size,uniqueTricks:[...s.repeat.keys()].filter(k=>k!=='carve').length,...s.counts,events:record?s.events:undefined};
}
function stats(w,starts,ticks,record=false){
 return starts.map(([start,seed])=>episode(w,start,seed,ticks,record));
}
if(dest==='bench'){
 const files=process.argv.slice(3);
 const seeds=[...Array(8)].map((_,i)=>[NORMAL_START,10001+i*37]).concat(blind);
 for(const file of files){
   const c=JSON.parse(fs.readFileSync(file,'utf8'));
   console.log(JSON.stringify({file,generation:c.generation,run:c.run,report:stats(c.weights,seeds,2200,true)}));
 }
 process.exit();
}
fs.mkdirSync(dest,{recursive:true});
const prev=fs.readdirSync(dest).filter(x=>/^gen-\d+\.json$/.test(x)).sort().at(-1);
const initial=prev?JSON.parse(fs.readFileSync(path.join(dest,prev),'utf8')):null;
let group=Array.from({length:pop},(_,n)=>initial?(n===0?initial.weights:mutate(initial.weights,initial.weights,.30,false)):fresh());
const archive=new Map();
const first=initial?initial.generation+1:0;
console.log(JSON.stringify({started:new Date().toISOString(),run,pop,first,mapTriangles:map.triangles,parameters:WEIGHTS}));
for(let g=first;g<cap&&Date.now()<limit;g++){
 const training=[[NORMAL_START,31+Math.floor(g/17)%17],[starts[1+((run+Math.floor(g/11))%3)],59+Math.floor(g/13)%13],[NORMAL_START,43+Math.floor(g/12)%9]];
 const rated=[];
 for(const w of group){
  const cases=stats(w,training,1550);
  const score=cases[0].score*.47+cases[1].score*.24+cases[2].score*.29;
  const k=cases.map(c=>Math.min(4,c.ledges)+':'+Math.min(4,Math.floor(c.carves/2))).join('/');
  const item={w,score,k};
  if(!archive.has(k)||archive.get(k).score<score){archive.set(k,item);if(archive.size>75)archive.delete(archive.keys().next().value);}
  rated.push(item);
 }
 rated.sort((a,b)=>b.score-a.score);
 const elite=rated[0],hold=stats(elite.w,truth,2200),style=hold.map(r=>r.score);
 const record={run,generation:g,seed:97,score:Math.round(style.reduce((a,b)=>a+b,0)/style.length),training:Math.round(elite.score),weights:elite.w.map(v=>+v.toFixed(7)),hold};
 const fname=path.join(dest,'gen-'+String(g).padStart(6,'0')+'.json');
 fs.writeFileSync(fname+'.tmp',JSON.stringify(record));fs.renameSync(fname+'.tmp',fname);
 console.log(JSON.stringify({g,score:record.score,training:record.training,hold:hold.map(r=>[r.score,r.tricks,r.ledges,r.carves,r.bails,r.spots,r.uniqueTricks,r.circuits])}));
 const top=rated.slice(0,Math.min(8,Math.max(3,Math.floor(pop/2)))), extra=[...archive.values()].sort((a,b)=>b.score-a.score).slice(0,20);
 // Preserve top 3 elite parents unchanged across generations.
 group=rated.slice(0,Math.min(3,rated.length)).map(x=>x.w);
 while(group.length<pop){
  const n=group.length,foreign=extra.length&&n%8===0;
  const p=foreign?extra[Math.floor(rnd()*extra.length)]:top[Math.floor(rnd()*top.length)];
  const q=top[Math.floor(rnd()*top.length)];
  group.push(n>=pop-2?fresh():mutate(p.w,q.w,n%7===0?.56:n%3===0?.23:.09,n%4===0));
 }
}
console.log(JSON.stringify({finished:new Date().toISOString(),run}));
