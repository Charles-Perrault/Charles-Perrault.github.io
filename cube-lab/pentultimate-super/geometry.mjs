import {add,sub,cross,dot,scale} from '../shape-mods/geometry.mjs';
import {centers,marks,shell,stickers} from './model.mjs';
const unit=p=>scale(p,1/Math.hypot(...p));
// Archive: original dodeca R=.7, added pentagonal pyramids R=1.006,
// then keep only the slice from the base inradius to .02 above it.
const inradius=Math.sqrt((5+2*Math.sqrt(5))/15);
const apex=1.006/.7, baseZ=apex/Math.sqrt(5);
const rawBaseR=baseZ*Math.sqrt(1-inradius**2)/inradius;
const levels=[inradius,inradius+.02/.7];
const radius=z=>rawBaseR*(apex-z)/(apex-baseZ);
const palette=['#f6f5ec','#f6d431','#ed4553','#8450c2','#ec8a30','#2d8fc1','#37a65c','#ef8da8','#5bcbd3','#83b847','#ffe1a8','#72798f'];
function point(n,u,v,angle,z){
 return add(scale(n,z),scale(add(scale(u,Math.cos(angle)),scale(v,Math.sin(angle))),radius(z)));
}
export const sidePolygons=marks.map(({pos,neighbor,axis},index)=>{
 const u=unit(sub(neighbor,scale(axis,dot(axis,neighbor)))), v=cross(axis,u);
 const [bot,top]=levels.map(z=>[-1,1].map(i=>point(axis,u,v,i*Math.PI/5,z)));
 const vertices=[bot[0],bot[1],top[1],top[0]];
 const normal=unit(cross(sub(vertices[1],vertices[0]),sub(vertices[3],vertices[0])));
 return {vertices,normal,index,pos};
});
export const tops=centers.map(pos=>{
 const n=stickers[pos].normal;
 const ring=sidePolygons.filter(p=>p.pos===pos);
 const vertices=ring.map(p=>p.vertices[3]);
 return {pos,normal:n,vertices};
});
for(const {vertices,pos} of sidePolygons){
 const bit=stickers[pos].bits;
 if(vertices.some(p=>shell.some((f,i)=>(bit&(1<<i)?1:-1)*dot(f.normal,p)<-1e-8)))
   throw Error('The Super cap is not retained wholly in its center body.');
}
export function centerArt(puzzle){
 const modelFaces=puzzle.faces;
 return [
   ...sidePolygons.map(({index,...s})=>({...s,color:palette[marks[puzzle.markers[index]].face]})),
   ...tops.map(s=>({...s,color:modelFaces[s.pos].color}))
 ];
}
