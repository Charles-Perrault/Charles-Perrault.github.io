import {I,axes,phases,pieces,dot,apply,eps,unit,cross,rotation,times} from './geometry.mjs';
export {axes,phases,pieces};
const matrixKey=m=>m.map(v=>Math.round(v*1e7)).join(',');
const matrices=new Map([[matrixKey(I),I]]);
const ids=new WeakMap([[I,0]]);
function intern(m){
 const k=matrixKey(m);
 if(!matrices.has(k)){ids.set(m,matrices.size);matrices.set(k,m);}
 return matrices.get(k);
}
export const key=q=>q.map(m=>{
 const id=ids.get(m);
 return String.fromCharCode(id&65535,id>>16);
}).join('');
const transforms=new WeakMap();
const cutCache=new WeakMap();
const r=axes.map(({normal,kind})=>kind==='edge'
 ? phases.map(from=>phases.map(to=>rotation(normal,to-from)))
 : [-1,1].map(dir=>rotation(normal,dir*2*Math.PI/3)));
const bases=axes.map(({normal})=>unit(cross(normal,[1,0,0])));
const phaseCache=new WeakMap();
const rotors=axes.map(({normal},i)=>pieces.findIndex(p=>dot(p.center,normal)>axes[i].depth&&axes.filter(x=>dot(p.center,x.normal)>x.depth).length===1));
export function phase(q,axis){
 if(axes[axis].kind==='vertex')return 0;
 const m=q[rotors[axis]];
 let record=phaseCache.get(m);if(!record)phaseCache.set(m,record=[]);
 if(record[axis]!==undefined)return record[axis];
 const n=axes[axis].normal,p=bases[axis],u=apply(m,p);
 if(Math.abs(dot(n,apply(m,n))-1)>eps)return record[axis]=-1;
 const angle=Math.atan2(dot(n,cross(p,u)),dot(p,u));
 return record[axis]=phases.findIndex(a=>Math.abs(Math.atan2(Math.sin(angle-a),Math.cos(angle-a)))<eps);
}
export function cut(q,axis){
 const result=[];
 for(const [i,p] of pieces.entries()){
  const m=q[i];
  let record=cutCache.get(m);if(!record)cutCache.set(m,record=[]);
  const slot=record[i]??(record[i]=[]);let side=slot[axis];
  if(side===undefined){
   const {normal:n,depth}=axes[axis],local=[0,1,2].map(j=>n[0]*m[j]+n[1]*m[j+3]+n[2]*m[j+6]);
   const ds=p.vertices.map(v=>dot(v,local)-depth),lo=Math.min(...ds),hi=Math.max(...ds);
   side=slot[axis]=(lo< -eps&&hi>eps)?-1:Number(hi>eps);
  }
  if(side===-1)return null;
  if(side)result.push(i);
 }
 return result;
}
function transition(q,axis,from,to,ids){
 const v=axes[axis].kind==='vertex',next=q.slice();
 const turn=v?r[axis][Number(to===1)]:r[axis][from][to], k=64*axis+(v?Number(to===1):phases.length*from+to);
 for(const p of ids){
  let history=transforms.get(q[p]);if(!history)transforms.set(q[p],history=[]);
  if(!history[k]){
   history[k]=intern(times(turn,q[p]));
  }
  next[p]=history[k];
 }
 return next;
}
export const legal=(q,axis)=>{
 const from=phase(q,axis),ids=cut(q,axis);
 if(from<0||!ids?.length)return [];
 if(axes[axis].kind==='vertex')return [-1,1].map(to=>({axis,from:0,to,ids}));
 return phases.flatMap((_,to)=>to===from?[]:[{axis,from,to,ids}]);
};
export const perform=(q,{axis,from,to,ids})=>transition(q,axis,from,to,ids);
export const home=()=>pieces.map(()=>I);
export const solved=q=>q?.every(m=>m===I);export const moves=q=>axes.flatMap((_,i)=>legal(q,i));
export const inverse=({axis,from,to})=>axes[axis].kind==='vertex'?{axis,from:0,to:-to}:{axis,from:to,to:from};
export function turn(q,move){
 const found=axes[move.axis]&&legal(q,move.axis).find(m=>m.from===move.from&&m.to===move.to);
 return found?perform(q,found):null;
}
export const angle=m=>{
 if(axes[m.axis].kind==='vertex')return m.to*2*Math.PI/3;
 const a=phases[m.to]-phases[m.from];
 return Math.atan2(Math.sin(a),Math.cos(a));
};
export const label=m=>axes[m.axis].name+' '+Math.round(angle(m)*180/Math.PI)+'°';
export const write=q=>({puzzle:'curvy-copter-times',version:1,poses:q.map(m=>m.slice())});
export function read(data){
 const q=data?.poses;
 if(data?.puzzle!=='curvy-copter-times'||data.version!==1||!Array.isArray(q)||q.length!==pieces.length)
   throw Error('Not a Curvy Copter Times state.');
 const value=q.map(m=>{
   if(!Array.isArray(m)||m.length!==9||m.some(x=>!Number.isFinite(x)))throw Error('Invalid rotor pose.');
   const [u,v,w]=[0,1,2].map(i=>m.slice(3*i,3*i+3));
   if([u,v,w].some(x=>Math.abs(dot(x,x)-1)>eps)||Math.abs(dot(u,v))>eps||
     Math.hypot(...cross(u,v).map((x,i)=>x-w[i]))>eps)throw Error('Invalid rotor pose.');
   return intern(m.slice());
 });
 return value;
}
