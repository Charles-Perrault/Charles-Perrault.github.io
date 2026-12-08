import {key} from '../hexashift/solid.mjs';
import {product,qangle} from '../hexashift/model.mjs';
import {algebra as geometry,axes,planes,pieces as source,poseVector,signatures} from '../circle-master-pyraminx/model.mjs';
export {axes,planes,signatures};
export const variants=Object.freeze({A:[1,2,1,2],B:[1,2,2,2],C:[1,2,1,1]});
export const mode=['A','B','C'].find(v=>v===new URLSearchParams(globalThis.location?.search).get('mode')?.toUpperCase())??'A';
const attached=variants[mode];
export const pieces=source.map(piece=>({...piece,faces:piece.faces.map(f=>({...f,mark:f.mark&&attached[f.color]===2}))}));
export const moves=axes.flatMap((n,axis)=>{
 const tied=attached[axis];
 return [[0,tied],[tied===1?2:1],[3],[4]].flatMap((layers,group)=>[1,-1].map((steps,j)=>({
  n,axis,layers,steps,angle:steps*2*Math.PI/3,follows:layers.includes(2),
  label:'ABCD'[axis]+[' Ring',tied===1?' Core':' Base',' Middle',' Tip'][group]+(j?"′":''),
  inverse:axis*8+group*2+(j^1),
 })));
});
const frames=[[1,0,0,0]],ids=new Map([[key(frames[0]),0]]);
for(const q of frames)for(const {n,angle} of moves){
 const x=product(qangle(n,angle),q),k=key(x);
 if(!ids.has(k)){ids.set(k,frames.length);frames.push(x);}
}
if(frames.length!==12)throw Error('Expected twelve rotating principal frames');
const multiply=frames.map(a=>frames.map(b=>ids.get(key(product(a,b)))));
const rotation=moves.map(m=>ids.get(key(qangle(m.n,m.angle))));
export const worldVector=(state,p,o=0)=>poseVector(p,multiply[state[pieces.length]][o]);
const affected=(tags,m)=>m.layers.includes(Number(tags[m.axis]));
export const home=()=>pieces.map(()=>0).concat(0);
export const solved=s=>s.slice(0,-1).every(o=>o===0);
export const valid=s=>Array.isArray(s)&&s.length===pieces.length+1&&s.every(q=>Number.isInteger(q)&&q>=0&&q<12)&&
 new Set(s.slice(0,-1).map((q,i)=>Number(pieces[i].circle)+':'+signatures[i][q])).size===pieces.length;
export function moving(s,i){
 const m=moves[i];return m?pieces.map((_,j)=>affected(signatures[j][s[j]],m)):null;
}
export const canTurn=(s,i)=>Boolean(moving(s,i)?.some(Boolean));
export const legal=s=>moves.flatMap((_,i)=>canTurn(s,i)?[i]:[]);
function nextPose(o,i,moved){
 // Rotor normalization: when the axis frame follows the move, a physically
 // moving piece stays put relative to that frame; the rest move in reverse.
 const map=moves[i].follows?(moved?null:moves[i].inverse):(moved?i:null);
 return map===null?o:multiply[rotation[map]][o];
}
export function turn(s,i){
 const f=moving(s,i);if(!f?.some(Boolean))return null;
 const frame=s[pieces.length],nextFrame=moves[i].follows?multiply[frame][rotation[i]]:frame;
 return f.map((moved,j)=>nextPose(s[j],i,moved)).concat(nextFrame);
}
const {kinds,base}=geometry;
const maps=moves.map((m,i)=>Uint16Array.from({length:kinds.length*12},(_,p)=>{
 const kind=Math.floor(p/12),q=p%12;
 return kind*12+nextPose(q,i,affected(kinds[kind].signs[q],m));
}));
for(const [i,map] of maps.entries())if(new Set(map).size!==map.length||map.some((v,j)=>maps[moves[i].inverse][v]!==j))throw Error('Illegal Crazy Master slot permutation');
export const algebra={maps,base,kinds};
export const pointers=s=>base.map((p,i)=>Math.floor(p/12)*12+multiply[s[i]][p%12]);
