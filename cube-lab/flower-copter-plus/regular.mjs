import { carrierCount,carrierOf } from './geometry.mjs';
import { encodePose,exactOf } from './exact.mjs';
import { apply,solved } from './model.mjs';
import { decodePose as decodeBase } from '../flower-copter/exact.mjs';
import { regularSolve as solveBase } from '../flower-copter/regular.mjs';
export function collapse(s){
 const p=Array(carrierCount);
 for(const [i,t] of s.entries()){
   if(exactOf(t).k)return null;
   const j=carrierOf[i];
   if(p[j]&&p[j]!==t)return null;
   p[j]=t;
 }
 return p;
}
export function regularSolve(s){
 const p=collapse(s);if(!p)return null;
 const base=p.map(t=>decodeBase(encodePose(t))), plan=solveBase(base);
 return plan&&solved(apply(s,plan))?plan:null;
}
