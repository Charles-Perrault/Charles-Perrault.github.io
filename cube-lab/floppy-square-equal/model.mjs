// Equal angular wedges are cut by four lines through the center. Coordinates
// for logic are integer sectors of 45°; the display alone uses trig. A rigid
// wedge never straddles a cut, even when its square outline has shape shifted.
const mod=x=>((x%8)+8)%8, pi=Math.PI, step=pi/4, height=1/3;
const ray=theta=>{
 const x=Math.cos(theta), y=Math.sin(theta), norm=Math.max(Math.abs(x),Math.abs(y));
 return [x/norm,y/norm];
};
const center=points=>points[0].map((_,i)=>points.reduce((sum,p)=>sum+p[i],0)/points.length);
const colors=[[.9,.18,.21],[.17,.59,.26],[.92,.49,.18],[.15,.36,.82]],dark=[.08,.09,.11];
function geometry(slot){
 const angle=slot*step, a=angle-step/2,b=angle+step/2;
 const outer=[ray(a),...(slot%2?[ray(angle)]:[]),ray(b)];
 const polygon=[[0,0],...outer], faces=[
  {points:polygon.map(p=>[...p,height]),normal:[0,0,1],color:[.96,.83,.14]},
  {points:polygon.toReversed().map(p=>[...p,-height]),normal:[0,0,-1],color:[.94,.94,.91]},
 ];
 polygon.forEach((a,i)=>{
  const b=polygon[(i+1)%polygon.length], dx=b[0]-a[0],dy=b[1]-a[1], len=Math.hypot(dx,dy);
  const normal=[dy/len,-dx/len,0], midpoint=a.map((v,i)=>(v+b[i])/2);
  const edge=midpoint[0]>.999?0:midpoint[1]>.999?1:midpoint[0]<-.999?2:midpoint[1]<-.999?3:-1;
  faces.push({points:[[...a,-height],[...b,-height],[...b,height],[...a,height]],normal,color:colors[edge]??dark});
 });
 return {slot,faces,center:center(faces.flatMap(face=>face.points))};
}
export const pieces=Array.from({length:8},(_,i)=>geometry(i));
const directions=[1,7,3,5]; // Twice the archive normal angles, modulo 360°.
export const moves=directions.flatMap((angle,axis)=>[1,-1].map((side,i)=>({
 angle,side,radians:pi, label:'ABCD'[axis]+(side===1?'+':'−')+' 180°',inverse:2*axis+i,
 axis:[side*Math.cos(angle*pi/8),side*Math.sin(angle*pi/8),0],
})));
export function poseVector([x,y,z],pose){
 if(pose>=8){y=-y;z=-z;}
 const theta=pose%8*step,c=Math.cos(theta),s=Math.sin(theta);
 return [c*x-s*y,s*x+c*y,z];
}
export const home=()=>pieces.map(()=>0);
export const solved=state=>state.every(pose=>pose===0);
export const validState=state=>Array.isArray(state)&&state.length===pieces.length&&state.every(pose=>
 Number.isInteger(pose)&&(pose>=0&&pose<=6&&pose%2===0||pose>=9&&pose<=15&&pose%2===1));
export const position=(piece,pose)=>mod(pose+(pose>=8?-piece:piece));
function positiveSide(position,angle){
 const delta=((2*position-angle)%16+16)%16;
 return delta<4||delta>12;
}
export function moving(state,id){
 const move=moves[id];
 return move?state.map((pose,i)=>positiveSide(position(i,pose),move.angle)===(move.side===1)):null;
}
export function turn(state,id){
 const move=moves[id],flags=moving(state,id);
 if(!flags)return null;
 return state.map((pose,i)=>flags[i]?mod(move.angle-pose)+(pose>=8?0:8):pose);
}
export const key=state=>String.fromCharCode(...state);
export function scramble(state,length,random=Math.random){
 const path=[];
 for(let i=0;i<length;i++){
  const candidates=moves.flatMap((_,id)=>id!==path.at(-1)?[id]:[]);
  const id=candidates[Math.floor(random()*candidates.length)], next=turn(state,id);
  if(i===length-1&&solved(next)){path.push(candidates.find(v=>v!==id));break;}
  path.push(id);state=next;
 }
 return path;
}
