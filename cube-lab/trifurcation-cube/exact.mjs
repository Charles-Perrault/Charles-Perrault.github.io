import { normals,shell,pieces,dot,cross,scale } from './geometry.mjs';
// Pairs [a,b] represent a+b√2, with a shared dyadic denominator.
const zero=[0n,0n], one=[1n,0n];
const plus=([a,b],[c,d])=>[a+c,b+d];
const times=([a,b],[c,d])=>[a*c+2n*b*d,a*d+b*c];
const neg=([a,b])=>[-a,-b];
const I=Array.from({length:9},(_,i)=>i%4===0?one:zero);
const intern=new Map();
let sqrtBits=0, root=0n;
function sqrtBig(n){
 let a=1n<<BigInt(Math.ceil(n.toString(2).length/2));
 for(;;){const b=(a+n/a)>>1n;if(b>=a)return a;a=b;}
}
function toDouble([a,b],e){
 const f=2**-e;
 if((Math.abs(Number(a))+2*Math.abs(Number(b)))*f<1e5)return (Number(a)+Math.SQRT2*Number(b))*f;
 const scale=Math.max(62,b.toString(2).length+62-e);
 if(sqrtBits<scale){sqrtBits=scale;root=sqrtBig(2n<<BigInt(2*scale));}
 const w=(a<<BigInt(sqrtBits))+b*root;
 const shave=Math.max(0,w.toString(2).length-52);
 return Number(w>>BigInt(shave))*2**(shave-sqrtBits-e);
}
const byPose=new WeakMap();
function register(n,e){
 while(e>0&&n.every(([a,b])=>!(a&1n)&&!(b&1n))){
   n=n.map(([a,b])=>[a>>1n,b>>1n]);e--;
 }
 const k=e+':'+n.flat().join(',');
 let o=intern.get(k);
 if(!o){
  const a=n.map(q=>toDouble(q,e)),pose=Array.from({length:3},(_,i)=>a.slice(3*i,3*i+3));
  o={id:intern.size,n,e,pose};
  byPose.set(pose,o);intern.set(k,o);
 }
 return o;
}
export const identity=register(I,0);
const R=normals.map(raw=>{
 const v=raw.map(x=>Math.abs(x)<.5?[x>0?-1n:1n,x>0?1n:-1n]:[x>0?1n:-1n,0n]);
 const cross=[
   [zero,v[2],neg(v[1])],
   [neg(v[2]),zero,v[0]],
   [v[1],neg(v[0]),zero],
 ];
 return [1,2,-2,-1].map(code=>{
   const long=Math.abs(code)===2,negate=code<0,c=long?[-2n,-1n]:[-1n,2n],t=long?[2n,1n]:one;
   const sine=long?[0n,1n]:[1n,1n];
   return Array.from({length:9},(_,i)=>{
     const col=Math.floor(i/3),row=i%3;
     return plus(plus(col===row?c:zero,times(t,times(v[col],v[row]))),times(negate?neg(sine):sine,cross[col][row]));
   });
 });
});
export function rotateExact(old,j){
 const m=R[Math.floor(j/4)][j%4], n=old.n;
 return register(Array.from({length:9},(_,i)=>{
   const c=Math.floor(i/3),r=i%3;
   return plus(plus(times(m[r],n[3*c]),times(m[r+3],n[3*c+1])),times(m[r+6],n[3*c+2]));
 }),old.e+2);
}
export function exactOf(pose){
 const o=byPose.get(pose);
 if(!o)throw new Error('Expected exact Trifurcation pose data.');
 return o;
}
export const encodePose=p=>{
 const {e,n}=exactOf(p);return [e,...n.flat().map(x=>x.toString())];
};
export function decodePose(raw){
 if(!Array.isArray(raw)||raw.length!==19||!Number.isSafeInteger(raw[0])||raw[0]<0||raw[0]>2048||
 raw.slice(1).some(x=>typeof x!=='string'||!/^[-]?\d{1,1300}$/.test(x)))throw new Error('Invalid exact Trifurcation pose.');
 const n=Array.from({length:9},(_,i)=>[BigInt(raw[2*i+1]),BigInt(raw[2*i+2])]),e=raw[0];
 const unit=1n<<BigInt(e*2);
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){
  let a=zero;
  for(let k=0;k<3;k++)a=plus(a,times(n[3*i+k],n[3*j+k]));
  if(a[1]!==0n||a[0]!== (i===j?unit:0n))throw new Error('Trifurcation pose is not orthonormal.');
 }
 const p=register(n,e).pose;
 const [a,b,c]=p;
 const det=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);
 if(!(Math.abs(det-1)<1e-8))throw new Error('Trifurcation pose is reflected.');
 return p;
}

