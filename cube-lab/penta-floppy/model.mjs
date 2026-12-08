// x=sin(72°)u, y=v. This puts the entire pentagonal cut model in Q(sqrt(5)).
const gcd=(a,b)=>b?gcd(b,a%b):a<0n?-a:a;
const q=(a,b=0,d=1)=>{
 a=BigInt(a);b=BigInt(b);d=BigInt(d);
 if(d<0n){a=-a;b=-b;d=-d;}
 const g=gcd(gcd(a,b),d);
 if(!d)throw Error('Zero quadratic denominator.');
 return [a/g,b/g,d/g];
};
const neg=([a,b,d])=>[-a,-b,d],add=([a,b,d],[x,y,z])=>q(a*z+x*d,b*z+y*d,d*z);
const sub=(a,b)=>add(a,neg(b)),mul=([a,b,d],[x,y,z])=>q(a*x+5n*b*y,a*y+b*x,d*z);
const div=([a,b,d],[x,y,z])=>q((a*x-5n*b*y)*z,(b*x-a*y)*z,(x*x-5n*y*y)*d);
const number=([a,b,d])=>(Number(a)+Number(b)*Math.sqrt(5))/Number(d);
const sign=([a,b])=>!a?b<0n?-1:b>0n?1:0:!b||((a>0n)===(b>0n))?a>0n?1:-1:a*a>5n*b*b?a>0n?1:-1:b>0n?1:-1;
const c=q(-1,1,4),s2=q(5,1,8), s=Math.sqrt(number(s2));
const mod=x=>((x%5)+5)%5;
const zero=q(0),one=q(1);
function rot([u,v],turns){
 for(let i=0;i<mod(turns);i++)[u,v]=[sub(mul(c,u),v),add(mul(s2,u),mul(c,v))];
 return [u,v];
}
const rim=Array.from({length:5},(_,i)=>rot([zero,one],-i));
const outline=rim.map(([x,y],i)=>{
 const [u,v]=rim[(i+1)%5], a=sub(v,y),b=sub(x,u), d=add(mul(a,x),mul(b,y));
 return sign(d)>0?[a,b,d]:[a,b,d].map(neg);
});
const cuts=rim.map(([x,y])=>[mul(s2,x),y,q(-1,0,4)]);
const evalPlane=([a,b,c],[u,v])=>sign(sub(add(mul(a,u),mul(b,v)),c));
const colors=[[.87,.21,.24],[.16,.41,.88],[.18,.65,.34],[.93,.49,.17],[.61,.30,.75]], dark=[.08,.09,.12];
const height=Math.sin(Math.PI/5)/2;
function polygon(rows){
 const points=new Map();
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const [a,b,c]=rows[i],[x,y,z]=rows[j],det=sub(mul(a,y),mul(x,b));
  if(!sign(det))continue;
  const p=[div(sub(mul(c,y),mul(z,b)),det),div(sub(mul(a,z),mul(x,c)),det)];
  if(rows.every(row=>evalPlane(row,p)<=0))points.set(p.join('/'),p);
 }
 const items=[...points.values()].map(point=>({point,xy:point.map(number)}));
 const center=[0,1].map(i=>items.reduce((v,a)=>v+a.xy[i],0)/items.length);
 const angle=({xy})=>Math.atan2(xy[1]-center[1],xy[0]-center[0]);
 return items.sort((a,b)=>angle(a)-angle(b)).map(({point})=>point);
}
const center=points=>points[0].map((_,i)=>points.reduce((a,p)=>a+p[i],0)/points.length);
const real=([x,y],z)=>[s*number(x),number(y),z];
function geometry(){
 let cells=[outline];
 for(const cut of cuts)cells=cells.flatMap(rows=>{
  const pts=polygon(rows);
  return pts.some(p=>evalPlane(cut,p)>0)&&pts.some(p=>evalPlane(cut,p)<0)?[[...rows,cut],[...rows,cut.map(neg)]]:[rows];
 });
 return cells.map(rows=>{
  const points=polygon(rows), faces=[
   {points:points.map(p=>real(p,height)),normal:[0,0,1],color:[.95,.95,.92]},
   {points:points.toReversed().map(p=>real(p,-height)),normal:[0,0,-1],color:[.98,.82,.16]},
  ];
  points.forEach((a,i)=>{
   const b=points[(i+1)%points.length], edge=rows.find(row=>evalPlane(row,a)===0&&evalPlane(row,b)===0);
   const [u,v]=edge.map(number), length=Math.hypot(u/s,v), index=outline.indexOf(edge);
   faces.push({points:[real(a,-height),real(b,-height),real(b,height),real(a,height)],
    normal:[u/(s*length),v/length,0],color:colors[index]??dark});
  });
  return {points,faces,center:center(faces.flatMap(face=>face.points))};
 });
}
export const pieces=geometry();
export const moves=rim.map((p,axis)=>({axis:real(p,0),radians:Math.PI,label:'ABCDE'[axis]+' 180°',inverse:axis}));
function exactPose([u,v],pose){
 return rot(pose>=5?[neg(u),v]:[u,v],pose%5);
}
export function poseVector([x,y,z],pose){
 if(pose>=5){x=-x;z=-z;}
 const theta=pose%5*2*Math.PI/5,c=Math.cos(theta),s=Math.sin(theta);
 return [c*x-s*y,s*x+c*y,z];
}
const signs=pieces.map(piece=>Array.from({length:10},(_,pose)=>{
 const shape=piece.points.map(p=>exactPose(p,pose));
 return cuts.map(cut=>{
   const sides=shape.map(point=>evalPlane(cut,point));
   return sides.includes(-1)?sides.includes(1)?2:1:0;
 });
}));
export const home=()=>pieces.map(()=>0);
export const solved=state=>state.every(v=>v===0);
export const validState=state=>Array.isArray(state)&&state.length===pieces.length&&state.every(v=>Number.isInteger(v)&&v>=0&&v<10);
export function moving(state,move){
 if(!moves[move])return null;
 const flags=state.map((pose,i)=>signs[i][pose][move]);
 return flags.includes(2)||!flags.includes(1)?null:flags;
}
export function turn(state,move){
 const flags=moving(state,move);
 if(!flags)return null;
 return state.map((pose,i)=>flags[i]?mod(-2*move-pose)+((pose>=5)?0:5):pose);
}
export const key=state=>String.fromCharCode(...state);
export function scramble(state,length,random=Math.random){
 const sequence=[];
 for(let i=0;i<length;i++){
  const candidates=moves.flatMap((_,i)=>sequence.at(-1)!==i&&moving(state,i)?[i]:[]);
  const id=candidates[Math.floor(random()*candidates.length)];
  const next=turn(state,id);
  if(i===length-1&&solved(next)){
    const other=candidates.find(index=>index!==id);
    if(other!==undefined){sequence.push(other);break;}
  }
  state=next;sequence.push(id);
 }
 return sequence;
}
