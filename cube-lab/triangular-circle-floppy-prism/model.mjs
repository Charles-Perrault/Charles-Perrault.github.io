// The body and the paired surface discs are both partitioned by the same
// set of three planes. Every region mask except 0b111 is present: the
// symmetric axis vectors sum to zero and the three negative cuts cannot
// all be satisfied at once. D3 poses permute the masks exactly.
const mod=x=>((x%3)+3)%3;
const H=.25, R=.40, CUT=-.1, TAU=2*Math.PI;
const axes=Array.from({length:3},(_,i)=>[Math.sin(i*TAU/3),Math.cos(i*TAU/3),0]);
const palette=[[.15,.60,.29],[.17,.36,.83],[.89,.18,.22]], yellow=[.99,.82,.12],white=[.95,.95,.92],dark=[.08,.09,.11];
const triangle=axes.map(axis=>axis.slice(0,2));
const disc=Array.from({length:96},(_,i)=>[R*Math.sin(TAU*i/96),R*Math.cos(TAU*i/96)]);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const center=points=>points[0].map((_,i)=>points.reduce((s,p)=>s+p[i],0)/points.length);
function trim(polygon,axis,direction){
 const result=[];
 for(let i=0;i<polygon.length;i++){
  const a=polygon[i],b=polygon[(i+1)%polygon.length],da=(dot(a,axis)-CUT)*direction,db=(dot(b,axis)-CUT)*direction;
  if(da<=0)result.push(a);
  if((da<0&&db>0)||(da>0&&db<0))result.push(a.map((v,i)=>v+(b[i]-v)*da/(da-db)));
 }
 return result;
}
function shape(mask,cap){
 let polygon=cap?disc:triangle;
 axes.forEach((axis,i)=>{polygon=trim(polygon,axis,mask&(1<<i)?1:-1);});
 if(polygon.length<3)throw Error('Missing circle-prism cell.');
 const h=cap?H+.003:H;
 const centroid=center(polygon);
 const inset=cap?polygon.map(vertex=>vertex.map((value,i)=>.95*value+.05*centroid[i])):polygon;
 const faces=[
  {points:inset.map(p=>[...p,h+(cap?.001:0)]),normal:[0,0,1],color:yellow},
  {points:inset.toReversed().map(p=>[...p,-h-(cap?.001:0)]),normal:[0,0,-1],color:white},
 ];
 if(cap)faces.push(
   {points:polygon.map(p=>[...p,h]),normal:[0,0,1],color:dark},
   {points:polygon.toReversed().map(p=>[...p,-h]),normal:[0,0,-1],color:dark},
 );
 if(!cap)for(let i=0;i<polygon.length;i++){
  const a=polygon[i],b=polygon[(i+1)%polygon.length], length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(length<1e-9)continue;
  const normal=[(a[1]-b[1])/length,(b[0]-a[0])/length,0];
  const edge=triangle.findIndex((start,j)=>{
   const end=triangle[(j+1)%3];
   return [a,b].every(p=>Math.abs((end[0]-start[0])*(p[1]-start[1])-(end[1]-start[1])*(p[0]-start[0]))<1e-8);
  });
  faces.push({points:[[...a,-h],[...b,-h],[...b,h],[...a,h]],normal,color:palette[edge]??dark});
 }
 return {mask,cap,faces,center:center(faces.flatMap(face=>face.points))};
}
export const pieces=[false,true].flatMap(cap=>Array.from({length:7},(_,mask)=>shape(mask,cap)));
const movedMask=(mask,pose)=>{
 let flags=0;
 for(let i=0;i<3;i++)if(mask&(1<<i))flags|=1<<mod((pose>=3?-i:i)-pose%3);
 return flags;
};
const maskAt=pieces.map(({mask})=>Array.from({length:6},(_,i)=>movedMask(mask,i)));
export const moves=axes.flatMap((axis,i)=>[true,false].map(small=>({
 axis,side:i,small,radians:Math.PI,label:'ABC'[i]+(small?'−':'+' )+' 180°',inverse:i*2+Number(!small),
}))).concat({axis:[0,0,1],axial:1,radians:TAU/3,label:'Ring 120°',inverse:7},
 {axis:[0,0,1],axial:-1,radians:-TAU/3,label:'Ring −120°',inverse:6});
export function poseVector([x,y,z],pose){
 if(pose>=3){x=-x;z=-z;}
 const theta=pose%3*TAU/3,c=Math.cos(theta),s=Math.sin(theta);
 return [c*x-s*y,s*x+c*y,z];
}
export const home=()=>pieces.map(()=>0);
export const solved=state=>state.every(v=>v===0);
export const validState=state=>Array.isArray(state)&&state.length===pieces.length&&state.every(v=>Number.isInteger(v)&&v>=0&&v<6);
export function moving(state,id){
 const move=moves[id];
 if(!move)return null;
 return state.map((pose,i)=>move.axial?!pieces[i].cap:Boolean(maskAt[i][pose]&(1<<move.side))===move.small);
}
export function turn(state,id){
 const move=moves[id], flags=moving(state,id);
 if(!flags)return null;
 return state.map((pose,i)=>{
  if(!flags[i])return pose;
  return move.axial?mod(pose+move.axial)+(pose>=3?3:0):mod(-2*move.side-pose)+(pose>=3?0:3);
 });
}
export const key=state=>String.fromCharCode(...state);
export function scramble(state,length,random=Math.random){
 const sequence=[];
 for(let i=0;i<length;i++){
  const candidates=moves.flatMap((_,i)=>moves[sequence.at(-1)]?.inverse!==i?[i]:[]);
  const id=candidates[Math.floor(random()*candidates.length)],next=turn(state,id);
  if(i===length-1&&solved(next)){sequence.push(candidates.find(index=>index!==id));break;}
  state=next;sequence.push(id);
 }
 return sequence;
}
