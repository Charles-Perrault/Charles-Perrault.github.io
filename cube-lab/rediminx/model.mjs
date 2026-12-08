import solids from '../more-puzzles/solids.mjs';
import { add, sub, scale, dot, cross } from '../shape-mods/geometry.mjs';
import { rotate } from '../fto/renderer.mjs';

const src=solids.dodecahedron;
const radius=Math.hypot(...src[0][2][0]), mean=p=>scale(p.reduce(add,[0,0,0]),1/p.length);
const key=v=>String(v.map(x=>Math.round(x*1e7))), eps=1e-8;
const external=src.map(([normal,,vertices])=>({normal,vertices:vertices.map(p=>scale(p,1/radius))}));
// Preserve the archived color adjacency: around white are yellow, blue,
// red, green and purple. The lower ring is identified by its two shared
// upper-ring edges. A global rotation of this assignment is immaterial.
const shared=(a,b)=>a.vertices.filter(v=>b.vertices.some(w=>key(v)===key(w))).length;
const neighbors=(i,j)=>i!==j&&shared(external[i],external[j])===2;
const top=external[0].vertices;
const ring=top.map((v,i)=>external.findIndex((f,j)=>j!==0&&[v,top[(i+1)%top.length]].every(w=>f.vertices.some(z=>key(z)===key(w)))));
const palette=Array(12).fill(-1);
palette[0]=0;ring.forEach((f,i)=>palette[f]=i+1);
for(const [i,j,c] of [[2,3,6],[3,4,7],[4,0,8],[0,1,9],[1,2,10]]){
  const f=external.findIndex((_,k)=>palette[k]<0&&neighbors(k,ring[i])&&neighbors(k,ring[j]));
  if(f<0)throw Error('Invalid Rediminx palette adjacency.');
  palette[f]=c;
}
palette[palette.indexOf(-1)]=11;
const vecMap=new Map(external.flatMap(f=>f.vertices).map(v=>[key(v),v]));
export const axes=[...vecMap.values()];

