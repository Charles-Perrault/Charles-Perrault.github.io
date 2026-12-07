// Vecsei / Meffert Dogic (12 vertex colors). See the first-hand disassembly
// and cut description: https://www.jaapsch.net/puzzles/dogic.htm
export const add = (a,b) => a.map((x,i) => x+b[i]);
export const sub = (a,b) => a.map((x,i) => x-b[i]);
export const scale = (a,k) => a.map(x => k*x);
export const dot = (a,b) => a.reduce((t,x,i) => t+x*b[i],0);
export const cross = ([x,y,z],[a,b,c]) => [y*c-z*b,z*a-x*c,x*b-y*a];
const length = a => Math.sqrt(dot(a,a));
const unit = a => scale(a,1/length(a));
export function rotate(p,axis,angle) {
  const c=Math.cos(angle), s=Math.sin(angle);
  return add(add(scale(p,c),scale(cross(axis,p),s)),scale(axis,dot(axis,p)*(1-c)));
}
const phi=(1+Math.sqrt(5))/2;
export const vertices=[-1,1].flatMap(i=>[-1,1].flatMap(j=>
  [[0,i,j*phi],[j*phi,0,i],[i,j*phi,0]])).map(unit);
export const axes=Array.from('ABCDEFGHIJKL');
export const colors=['#eee8e1','#cc3237','#312fbc','#22a55e','#b96516','#fadc2d',
  '#dd77b4','#67dedb','#775b38','#774699','#a0cb42','#478add'];
const adjacent=(i,j)=>Math.abs(dot(vertices[i],vertices[j])-1/Math.sqrt(5))<1e-8;
export const faces=[];
for(let a=0;a<12;a++)for(let b=a+1;b<12;b++)for(let c=b+1;c<12;c++){
  if(!adjacent(a,b)||!adjacent(a,c)||!adjacent(b,c))continue;
  const [p,q,r]=[a,b,c].map(i=>vertices[i]);
  faces.push(dot(cross(sub(q,p),sub(r,p)),p)>0?[a,b,c]:[a,c,b]);
}
const mid=(p,q)=>scale(add(p,q),.5);
function makeSticker(face,corner,tip){
  const verticesOfFace=faces[face], vertex=verticesOfFace[corner];
  const p=vertices[vertex],q=vertices[verticesOfFace[(corner+1)%3]],r=vertices[verticesOfFace[(corner+2)%3]];
  const normal=unit(add(add(p,q),r)), m=mid(p,q), n=mid(p,r);
  return {face,corner,vertex,tip,normal,polygon:tip?[p,m,n]:[scale(add(add(p,q),r),1/3),n,m]};
}
export const stickers=[true,false].flatMap(tip=>faces.flatMap((_,f)=>
  [0,1,2].map(c=>makeSticker(f,c,tip))));
export const createState=()=>Uint8Array.from(stickers,({vertex})=>vertex);
export const isSolved=state=>state?.length===120 && stickers.every(({vertex},i)=>state[i]===vertex);
export const inLayer=(sticker,{axis,tip})=>tip ? sticker.tip&&sticker.vertex===axis : faces[sticker.face].includes(axis);
export const moves=axes.flatMap((_,axis)=>[false,true].flatMap(tip=>[1,-1,2,-2].map(direction=>{
  const angle=-direction*2*Math.PI/5;
  const rotation=vertices.map(p=>{
    const q=rotate(p,vertices[axis],angle);
    return vertices.findIndex(v=>dot(q,v)>1-1e-8);
  });
  const map=Uint8Array.from(stickers,(sticker,i)=>{
    if(!inLayer(sticker,{axis,tip}))return i;
    const rotated=faces[sticker.face].map(v=>rotation[v]);
    const face=faces.findIndex(f=>rotated.every(v=>f.includes(v)));
    return (sticker.tip?0:60)+3*face+faces[face].indexOf(rotation[sticker.vertex]);
  });
  return {axis,tip,direction,map};
})));
const directionIndex=[1,-1,2,-2];
export function moveId({axis,tip,direction}){
  const code=directionIndex.indexOf(direction);
  return Number.isInteger(axis)&&axis>=0&&axis<12&&typeof tip==='boolean'&&code>=0 ?
    8*axis+4*Number(tip)+code : -1;
}
export const inverseId=id=>id^1;
export function turn(state,move){
  const current=moves[moveId(move)];
  if(!current)return false;
  const copy=state.slice();
  current.map.forEach((to,from)=>{state[to]=copy[from];});
  return true;
}
export function namedMove({axis,tip,direction}){
  return (tip?'t':'')+axes[axis]+(Math.abs(direction)===2?'2':'')+(direction<0?'′':'');
}
export function scramble(random=Math.random,length=55){
  const sequence=[];
  while(sequence.length<length){
    const {axis,tip,direction}=moves[Math.floor(random()*moves.length)];
    if(axis!==sequence.at(-1)?.axis)sequence.push({axis,tip,direction});
  }
  return sequence;
}
