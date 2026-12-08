import { Square1 } from './puzzle.mjs?v=6';
import { solveSquareStack } from './stack-solver.mjs?v=9';
const shape = ring => ring.map((id,i)=>Number(id===ring[(i+1)%ring.length])).join('');
const rotate = (s,n) => s.slice(s.length-n)+s.slice(0,s.length-n);
function canonical(s) { let best=s; for(let i=1;i<s.length;i++){const t=rotate(s,i);if(t<best)best=t}return best; }
const snapshot = puzzle => {const rings=puzzle.rings.map(shape);return {rings,key:rings.map(canonical).join('/')};};
function shifts(from,to) {return from.map((s,i)=>{for(let n=0;n<s.length;n++)if(rotate(s,n)===to[i])return n;throw Error('Shape alignment failed.');});}
function apply(puzzle,move) {return move.slash?puzzle.slash():puzzle.turnLayers(move.turns);}
export function solveHybridSquare(state, report=()=>{}) {
 const puzzle=new Square1(false,state.layers,state.variant);puzzle.rings=state.rings.map(r=>r.slice());puzzle.flipped=state.flipped;
 const goal=puzzle.home.map(shape), path=[], states=[snapshot(puzzle)];
 const inverse=move=>move.slash?{slash:true}:{turns:move.turns?move.turns.map(x=>-x):puzzle.rings.map((_,i)=>i===0?-move.top:i===puzzle.ringCount-1?move.bottom:0)};
 const goalKey=goal.map(canonical).join('/');
 for(const original of (states[0].key===goalKey?[]:state.history.slice().reverse())) {
   const move=inverse(original);if(!apply(puzzle,move))throw Error('Move history does not match the puzzle.');
   path.push(move);const next=snapshot(puzzle), prior=states.findIndex(s=>s.key===next.key);
   if(prior>=0) {const adjustment=shifts(states[prior].rings,next.rings);path.splice(prior);states.splice(prior+1);if(adjustment.some(Boolean)){path.push({turns:adjustment});states.push(next);}else states[prior]=next;}
   else states.push(next);
   if(next.key===goalKey)break;
 }
 const current=snapshot(puzzle);if(current.key!==goalKey)throw Error('The recorded moves do not restore the puzzle shape.');
 const align=shifts(current.rings,goal);if(align.some(Boolean)){const move={turns:align};if(!apply(puzzle,move))throw Error('Could not align puzzle shape.');path.push(move);}
 // Replay the compressed shape path: permutations may differ even when shapes match.
 const replay=new Square1(false,state.layers,state.variant);replay.rings=state.rings.map(r=>r.slice());replay.flipped=state.flipped;
 for(const move of path)if(!apply(replay,move))throw Error('Compressed shape path contains a blocked slash.');
 if(replay.rings.some((r,i)=>shape(r)!==goal[i]))throw Error('Compressed path did not restore the shape.');
 const stages=solveSquareStack({variant:state.variant,layers:state.layers,rings:replay.rings,flipped:replay.flipped},report,15000);
 return [...(path.length?[{name:'Restoring shape from recorded moves',moves:path}]:[]),...stages];
}
