import {solvePentultimate} from '../pentultimate/solver.mjs';
import {PentultimateSuper,moves,centers} from './model.mjs';
const inv=[0,1,3,2,4],m5=x=>((x%5)+5)%5;
const ids=w=>w.map(i=>moves[i]);
const power=(w,n)=>Array.from({length:n},()=>w).flat();
const rev=w=>w.slice().reverse().map(i=>i^1);
const comm=(a,b)=>[a,b,a^1,b^1];
const seed=power([0,2,8],8);
const pairs=[[6,2],[6,3],[7,2],[7,3],[8,4],[8,5],[8,6],[8,7],[9,4],[9,6],[10,8]];
const vectors=p=>p.markers.filter((_,i)=>i%5===0).map(v=>v%5);
let basis;
function replay(p,w){for(const m of w)if(!p.turn(m))throw Error('Invalid Super move.');}
export function phaseBasis(){
 if(basis)return basis;
 const words=[seed,...pairs.map(([a,b])=>power(comm(a,b),12))];
 const rows=[];
 for(const [i,w] of words.entries()){
   const p=new PentultimateSuper();replay(p,ids(w));
   if(!p.base.solved)throw Error('A Super center orientation relator changed the Pentultimate projection.');
   let v=vectors(p), combo=words.map((_,j)=>Number(j===i));
   for(let j=0;j<v.length;j++){
     const k=v[j];if(!k)continue;
     const b=rows[j];
     if(!b){rows[j]={v:v.map(x=>m5(x*inv[k])),combo:combo.map(x=>m5(x*inv[k]))};break;}
     v=v.map((x,q)=>m5(x-k*b.v[q]));combo=combo.map((x,q)=>m5(x-k*b.combo[q]));
   }
 }
 if(rows.filter(Boolean).length!==centers.length)throw Error('Incomplete independent Super center orientation coverage.');
 return basis={rows,words};
}
function phaseWord(p){
 const {rows,words}=phaseBasis();
 let v=vectors(p).map(x=>m5(-x)),sum=words.map(()=>0);
 for(const [i,{v:row,combo}] of rows.entries()){
   const k=v[i];v=v.map((x,j)=>m5(x-k*row[j]));sum=sum.map((x,j)=>m5(x+k*combo[j]));
 }
 if(v.some(Boolean))throw Error('The Super center orientations did not reduce to zero.');
 return sum.flatMap((k,i)=>k<=2?power(words[i],k):power(rev(words[i]),5-k));
}
export function solvePentultimateSuper(snapshot,report=()=>{}){
 const p=new PentultimateSuper(snapshot);
 if(p.solved)return [];
 const plan=solvePentultimate(p.base.snapshot(),(f,m)=>report(f*.65,m));
 replay(p,plan);
 report(.75,'Restoring twelve marked center orientations…');
 const correction=ids(phaseWord(p));
 replay(p,correction);
 const all=plan.concat(correction),verification=new PentultimateSuper(snapshot);
 replay(verification,all);
 if(!p.solved||!verification.solved)throw Error('Super plan failed full labeled replay.');
 report(1,'Verified every base sticker and marked center face.');
 return all;
}
