import { add,sub,cross,dot,scale } from '../shape-mods/geometry.mjs';
export { add,sub,cross,dot,scale };
export const unit=p=>scale(p,1/Math.hypot(...p));
export const center=points=>scale(points.reduce(add,[0,0,0]),1/points.length);
export const rotate=(p,n,a)=>add(add(scale(p,Math.cos(a)),scale(cross(n,p),Math.sin(a))),scale(n,dot(n,p)*(1-Math.cos(a))));
export const axes=[];
for(let i=0;i<3;i++)for(const a of [-1,1])for(const b of [-1,1]){
 const v=[a,b,0];axes.push(v.slice(i).concat(v.slice(0,i)));
}
for(const a of [-1,1])for(const b of [-1,1])for(const c of [-1,1])axes.push([a,b,c]);
export const normals=axes.map(unit);
export const planes=normals.map((n,i)=>({n,d:i<12?.89:.84}));
export const adjacent=(a,b)=>dot(axes[a],axes[b])===2;
const maskInfo=[{type:'core',axis:null,mask:0}];
for(let i=0;i<20;i++)maskInfo.push({type:i<12?'edge-cap':'vertex-cap',axis:i,mask:1<<i});
for(let e=0;e<12;e++)for(let c=12;c<20;c++)if(adjacent(e,c))
 maskInfo.push({type:'lens',edge:e,corner:c,mask:(1<<e)|(1<<c)});
export const info=maskInfo;
export const lensSlots=info.flatMap((p,i)=>p.type==='lens'?[i]:[]);
export const slotFor=new Map(info.map(({mask},i)=>[mask,i]));
export const basis=[[1,0,0],[0,1,0],[0,0,1]];
export const transform=(m,p)=>basis.map((_,i)=>p[0]*m[0][i]+p[1]*m[1][i]+p[2]*m[2][i]);
export const rotateBasis=(a,d)=>basis.map(p=>rotate(p,normals[a],a<12?Math.PI:d*2*Math.PI/3).map(x=>Math.round(x)||0));
export const moveDefs=axes.flatMap((_,axis)=>(axis<12?[1]:[1,-1]).map(direction=>({axis,direction})));
const records=[],at=new Map();
function intern(m){
 const key=m.flat().join(',');
 if(!at.has(key)){at.set(key,records.length);records.push(m);}
 return at.get(key);
}
intern(basis);
export const rotor=moveDefs.map(({axis,direction})=>{
 const matrix=rotateBasis(axis,direction);
 return {matrix,axis,direction,pose:intern(matrix)};
});
const touch=[];
for(let i=0;i<records.length;i++){
 const m=records[i];
 touch.push(rotor.map(({matrix})=>intern(m.map(p=>transform(matrix,p)))));
}
export const orientations=records;
const axisId=new Map(axes.map((a,i)=>[a.join(','),i]));
export const poseSlot=records.map(m=>Uint8Array.from(info,({mask})=>{
 let next=0;
 for(let i=0;i<20;i++)if(mask&(1<<i)){
    const j=axisId.get(transform(m,axes[i]).join(','));
    next|=1<<j;
 }
 const id=slotFor.get(next);
 if(id===undefined)throw Error('A Junior Flower slot did not close under cube rotations.');
 return id;
}));
export const transition=touch;