// Every cut vertex lies on three source planes. Clipping supplies a close
// approximation to identify those planes; Cramer's rule reconstructs the
// vertex over Q(√2, √(5−2√2)). Legality uses the algebraic comparison on
// near-zero plane distances, where a floating epsilon could erase a lock.
const rawCut=normals.map(raw=>raw.map(x=>Math.abs(x)<.5?[x>0?-1n:1n,x>0?1n:-1n]:[x>0?1n:-1n,0n]));
const none=[zero,zero];
const fromInteger=x=>[BigInt(x),0n];
const plates=shell.map(({points,normal})=>{
 const p=points.map(v=>v.map(x=>Math.round(x*200)));
 const v=cross(p[1].map((x,i)=>x-p[0][i]),p[2].map((x,i)=>x-p[0][i]));
 const d=dot(v,p[0]);
 return {n:v.map(fromInteger),d:[fromInteger(d*100),zero],normal,h:dot(normal,points[0])};
}).concat(rawCut.map((n,i)=>({n,d:[zero,[26669n,0n]],normal:normals[i],h:1.33345})));
const dotQ=(x,y)=>x.reduce((s,a,i)=>plus(s,times(a,y[i])),zero);
const crossQ=([a,b,c],[x,y,z])=>[plus(times(b,z),neg(times(c,y))),plus(times(c,x),neg(times(a,z))),plus(times(a,y),neg(times(b,x)))];
const sgn=x=>x===0n?0:x>0n?1:-1;
function signQ([a,b]){
 const x=sgn(a),y=sgn(b);
 if(!x||!y||x===y)return x||y;
 return x*sgn(a*a-2n*b*b);
}
const norm2=[5n,-2n];
function sign48(a,b){
 const x=signQ(a),y=signQ(b);
 if(!x||!y||x===y)return x||y;
 return x*signQ(plus(times(a,a),neg(times(times(b,b),norm2))));
}
const mesh=pieces.map(part=>part.vertices.map(p=>{
 const potential=plates.filter(f=>Math.abs(dot(f.normal,p)-f.h)<2e-7);
 let chosen=[],high=0;
 for(let a=0;a<potential.length;a++)for(let b=a+1;b<potential.length;b++)for(let c=b+1;c<potential.length;c++){
   const x=potential[a],y=potential[b],z=potential[c],det=Math.abs(dot(x.normal,cross(y.normal,z.normal)));
   if(det>high){high=det;chosen=[x,y,z];}
 }
 if(high<1e-8)throw new Error('A Trifurcation vertex did not have three independent exact constraints.');
 const [x,y,z]=chosen,u=crossQ(y.n,z.n),v=crossQ(z.n,x.n),w=crossQ(x.n,y.n),den=dotQ(x.n,u);
 const val=u.map((q,i)=>x.d.map((d,k)=>plus(plus(times(d,q),times(y.d[k],v[i])),times(z.d[k],w[i]))));
 const radius=Math.sqrt(5-2*Math.SQRT2), denom=20000*toDouble(den,0);
 if(val.some(([a,b],i)=>Math.abs((toDouble(a,0)+radius*toDouble(b,0))/denom-p[i])>2e-8))
   throw new Error('Exact Trifurcation vertex reconstruction disagrees with clipped mesh.');
 return {den,val};
}));
const localExact=new WeakMap();
export function exactSide(pose,piece,index,axis){
 const info=exactOf(pose),layer=rawCut[axis];
 let c=localExact.get(info);
 if(!c){c=[];localExact.set(info,c);}
 let local=c[axis];
 if(!local){
    const coords=Array.from({length:3},(_,i)=>dotQ(info.n.slice(3*i,3*i+3),layer));
    local=c[axis]={coords,scaled:26669n<<BigInt(info.e)};
 }
 const {den,val}=mesh[piece][index];
 const a=dotQ(local.coords,val.map(q=>q[0])),b=plus(dotQ(local.coords,val.map(q=>q[1])),times([-local.scaled,0n],den));
 return sign48(a,b)*signQ(den);
}
