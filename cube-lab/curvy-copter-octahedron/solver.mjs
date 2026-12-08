import {stabilizer,solvePermutation} from '../gear-cube/stabilizer.mjs';
import {angle,home,key,legal,moves,perform,read,turn,write} from './model.mjs';
import {applyWord,colorsSolved,generators,goal,pointer,reverse,shorten} from './macrogroups.mjs';
import {isFlat,shapePath} from './shape.mjs';
import words from './macros.mjs';
let methods,chain;
const compact=({axis,from,to})=>({axis,from,to});
export const solved=q=>Boolean(q&&isFlat(q)&&colorsSolved(q));
function prepare(){
 if(chain)return;
 const start=home();
 methods=words.map(encoded=>{
  const seq=encoded.map(([axis,n])=>({axis,angle:n/1e7}));
  const result=applyWord(start,seq), p=result&&pointer(result);
  if(!result||!isFlat(result)||p.includes(undefined)||new Set(p).size!==goal.length)
    throw Error('Invalid normalized octahedron macro.');
  return {seq,p};
 });
 chain=stabilizer(generators(methods),[...goal]);
}
function makeLegal(state,word){
 const result=[];
 for(const {axis,angle:target} of word){
  const m=legal(state,axis).find(m=>Math.abs(Math.sin((angle(m)-target)/2))<1e-7);
  if(!m)return null;
  state=perform(state,m);result.push(compact(m));
 }
 return solved(state)&&pointer(state).every((x,i)=>x===i)?result:null;
}
// Keep a complete legal-graph fallback separate from fast heuristics.
// The transposition cap only limits caching, not which paths are explored.
function exhaustive(start,progress){
 function visit(q,remaining,path,ancestors,memo){
  if(solved(q))return path.slice();
  if(!remaining)return null;
  const k=key(q);
  if((memo.get(k)??-1)>=remaining)return null;
  if(memo.size<100000)memo.set(k,remaining);
  for(const m of moves(q)){
   const r=perform(q,m), h=key(r);
   if(ancestors.has(h))continue;
   ancestors.add(h);path.push(compact(m));
   const found=visit(r,remaining-1,path,ancestors,memo);
   if(found)return found;
   path.pop();ancestors.delete(h);
  }
  return null;
 }
 for(let d=1;;d++){
  progress({label:'Searching additional legal paths through '+d+' turns'});
  const word=visit(start,d,[],new Set([key(start)]),new Map());
  if(word)return word;
 }
}
export function solve(state,progress=()=>{}){
 state=read(write(state));
 if(solved(state))return [];
 progress({label:'Restoring octahedron shape'});
 const prefix=shapePath(state,100,40)??shapePath(state,220,60);
 if(prefix){
  const q=prefix.reduce((s,m)=>s&&turn(s,m),state);
  if(q&&isFlat(q)){
   if(solved(q))return prefix;
   progress({label:'Arranging the 96 exterior sticker regions'});
   try {
    prepare();
    const current=pointer(q);
    if(!current.includes(undefined)&&new Set(current).size===goal.length){
     const ids=solvePermutation(Uint16Array.from(current),chain,{maxMoves:Infinity});
     const word=shorten(ids.flatMap(id=>id%2?reverse(methods[id>>1].seq):methods[id>>1].seq));
     const tail=makeLegal(q,word);
     if(tail)return prefix.concat(tail);
    }
   }catch(error){if(error.name!=='SolverUnreachableError')throw error;}
  }
 }
 const solution=exhaustive(state,progress);
 if(!solved(solution.reduce((q,m)=>q&&turn(q,m),state)))throw Error('Octahedron legal replay did not finish solved.');
 return solution;
}
