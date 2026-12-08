import { capRaw,shell,plates,trims,pieces,cross,dot,sub } from './geometry.mjs';

const detents=[0,1,2,3,4], ints=v=>v.map(BigInt);
const index=new Map(), fromPose=new WeakMap();
function num(n,k){
 const bits=n<0n?(-n).toString(2).length:n.toString(2).length;
 if(bits<950&&k<600)return Number(n)/3**k;
 const d=3n**BigInt(k);
 return Number((n*2n**65n)/d)/2**65;
}
function intern(n,k){
 while(k&&n.every(x=>x%3n===0n)){n=n.map(x=>x/3n);k--;}
 const key=k+':'+n.join(',');
 let data=index.get(key);
 if(!data){
   const p=n.map(x=>num(x,k)),pose=Array.from({length:3},(_,i)=>p.slice(i*3,i*3+3));
   data={n,k,pose,id:index.size};index.set(key,data);fromPose.set(pose,data);
 }
 return data;
}
export const identity=intern([1n,0n,0n,0n,1n,0n,0n,0n,1n],0);
export const exactOf=p=>{
 const o=fromPose.get(p);if(!o)throw Error('Not a lossless Flower Copter orientation.');return o;
};
export const encodePose=p=>{const {k,n}=exactOf(p);return [k,...n.map(x=>x.toString())];};
export function decodePose(p){
 if(!Array.isArray(p)||p.length!==10||!Number.isSafeInteger(p[0])||p[0]<0||p[0]>2048||
 p.slice(1).some(x=>typeof x!=='string'||!/^[-]?\d{1,1300}$/.test(x)))throw Error('Invalid Flower Copter pose.');
 const k=p[0], n=p.slice(1).map(BigInt), q=3n**BigInt(k*2);
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){
   let v=0n;for(let z=0;z<3;z++)v+=n[3*i+z]*n[3*j+z];
   if(v!==(i===j?q:0n))throw Error('Flower Copter orientation is not orthonormal.');
 }
 const w=3n**BigInt(k*3);
 if(dotB(n.slice(0,3),crossB(n.slice(3,6),n.slice(6,9)))!==w)throw Error('Flower Copter rotation is reflected.');
 return intern(n,k).pose;
}
const dotB=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0n);
const crossB=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
function matrix(axis,c,d,s,e,base){
 const [x,y,z]=capRaw[axis];
 const skew=[[0,z,-y],[-z,0,x],[y,-x,0]],v=[x,y,z];
 return {n:Array.from({length:9},(_,i)=>{
   const j=Math.floor(i/3),r=i%3;
   const coeff=(j===r?c:0)+d*v[j]*v[r]+s*skew[j][r];
   if(coeff%e)throw Error('Invalid rational rotor.');
   return BigInt(coeff/e);
 }),k:base};
}
const getMatrices=axis=>axis<12?[
 matrix(axis,-1,1,0,1,0),
 matrix(axis,1,1,2,1,1),matrix(axis,1,1,-2,1,1),
 matrix(axis,-1,2,2,1,1),matrix(axis,-1,2,-2,1,1),
]:[
 matrix(axis,-1,1,1,2,0),matrix(axis,-1,1,-1,2,0),
 matrix(axis,3,1,3,2,1),matrix(axis,3,1,-3,2,1),
 matrix(axis,-3,2,0,1,1)
];
const M=capRaw.map((_,i)=>getMatrices(i));
export function rotateExact(p,axis,which){
 const m=M[axis][which];
 return intern(Array.from({length:9},(_,i)=>{
   const c=Math.floor(i/3),r=i%3;
   return m.n[r]*p.n[c*3]+m.n[r+3]*p.n[c*3+1]+m.n[r+6]*p.n[c*3+2];
 }),m.k+p.k);
}
const allPlanes=shell.map(({points,normal})=>{
 const a=points.map(p=>p.map(x=>Math.round(5*x)));
 const v=cross(sub(a[1],a[0]),sub(a[2],a[0]));
 return {v:ints(v),depth:dot(normal,points[0]),d:BigInt(dot(v,a[0])),normal};
}).concat([...plates,...trims].map(p=>({v:ints(p.raw),d:BigInt(p.d[0]),normal:p.normal,depth:p.depth})));
const mesh=pieces.map(p=>p.vertices.map(v=>{
 const candidates=allPlanes.filter(p=>Math.abs(dot(p.normal,v)-p.depth)<2e-7);
 let best=0,r=[];
 for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++)for(let k=j+1;k<candidates.length;k++){
   const x=candidates[i],y=candidates[j],z=candidates[k],a=Math.abs(dot(x.normal,cross(y.normal,z.normal)));
   if(a>best){best=a;r=[x,y,z];}
 }
 if(best<1e-7)throw Error('Flower Copter point has no three independent planes.');
 const [a,b,c]=r,u=crossB(b.v,c.v),x=crossB(c.v,a.v),y=crossB(a.v,b.v),den=dotB(a.v,u);
 const val=u.map((t,i)=>t*a.d+x[i]*b.d+y[i]*c.d);
 if(val.some((n,i)=>Math.abs(Number(n)/(5*Number(den))-v[i])>1e-8))throw Error('Exact Flower Copter point mismatch.');
 return {val,den};
}));
const byAxis=new WeakMap();
export function exactSide(p,i,j,axis){
 const m=exactOf(p),{val,den}=mesh[i][j];
 let qs=byAxis.get(m);
 if(!qs){qs=[];byAxis.set(m,qs);}
 let q=qs[axis];
 if(!q){
   const n=ints(capRaw[axis]);
   q=qs[axis]={v:Array.from({length:3},(_,x)=>dotB(n,m.n.slice(x*3,x*3+3))),h:6n*3n**BigInt(m.k)};
 }
 const h=(dotB(q.v,val)-q.h*den)* (den<0n?-1n:1n);
 return h===0n?0:h>0n?1:-1;
}
export function rightRotate(p,r){
 return intern(Array.from({length:9},(_,i)=>{
   const c=Math.floor(i/3),row=i%3;
   return p.n[row]*r.n[c*3]+p.n[row+3]*r.n[c*3+1]+p.n[row+6]*r.n[c*3+2];
 }),p.k+r.k);
}
