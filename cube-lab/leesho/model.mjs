// Original single-layer Leesho: perpendicular 8- and 10-step tracks
// sharing the two antipodal Y-axis slots.
const radius=1.8;
const point=(a,index,size)=>{
 const t=2*Math.PI*index/size;
 return a===2?[radius*Math.sin(t),-radius*Math.cos(t),0]:[0,-radius*Math.cos(t),-radius*Math.sin(t)];
};
const equator=Array.from({length:8},(_,i)=>point(2,i,8));
const meridian=Array.from({length:10},(_,i)=>point(0,i,10));
export const slots=equator.concat(meridian.slice(1,5),meridian.slice(6));
export const tracks=[[0,8,9,10,11,4,12,13,14,15],[0,1,2,3,4,5,6,7]];
export const moves=[
 {track:0,axis:[1,0,0],radians:Math.PI/5,inverse:1,label:'Meridian +36°',quarter:true},
 {track:0,axis:[1,0,0],radians:-Math.PI/5,inverse:0,label:'Meridian −36°'},
 {track:1,axis:[0,0,1],radians:Math.PI/4,inverse:3,label:'Equator +45°',quarter:true},
 {track:1,axis:[0,0,1],radians:-Math.PI/4,inverse:2,label:'Equator −45°'}
];
export const radiusOfSlot=radius;
export const sphereRadius=radius/Math.cos(Math.PI/10);
export const grooveRadius=sphereRadius*Math.sin(Math.PI/10);
export const home=()=>255; // bit i is green, otherwise orange.
export const solved=s=>s===home();
export function validState(state){
 if(!Number.isInteger(state)||state<0||state>65535)return false;
 let bits=0;
 for(let n=state;n;n&=n-1)bits++;
 return bits===8;
}
export const green=(state,i)=>Boolean(state&(1<<i));
export const moving=(_state,id)=>moves[id]?slots.map((_,i)=>tracks[moves[id].track].includes(i)):null;
export function turn(state,id){
 const move=moves[id];if(!move)return null;
 const route=tracks[move.track],n=route.length,step=id%2?n-1:1;
 let result=state;
 for(const [i,slot] of route.entries()){
  const dest=route[(i+step)%n],bit=1<<dest;
  result=green(state,slot)?result|bit:result&~bit;
 }
 return result;
}
export function scramble(state,length,random=Math.random){
 const out=[];
 for(let i=0;i<length;i++){
  const opt=moves.flatMap((m,id)=>moves[out.at(-1)]?.inverse!==id&&!(i===length-1&&solved(turn(state,id)))?[id]:[]);
  const id=opt[Math.floor(random()*opt.length)];out.push(id);state=turn(state,id);
 }
 return out;
}
