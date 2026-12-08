import { dinoCorners as corners, dinoCornerName as cornerName, dinoColors as colors, rotateDinoVector as rotate } from '../dino-cube/model.mjs';
import { add, scale, sub, dot, cross } from '../shape-mods/geometry.mjs';
export { corners, cornerName, colors };
const axes=[0,1,2];
const normals=axes.flatMap(j=>[-1,1].map(s=>axes.map(i=>i===j?s:0)));
export const cut=4/3, tipCut=8/3;
const epsilon=1e-8;
const positiveAxes=corners.filter(c=>c[2]>0);
const clip=(vertices,axis,plane,sign)=>vertices.flatMap((v,i)=>{
  const w=vertices[(i+1)%vertices.length], d=sign*(dot(v,axis)-plane), e=sign*(dot(w,axis)-plane);
  const out=[];
  if(d>=-epsilon)out.push(v);
  if(d*e<0 && Math.abs(d)>epsilon&&Math.abs(e)>epsilon)out.push(add(v,scale(sub(w,v),d/(d-e))));
  return out;
});
const mean=ps=>scale(ps.reduce(add,[0,0,0]),1/ps.length);
const layerKey=p=>positiveAxes.map(c=>{
  const d=dot(c,p);
  return d>cut?3:d>0?2:d> -cut?1:0;
}).join('');
const atKey=(n,p)=>String(n)+':'+layerKey(p);
export const faces = Object.freeze(normals.flatMap((normal,face)=>{
  const i=normal.findIndex(v=>v!==0);
  const u=axes.map(j=>j===(i+1)%3?1:0), v=cross(normal,u);
  let polys=[[sub(sub(normal,u),v),add(sub(normal,v),u),add(add(normal,u),v),add(sub(normal,u),v)]];
  for(const axis of positiveAxes)for(const plane of [-cut,0,cut]){
    polys=polys.flatMap(p=>{
      const vals=p.map(v=>dot(v,axis)-plane);
      return vals.some(d=>d>epsilon)&&vals.some(d=>d< -epsilon)?
        [clip(p,axis,plane,1),clip(p,axis,plane,-1)]:[p];
    });
  }
  return polys.map(vertices=>Object.freeze({vertices,normal,face,mark:mean(vertices)}));
}));
export const layers = ['outer','inner','wide'];
export function contains({corner,layer},sticker){
  const d=dot(corners[corner],sticker.mark);
  return layer==='tip'?d>tipCut:layer==='ring'?d>cut&&d<tipCut:layer==='outer'?d>cut:layer==='inner'?d>0&&d<cut:layer==='wide'?d>0:false;
}
export const moves=Object.freeze(corners.flatMap((_,corner)=>layers.flatMap(layer=>[-1,1].map(direction=>
  Object.freeze({corner,layer,direction})))));
const byMark=new Map(faces.map((s,i)=>[atKey(s.normal,s.mark),i]));
if(byMark.size!==faces.length)throw Error('Duplicate Skewb Compy facelet.');
export const destinations=moves.map(m=>{
  const p=faces.map((s,i)=>contains(m,s)?byMark.get(atKey(rotate(s.normal,m.corner,m.direction),rotate(s.mark,m.corner,m.direction))):i);
  if(p.some(i=>i===undefined)||new Set(p).size!==faces.length)throw Error('Invalid Skewb Compy move geometry.');
  return p;
});
const home=faces.map((_,i)=>i);
export function moveIndex(move){
  if(!Number.isInteger(move?.corner)||!corners[move.corner]||
    !layers.includes(move.layer)||![-1,1].includes(move.direction))return -1;
  return 6*move.corner+2*layers.indexOf(move.layer)+Number(move.direction>0);
}
export class SkewbCompy {
  constructor(permutation=home){
    if(permutation.length!==faces.length||new Set(permutation).size!==faces.length||
      !Array.from(permutation).every(i=>Number.isInteger(i)&&i>=0&&i<faces.length))throw RangeError('Invalid Skewb Compy sticker permutation.');
    this.permutation=Array.from(permutation);
  }
  snapshot(){return {permutation:this.permutation.slice()};}
  get solved(){return this.permutation.every((x,i)=>x===i);}
  get faces(){return faces.map((f,i)=>({...f,color:colors[faces[this.permutation[i]].face]}));}
  turn(move){
    const k=moveIndex(move);
    if(k<0)return false;
    const next=[];
    destinations[k].forEach((j,i)=>{next[j]=this.permutation[i];});
    this.permutation=next;
    return true;
  }
  scramble(random=Math.random,length=30){
    if(!Number.isSafeInteger(length)||length<0)throw RangeError('Enter a nonnegative whole scramble length.');
    const result=[];
    while(result.length<length){
      const pool=moves.filter(m=>m.corner!==result.at(-1)?.corner);
      result.push(pool[Math.floor(random()*pool.length)]);
    }
    return result;
  }
}
export const stickerOrbits=(()=>{
  const seen=new Set(), out=[];
  for(const start of home){
    if(seen.has(start))continue;
    const q=[start];seen.add(start);out.push(q);
    for(const i of q)for(const p of destinations)if(!seen.has(p[i])){
      seen.add(p[i]);q.push(p[i]);
    }
  }
  return out;
})();
export const pieceOf=faces.map(f=>layerKey(f.mark));

