import {add,average,cross,describe,dot,eps,key,rotate,rotated,scale,split,sub,unit} from './solid.mjs';
const step=Math.PI/3,H=3/4*Math.sqrt(3/2);
export const depth=H/3;
export const axes=[[0,0,-1],[1,0,Math.SQRT2/4],[-.5,-Math.sqrt(3)/2,Math.SQRT2/4],[-.5,Math.sqrt(3)/2,Math.SQRT2/4]].map((n,id)=>({n:unit(n),id,label:['V','E','NW','SW'][id]}));
const ring=Array.from({length:6},(_,i)=>[Math.cos((i+.5)*step),Math.sin((i+.5)*step),0]);
const z=(p,h)=>[p[0],p[1],h];
const shell=describe([
  {normal:[0,0,1],color:7,points:ring.map(p=>z(p,H))},
  {normal:[0,0,-1],color:6,points:ring.toReversed().map(p=>z(p,-H))},
  ...ring.map((a,i)=>{
    const b=ring[(i+1)%ring.length];
    return {normal:unit([b[1]-a[1],a[0]-b[0],0]),color:i,points:[z(a,-H),z(b,-H),z(b,H),z(a,H)]};
  }),
]);
let cells=[shell];
const vertical=axes[0].n;
const cut=(cells,n)=>[-depth,depth].reduce((cells,h)=>cells.flatMap(body=>split(body,n,h)),cells);
cells=cut(cells,vertical).map(body=>{
  const outer=Math.abs(average(body.vertices)[2])>depth;
  return {...(outer?rotated(body,vertical,-step):body),outer};
});
cells=axes.slice(1).reduce((regions,{n})=>regions.flatMap(({outer,...body})=>cut([body],n).map(piece=>({...piece,outer}))),cells);
export const pieces=cells.filter(body=>body.faces.some(f=>f.color!==null)).map(({outer,...body},i)=>({
  ...(outer?rotated(body,vertical,step):body),id:i,
}));

const id=Object.freeze([1,0,0,0]), conjugate=q=>[q[0],-q[1],-q[2],-q[3]];
export const qangle=(n,angle)=>[Math.cos(angle/2),...scale(n,Math.sin(angle/2))];
const identity=q=>Math.abs(q[0])>1-1e-12;
export const home=()=>pieces.map(()=>id);
export const solved=state=>state.every(identity);
export const inverse=m=>({...m,steps:-m.steps});
export function transform(p,[s,...u]){
  const t=scale(cross(u,p),2);
  return add(add(p,scale(t,s)),cross(u,t));
}
export function product([s,...u],[t,...v]){
  const q=[s*t-dot(u,v),...add(add(scale(u,t),scale(v,s)),cross(u,v))];
  const mag=Math.hypot(...q),sgn=q.find(x=>Math.abs(x)>eps)<0?-1:1;
  return q.map(x=>x*sgn/mag);
}
const cached=new WeakMap();
export function capture(state,{axis,layer}){
  if(!axes[axis]||Math.abs(layer)!==1)return null;
  let known=cached.get(state);
  if(!known)cached.set(state,known=[]);
  const index=axis*2+Number(layer>0);
  if(known[index]!==undefined)return known[index];
  const n=scale(axes[axis].n,layer),out=[];
  for(const [i,{vertices}] of pieces.entries()){
    const orientation=transform(n,conjugate(state[i]));
    let above=false,below=false;
    for(const p of vertices){
      const s=dot(orientation,p)-depth;
      if(s>eps)above=true;
      if(s<-eps)below=true;
      if(above&&below)return known[index]=null;
    }
    if(above)out.push(i);
  }
  return known[index]=out.length?out:null;
}
export function turn(state,move){
  if(!Number.isInteger(move.steps)||!move.steps||Math.abs(move.steps)>5)return null;
  const moving=capture(state,move);if(!moving)return null;
  const q=qangle(axes[move.axis].n,move.steps*step),next=state.slice();
  for(const i of moving)next[i]=product(q,state[i]);
  return next;
}
export function options(state,all=false){
  const out=[];
  for(const {id:axis} of axes)for(const layer of [-1,1])if(capture(state,{axis,layer})){
    for(const steps of (all?[1,-1,2,-2,3]:[1,-1]))out.push({axis,layer,steps});
  }
  return out;
}
export const shapeKey=state=>pieces.map(({vertices},i)=>vertices.map(v=>key(transform(v,state[i]))).sort().join(';')).sort().join('|');
export const stateKey=state=>state.map(key).join(';');