const sides=['W','Y','B','R','G','V','C','A','O','L','P','S'];
export const colors=['#f6f6f3','#f5dd29','#2b56d0','#e2424c','#17954f','#8e3a8c','#ffe5a7','#529edd','#f99234','#73cc49','#e28ccb','#777981'];
const clip=(polygon,a,h,sign)=>polygon.flatMap((p,i)=>{
  const q=polygon[(i+1)%polygon.length], d=sign*(dot(a,p)-h), e=sign*(dot(a,q)-h), out=[];
  if(d>=-eps)out.push(p);
  if((d>eps&&e< -eps)||(d< -eps&&e>eps))out.push(add(p,scale(sub(q,p),d/(d-e))));
  return out;
});
const geom = {ordinary:{cuts:[.79],rise:1.15, layers:['outer']},master:{cuts:[.77,.83],rise:1.175,layers:['inner','outer','wide']}};
const polygonNormal = vertices => {
  const p=cross(sub(vertices[1],vertices[0]),sub(vertices[2],vertices[0]));
  return scale(p,(dot(p,vertices[0])>0?1:-1)/Math.hypot(...p));
};
export function buildGeometry(kind){
  const config=geom[kind];
  if(!config)throw RangeError('Unknown Rediminx geometry.');
  const {cuts,rise,layers}=config;
  const pieceKey=mark=>axes.map(a=>cuts.filter(k=>dot(a,mark)>k).length).join('');
  const triangles=external.flatMap(({vertices},face)=>{
    const apex=scale(mean(vertices),rise);
    return vertices.map((v,i)=>{
      const w=vertices[(i+1)%vertices.length], polygon=[v,w,apex];
      const normal=polygonNormal(polygon);
      return {polygon,normal,face};
    });
  });
  // Keep each triangular sector of the raised face as a rendering patch.
  // Labeled patches also make the imported-state replay maximally explicit.
  const surfaces=triangles.flatMap(({polygon,normal,face},sector)=>{
    let parts=[polygon];
    for(const a of axes)for(const h of cuts)parts=parts.flatMap(p=>{
      const d=p.map(v=>dot(v,a)-h);
      return d.some(x=>x>eps)&&d.some(x=>x< -eps)?[clip(p,a,h,1),clip(p,a,h,-1)]:[p];
    });
    return parts.map(vertices=>{
      const mark=mean(vertices),piece=pieceKey(mark);
      return {vertices,normal,face,piece,mark,sector,moving:piece.split('').some(v=>v!=='0')};
    });
  });
  const contains=({axis,layer},s)=>{
    const k=dot(axes[axis],s.mark);
    return layer==='outer'?k>cuts.at(-1):layer==='inner'?cuts[0]<k&&k<cuts[1]:layer==='wide'&&k>cuts[0];
  };
  const moveList=axes.flatMap((_,axis)=>layers.flatMap(layer=>[-1,1].map(direction=>Object.freeze({axis,layer,direction}))));
  const keyAt=(sector,mark)=>sector+'/'+pieceKey(mark);
  const at=new Map(surfaces.map((s,i)=>[keyAt(s.sector,s.mark),i]));
  const destinations=moveList.map(m=>{
    const a=axes[m.axis],rot=p=>rotate(p,a,m.direction*2*Math.PI/3);
    const sectors=triangles.map(t=>triangles.findIndex(z=>key(z.normal)===key(rot(t.normal))&&
      Math.abs(dot(z.normal,sub(z.polygon[0],rot(t.polygon[0]))))<eps));
    const p=surfaces.map((s,i)=>contains(m,s)?at.get(keyAt(sectors[s.sector],rot(s.mark))):i);
    if(p.some(i=>i===undefined)||new Set(p).size!==surfaces.length)throw Error('Rediminx move map not bijective.');
    return p;
  });
  const seamCount=new Map(), segment=(s,a,b)=>[s.piece,s.face,...[key(a),key(b)].sort()].join('/');
  for(const s of surfaces)for(const [i,v] of s.vertices.entries()){
    const tag=segment(s,v,s.vertices[(i+1)%s.vertices.length]);
    seamCount.set(tag,(seamCount.get(tag)??0)+1);
  }
  for(const s of surfaces)s.lines=s.vertices.map((v,i)=>
    seamCount.get(segment(s,v,s.vertices[(i+1)%s.vertices.length]))===1);
  const poseName=axis=>{
    const f=external.flatMap((p,i)=>p.vertices.some(v=>key(v)===key(axes[axis]))?[sides[palette[i]]]:[]);
    return 'V'+(axis+1)+' ('+f.join('')+')';
  };
  const orbits=[], visited=new Set();
  for(const i of surfaces.keys())if(!visited.has(i)){
    const q=[i];visited.add(i);orbits.push(q);
    for(const s of q)for(const p of destinations)if(!visited.has(p[s])){visited.add(p[s]);q.push(p[s]);}
  }
  return {surfaces,contains,moveList,destinations,poseName,orbits,external,triangles,cuts,layers};
}
export const geometries={ordinary:buildGeometry('ordinary'),master:buildGeometry('master')};
export class Rediminx{
  constructor({kind='ordinary',permutation}={}){
    this.kind=kind; this.geometry=geometries[kind];
    if(!this.geometry)throw RangeError('Unrecognized Rediminx mode.');
    const {surfaces}=this.geometry;
    this.permutation=Array.from(permutation??surfaces.keys());
    if(this.permutation.length!==surfaces.length||new Set(this.permutation).size!==surfaces.length||this.permutation.some(i=>!Number.isInteger(i)||i<0||i>=surfaces.length))
      throw RangeError('Invalid Rediminx sticker permutation.');
  }
  get solved(){return this.permutation.every((i,j)=>i===j);}
  get faces(){return this.geometry.surfaces.map((s,i)=>({...s,color:colors[palette[this.geometry.surfaces[this.permutation[i]].face]]}));}
  snapshot(){return {kind:this.kind,permutation:this.permutation.slice()};}
  turn(move){
    const i=this.geometry.moveList.findIndex(m=>m.axis===move?.axis&&m.layer===move.layer&&m.direction===move.direction);
    if(i<0)return false;
    const next=[];
    this.geometry.destinations[i].forEach((j,k)=>next[j]=this.permutation[k]);
    this.permutation=next;
    return true;
  }
  scramble(random=Math.random,length=34){
    if(!Number.isSafeInteger(length)||length<0)throw RangeError('Enter a nonnegative whole scramble length.');
    const out=[];
    while(out.length<length){
      const a=this.geometry.moveList.filter(m=>m.axis!==out.at(-1)?.axis);
      out.push(a[Math.floor(random()*a.length)]);
    }
    return out;
  }
}
