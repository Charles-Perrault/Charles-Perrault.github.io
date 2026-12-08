import {I,axes,pieces,apply,rotation,times,cell} from './geometry.mjs';
export {I,axes,pieces,apply,rotation,times};
const stamp=m=>m.map(x=>Math.round(x*1e8)).join(',');
const positive=axes.map(({normal})=>rotation(normal,Math.PI*2/3));
const signed=axes.map(({normal},i)=>[positive[i],rotation(normal,-Math.PI*2/3)]);
export const poses=[I];
const poseIndex=new Map([[stamp(I),0]]);
for(const q of poses)for(const r of positive){
 const p=times(r,q),key=stamp(p);
 if(!poseIndex.has(key)){poseIndex.set(key,poses.length);poses.push(p);}
}
const rotate=signed.map(rr=>rr.map(r=>poses.map(p=>poseIndex.get(stamp(times(r,p))))));
const when=pieces.map(q=>poses.map(p=>cell(apply(p,q.center))));
const homeSlots=new Set(pieces.map(p=>p.cell));
export const actions=Array.from({length:8},(_,i)=>i);
export const move=id=>({axis:id>>1,direction:id&1?-1:1});
export const label=id=>axes[id>>1].name+(id&1?'′':'');
export const home=()=>new Uint8Array(pieces.length);
export const affected=(q,id)=>pieces.flatMap((_,i)=>when[i][q[i]]&(1<<(id>>1))?[i]:[]);
export const turn=(q,id)=>{
 if(!actions.includes(id))throw Error('Unknown Pyracue move.');
 const r=Uint8Array.from(q);
 for(const i of affected(q,id))r[i]=rotate[id>>1][id&1][q[i]];
 return r;
};
export const solved=q=>q.every((id,i)=>id===0||pieces[i].cell===0);
export const write=q=>({version:1,puzzle:'pyracue',poses:Array.from(q)});
export function read(s){
 if(s?.puzzle!=='pyracue'||s.version!==1||!Array.isArray(s.poses)||s.poses.length!==pieces.length||s.poses.some(x=>!Number.isInteger(x)||!poses[x]))throw Error('Invalid Pyracue state.');
 const slots=s.poses.map((x,i)=>when[i][x]);
 if(new Set(slots).size!==pieces.length||slots.some(s=>!homeSlots.has(s)))throw Error('Overlapping Pyracue bodies.');
 return Uint8Array.from(s.poses);
}
export function scramble(n=35,random=Math.random){
 const path=[];
 while(path.length<n){const id=Math.floor(random()*8);if(!path.length||(path.at(-1)>>1)!==(id>>1))path.push(id);}
 return path;
}
export function group(){
 const marks=[],index=new Map();
 const get=(i,p)=>{const key=i*poses.length+p;if(!index.has(key)){index.set(key,marks.length);marks.push([i,p]);}return index.get(key);};
 const base=pieces.map((_,i)=>get(i,0)), maps=axes.map(()=>[]);
 for(const [i,p] of marks)for(const [j,m] of maps.entries())m.push(get(i,when[i][p]&(1<<j)?rotate[j][0][p]:p));
 return {base,actionMaps:maps.map(x=>Uint16Array.from(x)), target:q=>Array.from(q,(p,i)=>index.get(i*poses.length+p)),degree:marks.length};
}
