import {I,axes,pieces,eps,dot,apply,rotation,times,posKey} from './geometry.mjs';
export {axes,pieces,I,apply,rotation,times};
const stamp=m=>m.map(x=>Math.round(x*1e8)).join(',');
const unitTurns=axes.map(({normal})=>[-1,1].map(s=>rotation(normal,s*2*Math.PI/3)));
export const poses=[I],index=new Map([[stamp(I),0]]);
for(const q of poses)for(const r of unitTurns.flat()){
 const next=times(r,q).map(Math.round),key=stamp(next);
 if(!index.has(key)){index.set(key,poses.length);poses.push(next);}
}
const clipIndex=new Map(pieces.map((p,i)=>[p.position,i])), keyed=(p,m)=>clipIndex.get(posKey(apply(m,p.center)));
export const actions=Array.from({length:16},(_,j)=>j);
export function move(id){return {axis:id>>2,side:id&2?1:-1,direction:id&1?-1:1};}
export const label=id=>{const m=move(id);return axes[m.axis].name+(m.side>0?'+':'−')+(m.direction<0?'′':'');};
export const home=()=>new Uint8Array(pieces.length);
export const affected=(state,id)=>{
 const {axis,side}=move(id),negative=side<0,ids=[];
 for(let i=0;i<pieces.length;i++){
  const key=posKey(apply(poses[state[i]],pieces[i].center));
  if(key[axis]===(negative?'0':'2'))ids.push(i);
 }
 return ids;
};
const next=unitTurns.map(rr=>rr.map(r=>poses.map(m=>index.get(stamp(times(r,m).map(Math.round))))));
export function turn(state,id){
 if(!actions.includes(id))throw Error('Unknown spot turn.');
 const {axis,direction}=move(id),out=Uint8Array.from(state);
 for(const i of affected(state,id))out[i]=next[axis][Number(direction>0)][out[i]];
 return out;
}
const tag='super-six-spot-cube-triangles';
export const write=state=>({version:1,puzzle:tag,poses:Array.from(state)});
export function read(s){
 if(s?.version!==1||s.puzzle!==tag||!Array.isArray(s.poses)||s.poses.length!==pieces.length||s.poses.some(p=>!Number.isInteger(p)||!poses[p]))throw Error('Invalid Super Six Spot state.');
 const q=Uint8Array.from(s.poses);
 if(new Set(pieces.map((p,i)=>keyed(p,poses[q[i]]))).size!==pieces.length||pieces.some((p,i)=>keyed(p,poses[q[i]])===undefined))throw Error('Overlapping spot pieces.');
 return q;
}
const stickerKey=(v,m)=>v.map(p=>stamp(apply(m,p))).sort().join(';');
const tokens=new Map(), surface=pieces.flatMap((p,i)=>p.faces.flatMap(f=>f.color?[{f,i}]:[]));
for(const [j,{f}] of surface.entries())tokens.set(stickerKey(f.v,I),j);
const byAppearance=s=>{
 const seen=new Array(surface.length);
 for(const {f,i} of surface){
  const id=tokens.get(stickerKey(f.v,poses[s[i]]));
  if(id===undefined||seen[id]!==undefined)return null;
  seen[id]=f.color;
 }
 return seen;
};
const solvedColors=byAppearance(home());
export const solved=s=>byAppearance(s)?.every((a,i)=>a===solvedColors[i])===true;
export function scramble(n=28,random=Math.random){
 const out=[];
 while(out.length<n){const id=Math.floor(random()*16);if((id>>1)!==(out.at(-1)>>1)||!out.length)out.push(id);}
 return out;
}
export function group(){
 const n=surface.length;
 const actionsOnFace=[];
 for(const id of actions.filter(i=>(i&1)===0)){
  const q=turn(home(),id);
  actionsOnFace.push(Uint16Array.from(surface.map(({f,i})=>tokens.get(stickerKey(f.v,poses[q[i]]))??n)));
 }
 if(actionsOnFace.some(a=>new Set(a).size!==n||a.includes(n)))throw Error('Surface action mismatch.');
 return {actionMaps:actionsOnFace, target:s=>Uint16Array.from(surface.map(({f,i})=>tokens.get(stickerKey(f.v,poses[s[i]]))??n))};
}
