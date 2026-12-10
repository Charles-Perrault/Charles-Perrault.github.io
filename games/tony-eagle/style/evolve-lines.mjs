import fs from 'node:fs';
import {compileMap} from './map.mjs';
import {newRun,policyStep,NORMAL_START} from './style-sim.mjs';
const map=compileMap(JSON.parse(fs.readFileSync(new URL('./assets/scene.json',import.meta.url))));
const known=JSON.parse(fs.readFileSync(new URL('./champions.json',import.meta.url)));
function random(seed){let x=seed>>>0;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/2**32;}}
const dirs=[[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,.707],[.707,-.707],[-.707,-.707]];
const hill=[],edge=[],park=[];
for(let x=5.5;x<109;x+=2)for(let z=-30.5;z<74;z+=2){
 const f={...map.floor(x,z,15)},g=Math.hypot(f.gx,f.gz);
 if(f.y<-5||f.y>13||g>.75)continue;
 if(!dirs.slice(0,4).every(([a,b])=>Math.abs(map.floor(x+a*.9,z+b*.9,f.y+.8).y-f.y)<.72))continue;
 const d=dirs.filter(([a,b])=>{const t=map.floor(x+a*5,z+b*5,f.y+.8);return t.y>-9&&f.y-t.y>1.1&&f.y-t.y<8&&!t.type;});
 if(f.type&&f.y>.5&&d.length)for(const [a,b] of d)edge.push([x,z,Math.atan2(-a,-b),f.y+.85]);
 if(!f.type&&g>.19)hill.push([x,z,Math.atan2(f.gx,f.gz),f.y+.85]);
 if(!f.type&&g<.22)park.push([x,z,0,f.y+.85]);
}
function makeCases(root,n,aim){
 const r=random(root), cases=[];
 for(let j=0;j<n;j++){
  let at,seed,k;
  for(let i=0;i<100;i++){
    k=j%5===0?'home':j%5<=2?'edge':j%5===3?'hill':'park';
    const bank=k==='edge'?edge:k==='hill'?hill:park;
    if(k==='home')at=NORMAL_START;
    else{
      at=bank[Math.floor(r()*bank.length)].slice();
      at[2]+=(aim&&k!=='park')?(r()-.5)*1.0:r()*Math.PI*2;
    }
    seed=1+Math.floor(r()*900000);
    const s=newRun(map,seed,at);
    if(s.y>-10&&(k!=='edge'||s.ground.type)&&(k!=='hill'||!s.ground.type))break;
    at=null;
  }
  if(at)cases.push({at,seed,k});
 }
 return cases;
}
function trial(w,cs,ticks,log=false){
 const s=newRun(map,cs.seed,cs.at,log);let arc=0;
 for(let i=0;i<ticks;i++){policyStep(s,map,w);arc=Math.max(arc,(s.carveLine.arcs||0)+Math.min(1,(s.carveLine.arcYaw||0)/.45)*.95);}
 return {kind:cs.k,l:s.counts.ledges,c:s.counts.carves,z:s.counts.circuits,b:s.counts.bails,score:Math.round(s.score),arc,events:log?s.events.filter(e=>/Ledge jump|S-carve/.test(e.tag)):undefined};
}
function evalSet(w,cs,ticks,log=false){return cs.map(x=>trial(w,x,ticks,log));}
const total=rs=>rs.reduce((a,p)=>{a.jumps+=p.l;a.carves+=p.c;a.links+=p.z;a.linkedRuns+=+(p.z>0);a.bails+=p.b;a.jumpedRuns+=+(p.l>0);a.carvedRuns+=+(p.c>0);return a;},{jumps:0,carves:0,links:0,linkedRuns:0,bails:0,jumpedRuns:0,carvedRuns:0});
const score=rs=>rs.reduce((a,p)=>a+Math.min(2,p.z)*2200+(p.z>0?450:0)+Math.min(2,p.l)*175+Math.min(3,p.c)*260+Math.min(3,p.arc)*18-Math.min(12,p.b)*11+Math.min(1200,p.score)*.05,0);
const [cmd='bench',arg='0',popS='304',timeS='120']=process.argv.slice(2);
if(cmd==='bench'){
 const fresh240=process.env.TONY_HOLDOUT==='240';
 const cases=makeCases(fresh240?6038587:820501,fresh240?240:120,false);
 for(const m of [...[35,50,48,56].map(run=>known.find(x=>x.run===run)),...process.argv.slice(3).map(p=>JSON.parse(fs.readFileSync(p)))]){
  const rows=evalSet(m.weights,cases,2200);
  const home=evalSet(m.weights,[{at:NORMAL_START,seed:97,k:'home'}],2200,true)[0];
  console.log(JSON.stringify({name:m.name||'old default',run:m.run,generation:m.generation,total:total(rows),home}));
 }
}else{
 const lane=+arg,pop=+popS,time=+timeS,r=random(73292+lane*374221);
 const train=makeCases(515311+lane*974,100,true),val=makeCases(540777,35,false);
 const home=[{at:NORMAL_START,seed:97,k:'home'},{at:NORMAL_START,seed:101,k:'home'}];
 const wlen=lane%2?1638:822;
 const pool=known.filter(m=>m.weights.length===wlen);
 let archive=pool.map(m=>m.weights),best=-Infinity;
 const deadline=Date.now()+time*1000;
 fs.mkdirSync('runs-'+lane,{recursive:true});
 for(let gen=0;Date.now()<deadline;gen++){
  const cs=home.concat([1,2,3,4,6,7].slice(0,lane%3===0?4:3).map((_,i)=>train[(gen*5+i+(i+1)*13)%train.length]));
  const made=archive.slice(0,Math.ceil(pop*.072));
  while(made.length<pop){
   const a=archive[Math.floor(r()*Math.min(archive.length,24))],b=archive[Math.floor(r()*Math.min(archive.length,24))];
   const j=made.length,amp=j%7===0?.95:j%5===0?.46:j%4===0?.21:.105;
   const crossover=j%6===0;
   made.push(a.map((v,i)=>Math.max(-8,Math.min(8,(crossover&&r()<.12?b[i]:v)+(r()<.22?(r()+r()+r()-1.5)*amp:0)))));
  }
  const ranked=made.map(weights=>({weights,f:score(evalSet(weights,cs,gen<3?1150:1360))})).sort((a,b)=>b.f-a.f);
  const finalists=ranked.slice(0,Math.min(14,Math.ceil(pop*.05))).map(c=>{
   const rows=evalSet(c.weights,[...home,...val],1750);
   return {...c,hold:total(rows),home:rows.slice(0,2),e:score(rows)+score(rows.slice(0,2))*2};
  }).sort((a,b)=>b.e-a.e);
  const take=finalists[0],weights=take.weights;
  const record={run:70+lane,generation:gen,seed:97,name:'Ledge Lines',architecture:wlen,hold:take.hold,home:take.home,weights};
  fs.writeFileSync('runs-'+lane+'/gen-'+gen+'.json',JSON.stringify(record));
  if(take.e>best){best=take.e;fs.writeFileSync('champ-'+lane+'.json',JSON.stringify(record));}
  console.log(JSON.stringify({gen,pop,take:take.hold,home:take.home,validation:Math.round(take.e),seconds:Math.round((time*1000+Date.now()-deadline)/1000)}));
  archive=[...finalists.map(c=>c.weights),...ranked.slice(0,17).map(c=>c.weights),...pool.slice(0,5).map(x=>x.weights)];
 }
}
