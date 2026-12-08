import {average,describe,dot,eps,rotate,split,unit} from '../hexashift/solid.mjs';
const ring=[[2/3,1,0],[-2/3,1,0],[-2/3,-1,0],[2/3,-1,0]], D=1/(3*Math.sqrt(2)), H=D;
const plate=(p,z)=>[p[0],p[1],z];
const shell=describe([
  {normal:[0,0,1],color:4,points:ring.map(p=>plate(p,H))},
  {normal:[0,0,-1],color:5,points:ring.toReversed().map(p=>plate(p,-H))},
  ...ring.map((a,i)=>{
    const b=ring[(i+1)%4],normal=unit([b[1]-a[1],a[0]-b[0],0]);
    return {normal,color:i,points:[plate(a,-H),plate(b,-H),plate(b,H),plate(a,H)]};
  }),
]);
export const axes=[
  {n:unit([1,1,0]),cuts:[-D,D],label:'↗'},
  {n:unit([1,-1,0]),cuts:[-D,D],label:'↘'},
];
const relief=[-3*D,3*D];
export const pieces=axes.reduce((solids,{n,cuts})=>[...cuts,...relief].reduce((cells,d)=>cells.flatMap(p=>split(p,n,d)),solids),[shell])
  .map((p,id)=>({...p,id,center:average(p.vertices)}));
const turns=[];
for(const [axis,{n,cuts,label}] of axes.entries()){
  const phase=Math.round(Math.atan2(n[1],n[0])*4/Math.PI);
  const orientation=4+((phase%4+4)%4);
  const bounds=[-Infinity,...cuts,Infinity];
  for(let l=0;l<bounds.length-1;l++){
    const name=label+(l===0?'−':l===bounds.length-2?'+':'·');
    turns.push({n,kind:'side',axis,l,lo:bounds[l],hi:bounds[l+1],label:name+' 180°',angle:Math.PI,orientation,inverse:turns.length});
  }
}
export const moves=turns;
export function poseVector([x,y,z],q){
  if(q&4){y=-y;z=-z;}
  switch(q&3){
    case 0:return [x,y,z];
    case 1:return [-y,x,z];
    case 2:return [-x,-y,z];
    case 3:return [y,-x,z];
  }
}
function compose(after,before){
  return ((after+(after&4?-before:before))&3)|((after^before)&4);
}
export function singleTurn(part,q,m){
  const {n,lo,hi,orientation}=moves[m];
  const values=pieces[part].vertices.map(v=>dot(poseVector(v,q),n));
  const min=Math.min(...values),max=Math.max(...values);
  if((min<lo-eps&&max>lo+eps)||(min<hi-eps&&max>hi+eps))return null;
  if(min>=lo-eps&&max<=hi+eps)return compose(orientation,q);
  return q;
}
const traffic=pieces.map((p,i)=>Array.from({length:8},(_,q)=>moves.map((_,m)=>singleTurn(i,q,m))));
export const home=()=>pieces.map(()=>0);
export const solved=state=>state.every(q=>q===0);
export const valid=state=>Array.isArray(state)&&state.length===pieces.length&&state.every(q=>Number.isInteger(q)&&q>=0&&q<8);
export const moving=(s,m)=>moves[m]?s.map((q,i)=>Number(traffic[i][q][m]!==q)):null;
export const canTurn=(state,m)=>Boolean(moves[m])&&state.every((q,i)=>traffic[i][q][m]!==null);
export const options=state=>moves.flatMap((_,m)=>canTurn(state,m)?[m]:[]);
export function turn(state,m){return canTurn(state,m)?state.map((q,i)=>traffic[i][q][m]):null;}
