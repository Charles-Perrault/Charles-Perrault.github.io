// Six intersections of three orthogonal 12-slot bands; archive colors by
// its Move1 (Y), Move2 (X), and Move3 (Z) construction commands.
const paletteByAxis=[
 [-1,2,5,5,5,3,-1,3,4,4,4,2],
 [-1,5,0,-1,0,4,-1,4,1,-1,1,5],
 [2,2,0,0,0,3,3,3,1,1,1,2]
];
export const palette=[[.92,.03,.045],[1,.385,.03],[.13,.29,.87],[.045,.64,.22],[.99,.87,.085],[.98,.98,.975]];
const axisVectors=[[1,0,0],[0,1,0],[0,0,1]];
const sphereRadius=1.93;
export const grooveRadius=sphereRadius*.25;
export {sphereRadius};
const radius=sphereRadius*1.005;
function spin([x,y,z],a,k){
 const t=Math.PI/6*k,c=Math.cos(t),s=Math.sin(t);
 return a===0?[x,c*y-s*z,s*y+c*z]:a===1?[c*x+s*z,y,c*z-s*x]:[c*x-s*y,s*x+c*y,z];
}
const initial=[[0,-radius,0],[0,0,radius],[0,-radius,0]];
const idOf=p=>p.map(x=>Math.round(x*1e7)).join(',');
const bySlot=new Map(), goals=[];
export const slots=[];
export const tracks=axisVectors.map((_,a)=>Array.from({length:12},(_,k)=>{
 const p=spin(initial[a],a,-k),key=idOf(p);
 if(!bySlot.has(key)){bySlot.set(key,slots.length);slots.push(p);goals.push(undefined);}
 const slot=bySlot.get(key),color=paletteByAxis[a][k];
 if(color>=0){
  if(goals[slot]!==undefined)throw Error('Double placed Volleyball tile.');
  goals[slot]=color;
 }
 return slot;
}));
if(slots.length!==30||goals.some(c=>c===undefined))throw Error('Incomplete Volleyball slot layout.');
export const colorOf=piece=>goals[piece];
export const antipodes=slots.map(p=>bySlot.get(idOf(p.map(x=>-x))));
export const moves=axisVectors.flatMap((axis,a)=>[1,-1].map((dir,b)=>({
 track:a,axis,radians:dir*Math.PI/6,label:`${'XYZ'[a]} ${dir===1?'+':'−'}30°`,
 inverse:a*2+1-b,quarter:b===0,dir
})));
export const home=()=>slots.map((_,i)=>i);
export const solved=s=>s.every((piece,i)=>goals[piece]===goals[i]);
export const validState=s=>Array.isArray(s)&&s.length===30&&s.every(piece=>Number.isInteger(piece)&&piece>=0&&piece<30)&&
 new Set(s).size===30&&s.every((piece,i)=>antipodes[piece]===s[antipodes[i]]);
export const moving=(_state,id)=>moves[id]?slots.map((_,i)=>tracks[moves[id].track].includes(i)):null;
export const permutations=moves.map(({track,dir})=>{
 const p=Uint16Array.from(home()),path=tracks[track];
 for(const [i,slot] of path.entries())p[slot]=path[(i-dir+12)%12];
 return p;
});
export function turn(s,id){
 const p=permutations[id];if(!p)return null;
 const next=s.slice();
 p.forEach((where,from)=>next[where]=s[from]);
 return next;
}
export function scramble(state,length,random=Math.random){
 const out=[];
 for(let i=0;i<length;i++){
  const options=moves.flatMap((move,id)=>id!==moves[out.at(-1)]?.inverse&&!(i===length-1&&solved(turn(state,id)))?[id]:[]);
  const id=options[Math.floor(random()*options.length)];out.push(id);state=turn(state,id);
 }
 return out;
}
