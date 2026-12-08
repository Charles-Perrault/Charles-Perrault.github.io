// t=2 cos(40°) is the root of t³-3t+1 between 1.532 and 1.533.
// Planar coordinates use x=(sqrt(3)/2)u, y=v/2, and all coefficients of
// the puzzle are in Q(t). Values are (a+b*t+c*t²)/d, with d positive.
const gcd=(a,b)=>b?gcd(b,a%b):a<0n?-a:a;
function normalized(a,b,c,d) {
  if(!d)throw Error('Zero algebraic denominator.');
  if(d<0n){a=-a;b=-b;c=-c;d=-d;}
  const g=gcd(gcd(gcd(a,b),c),d);
  return [a/g,b/g,c/g,d/g];
}
export const constant=(n,d=1)=>[BigInt(n),0n,0n,BigInt(d)];
export const zero=constant(0);
export const one=constant(1);
export const neg=([a,b,c,d])=>[-a,-b,-c,d];
export function add([a,b,c,d],[u,v,w,e]){return normalized(a*e+u*d,b*e+v*d,c*e+w*d,d*e);}
export const sub=(a,b)=>add(a,neg(b));
export function mul([a,b,c,d],[u,v,w,e]){
  const k3=b*w+c*v,k4=c*w;
  return normalized(a*u-k3,a*v+b*u+3n*k3-k4,a*w+b*v+c*u+3n*k4,d*e);
}
export function reciprocal([a,b,c,d]){
  // Solve multiplication by the numerator for the inverse of 1. These
  // are the signed minors of its three-by-three coefficient matrix.
  const middle=a+3n*c, last=3n*b-c;
  const u=middle*middle-last*b;
  const v=last*c-b*middle;
  const w=b*b-c*middle;
  const det=a*u-c*v-b*w;
  return normalized(d*u,d*v,d*w,det);
}
export const div=(a,b)=>mul(a,reciprocal(b));
const polynomial=(x,d)=>x*x*x-3n*x*d*d+d*d*d;
let lo=1532n,hi=1533n,den=1000n;
function narrow(){
  const test=lo+hi;
  lo*=2n;hi*=2n;den*=2n;
  if(polynomial(test,den)<0n)lo=test;else hi=test;
}
for(let i=0;i<50;i++)narrow();
export function sign([a,b,c]){
  if(a===0n&&b===0n&&c===0n)return 0;
  for(;;){
    const low=a*den*den+b*(b<0n?hi:lo)*den+c*(c<0n?hi*hi:lo*lo);
    if(low>0n)return 1;
    const high=a*den*den+b*(b<0n?lo:hi)*den+c*(c<0n?lo*lo:hi*hi);
    if(high<0n)return -1;
    narrow();
  }
}
export function numeric([a,b,c,d]){
  const t=2*Math.cos(2*Math.PI/9);
  return (Number(a)+Number(b)*t+Number(c)*t*t)/Number(d);
}
const t=[0n,1n,0n,1n], invSinScale=div(one,sub(mul(t,t),one));
const half=constant(1,2);
const thirdVector=constant(3);
const rotate=(a,b)=>[
  sub(mul(a[0], b[0]), mul(thirdVector,mul(a[1],b[1]))),
  add(mul(a[0], b[1]),mul(a[1],b[0])),
];
const r40=[mul(t,half),mul(invSinScale,half)];
const r20=rotate(rotate(r40,r40),rotate(r40,r40)).map((x,i)=>i===0?neg(x):x);
export const rotations=[[one,zero]];
for(let i=1;i<18;i++)rotations.push(rotate(rotations.at(-1),r20));
export function transformPoint([u,v],pose){
  if(pose>=18)v=neg(v);
  const [c,s]=rotations[pose%18];
  return [sub(mul(c,u),mul(s,v)),add(mul(thirdVector,mul(s,u)),mul(c,v))];
}
export function transformRow([a,b,k],q){
  const [c,s]=rotations[q];
  return [add(mul(c,a),mul(thirdVector,mul(s,b))),sub(mul(c,b),mul(s,a)),k];
}
