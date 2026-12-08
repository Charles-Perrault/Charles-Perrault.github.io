import {solvePentultimateMaster} from '../pentultimate-master/solver.mjs';
import {PentultimateMasterUltimate,moves,centerGroups,centerPhases} from './model.mjs';
const inv=[0,1,3,2,4],m5=x=>((x%5)+5)%5;
const ids=w=>w.map(i=>moves[i]);
const power=(w,n)=>Array.from({length:n},()=>w).flat();
const rev=w=>w.slice().reverse().map(i=>i^1);
const seed=power([0,2,34,8,30],24);
const triples=[[0,2,30],[0,4,33],[0,6,27],[0,8,28],[0,16,26],[1,3,30],[1,5,33],[1,7,27],[1,9,28],[2,8,29],[2,10,24]];
const vectors=p=>centerPhases(p.permutation);
const visibleCenters=new Set(centerGroups.flat());
let basis;
function replay(p,w){for(const m of w)if(!p.turn(m))throw Error('Invalid Ultimate move.');}
export function phaseBasis(){
 if(basis)return basis;
 const words=[seed,...triples.map(w=>power(w,30))];
 const rows=[];
 for(const [i,w] of words.entries()){
   const p=new PentultimateMasterUltimate();replay(p,ids(w));
   if(!p.base.solved||p.permutation.some((x,i)=>x!==i&&!visibleCenters.has(i)))throw Error('A Ultimate center orientation relator changed the Pentultimate projection.');
   let v=vectors(p), combo=words.map((_,j)=>Number(j===i));
   for(let j=0;j<v.length;j++){
     const k=v[j];if(!k)continue;
     const b=rows[j];
     if(!b){rows[j]={v:v.map(x=>m5(x*inv[k])),combo:combo.map(x=>m5(x*inv[k]))};break;}
     v=v.map((x,q)=>m5(x-k*b.v[q]));combo=combo.map((x,q)=>m5(x-k*b.combo[q]));
   }
 }
 if(rows.filter(Boolean).length!==centerGroups.length)throw Error('Incomplete independent Ultimate center orientation coverage.');
 return basis={rows,words};
}
function phaseWord(p){
 const {rows,words}=phaseBasis();
 let v=vectors(p).map(x=>m5(-x)),sum=words.map(()=>0);
 for(const [i,{v:row,combo}] of rows.entries()){
   const k=v[i];v=v.map((x,j)=>m5(x-k*row[j]));sum=sum.map((x,j)=>m5(x+k*combo[j]));
 }
 if(v.some(Boolean))throw Error('The Ultimate center orientations did not reduce to zero.');
 return sum.flatMap((k,i)=>k<=2?power(words[i],k):power(rev(words[i]),5-k));
}
export function solvePentultimateMasterUltimate(snapshot,report=()=>{}){
 const p=new PentultimateMasterUltimate(snapshot);
 if(p.solved)return [];
 const plan=solvePentultimateMaster(p.base.snapshot(),(f,m)=>report(f*.65,m));
 replay(p,plan);
 report(.75,'Restoring twelve marked center orientations…');
 const correction=ids(phaseWord(p));
 replay(p,correction);
 const all=plan.concat(correction),verification=new PentultimateMasterUltimate(snapshot);
 replay(verification,all);
 if(!p.solved||!verification.solved)throw Error('Ultimate plan failed full labeled replay.');
 report(1,'Verified every base sticker and marked center face.');
 return all;
}