// The extra two planes in pCubes' base XML split the eight physical tips
// again. Keep their stickers separately so the physical bandaged-tip model
// and the literal six-band pCubes model cannot leak actions into one another.
export const archiveFaces=Object.freeze(faces.flatMap((f,id)=>{
  const corner=corners.findIndex(c=>f.vertices.some(v=>String(v)===String(c)));
  if(corner<0)return [{...f,id,tip:false}];
  return [-1,1].map(sign=>{
    const vertices=clip(f.vertices,corners[corner],tipCut,sign);
    return {...f,id,corner,tip:sign===1,vertices,mark:mean(vertices)};
  });
}));
const tipFaces=archiveFaces.filter(f=>f.tip);
const tipHome=tipFaces.map((_,i)=>i);
const tipIndex=new Map(tipFaces.map((f,i)=>[f.id,i]));
export const archiveLayers=['tip','ring','outer','inner','wide'];
export const archiveMoves=Object.freeze(corners.flatMap((_,corner)=>archiveLayers.flatMap(layer=>[-1,1].map(direction=>Object.freeze({corner,layer,direction})))));
const tipAt=new Map(tipFaces.map((f,i)=>[f.normal+':'+f.corner,i]));
export const tipMaps=archiveMoves.map(m=>tipFaces.map((s,i)=>{
  if(!contains(m,s))return i;
  const v=rotate(corners[s.corner],m.corner,m.direction);
  const c=corners.findIndex(c=>String(c)===String(v));
  return tipAt.get(rotate(s.normal,m.corner,m.direction)+':'+c);
}));
if(tipFaces.length!==24||archiveFaces.length!==150||
  tipMaps.some(p=>p.some(i=>i===undefined)||new Set(p).size!==24))throw Error('Invalid archived Skewb Compy tip geometry.');
export class ArchivedSkewbCompy extends SkewbCompy {
  constructor(permutation,tips=tipHome){
    super(permutation);
    if(tips.length!==24||new Set(tips).size!==24||
      !Array.from(tips).every(i=>Number.isInteger(i)&&i>=0&&i<24))throw RangeError('Invalid archived Skewb Compy tip permutation.');
    this.tips=Array.from(tips);
  }
  snapshot(){return {...super.snapshot(),tips:this.tips.slice()};}
  get solved(){return super.solved&&this.tips.every((x,i)=>x===i);}
  get faces(){
    return archiveFaces.map(f=>({...f,color:f.tip?colors[tipFaces[this.tips[tipIndex.get(f.id)]].face]:
      colors[faces[this.permutation[f.id]].face]}));
  }
  turn(move){
    const layer=archiveLayers.indexOf(move?.layer);
    if(!Number.isInteger(move?.corner)||!corners[move.corner]||layer<0||![-1,1].includes(move.direction))return false;
    if(move.layer!=='tip')super.turn(move.layer==='ring'?{...move,layer:'outer'}:move);
    const index=10*move.corner+2*layer+Number(move.direction>0), next=[];
    tipMaps[index].forEach((j,i)=>{next[j]=this.tips[i];});
    this.tips=next;
    return true;
  }
  scramble(random=Math.random,length=30){
    if(!Number.isSafeInteger(length)||length<0)throw RangeError('Enter a nonnegative whole scramble length.');
    const result=[];
    while(result.length<length){
      const pool=archiveMoves.filter(m=>m.corner!==result.at(-1)?.corner);
      result.push(pool[Math.floor(random()*pool.length)]);
    }
    return result;
  }
}
export const capSlots=corners.map((_,c)=>tipFaces.flatMap((f,i)=>f.corner===c?[i]:[]));
