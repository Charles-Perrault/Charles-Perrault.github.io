import { add, cross, dot, rotate, scale } from '../pyraminx/renderer.mjs';
const sub = (a,b) => add(a,scale(b,-1));
const unit = v => scale(v,1/Math.hypot(...v));
const phi=(1+Math.sqrt(5))/2, radius=Math.hypot(1,phi);
const vertices=[];
for(const a of [-1,1]) for(const b of [-phi,phi]) vertices.push([0,a,b],[a,b,0],[b,0,a]);
const points=vertices.map(v=>scale(v,1/radius));
const faces=[];
for(let i=0;i<12;i++) for(let j=i+1;j<12;j++) for(let k=j+1;k<12;k++) {
 const p=[points[i],points[j],points[k]];
 if(![[0,1],[1,2],[2,0]].every(([a,b])=>Math.abs(Math.hypot(...sub(p[a],p[b]))-2/radius)<1e-8)) continue;
 let normal=unit(cross(sub(p[1],p[0]),sub(p[2],p[0])));
 if(dot(normal,p[0])<0){normal=scale(normal,-1); [p[1],p[2]]=[p[2],p[1]];}
 faces.push({normal,polygon:p});
}
// Twizzle's i f 0.7 convention uses the inradius as its unit.
const cutDepth=0.7*dot(faces[0].normal,faces[0].polygon[0]);
export const inTurningLayer = (sticker, move) => dot(sticker.center, move.normal) >= cutDepth + 1e-8;
function cut(poly,normal,height) {
 const ds=poly.map(p=>dot(p,normal)-height);
 if(Math.min(...ds)>=-1e-9 || Math.max(...ds)<=1e-9)return [poly];
 const pos=[],neg=[];
 for(let i=0;i<poly.length;i++) {const j=(i+1)%poly.length,a=poly[i], da=ds[i],db=ds[j];
  if(da>=-1e-9)pos.push(a); if(da<=1e-9)neg.push(a);
  if(da*db<0 && Math.min(Math.abs(da),Math.abs(db))>1e-9){const p=add(a,scale(sub(poly[j],a),da/(da-db)));pos.push(p);neg.push(p);}
 }
 return [pos,neg];
}
const center=poly=>scale(poly.reduce((s,p)=>add(s,p),[0,0,0]),1/poly.length);
export function radiolarian() {
 const stickers=faces.flatMap(({normal,polygon},face)=>{
  let polys=[polygon]; for(const f of faces)polys=polys.flatMap(p=>cut(p,f.normal,cutDepth));
  return polys.map(polygon=>({face,normal,polygon,center:center(polygon)}));
 });
 const home=Uint8Array.from(stickers,s=>s.face),state=home.slice(),buffer=home.slice();
 const moves=faces.map(({normal},i)=>({normal,name:`Face ${i+1}`,order:3})),perms=new WeakMap();
 function permutation(move) {
  if(perms.has(move))return perms.get(move);
  const from=[],to=[],used=new Set();
  for(let i=0;i<stickers.length;i++) {const s=stickers[i];if(!inTurningLayer(s,move))continue;
   const target=rotate(s.center,move.normal,2*Math.PI/3);
   const id=stickers.findIndex(t=>Math.hypot(...sub(t.center,target))<1e-7);
   if(id<0||used.has(id))throw new Error('Invalid face-turn geometry.');
   from.push(i);to.push(id);used.add(id);
  }
  if(from.length!==used.size || from.some(id=>!used.has(id)))throw new Error('Face turn is not a closed permutation.');
  const pair=[from,to];perms.set(move,pair);return pair;
 }
 const identities=Uint16Array.from(stickers,(_,id)=>id), identityBuffer=identities.slice();
 return {stickers,moves,home,state,identities,permutation,
  reset(){state.set(home);identities.forEach((_,id)=>{identities[id]=id;});},
  turn(move,direction){
   const p=permutation(move),src=direction>0?p[0]:p[1],dst=direction>0?p[1]:p[0];
   for(let i=0;i<src.length;i++){buffer[i]=state[src[i]];identityBuffer[i]=identities[src[i]];}
   for(let i=0;i<src.length;i++){state[dst[i]]=buffer[i];identities[dst[i]]=identityBuffer[i];}
  },
 };
}
