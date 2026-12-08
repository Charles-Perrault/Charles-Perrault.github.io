export const Q=(a=0,b=0,d=1)=>[BigInt(a),BigInt(b),BigInt(d)];
const abs=n=>n<0n?-n:n;
function gcd(a,b){a=abs(a);b=abs(b);while(b)[a,b]=[b,a%b];return a;}
const canonical=(a,b,d)=>{
 if(a===0n&&b===0n)return [0n,0n,1n];
 if(d<0n){a=-a;b=-b;d=-d;}
 const t=gcd(gcd(a,b),d);
 return [a/t,b/t,d/t];
};
export const plus=([a,b,c],[d,e,f])=>canonical(a*f+d*c,b*f+e*c,c*f);
export const neg=([a,b,c])=>[-a,-b,c];
export const minus=(a,b)=>plus(a,neg(b));
export const times=([a,b,c],[d,e,f])=>canonical(a*d+2n*b*e,a*e+b*d,c*f);
export const over=(a,[b,c,d])=>times(a,canonical(b*d,-c*d,b*b-2n*c*c));
const sgn=x=>x===0n?0:x>0n?1:-1;
export function sign([a,b]){
 const x=sgn(a),y=sgn(b);
 return !x||!y||x===y?x||y:x*sgn(a*a-2n*b*b);
}
export const approximate=([a,b,d])=>(Number(a)+Number(b)*Math.SQRT2)/Number(d);
export const qdot=(a,b)=>a.reduce((s,x,i)=>plus(s,times(x,b[i])),Q());
export const qcross=([a,b,c],[x,y,z])=>[minus(times(b,z),times(c,y)),minus(times(c,x),times(a,z)),minus(times(a,y),times(b,x))];
export const qscale=(a,s)=>a.map(x=>times(x,s));
export const qadd=(a,b)=>a.map((x,i)=>plus(x,b[i]));
export const qsub=(a,b)=>a.map((x,i)=>minus(x,b[i]));
export const norm2=Q(5,-2), norm=Math.sqrt(5-2*Math.SQRT2);
export const fieldSign=(a,b,c)=>{
 const x=sign(a),y=sign(c)*Math.max(0,sign(b));
 return !x||!y||x===y?x||y:x*sign(minus(times(norm2,times(a,a)),times(b,times(c,c))));
};
export const cut=Q(9,0,10);
export const xyz=q=>q.map(approximate);
export function raw(v){
 return v.map((x,i)=>Array.isArray(x)?Q(...x):Q(x));
}
export const rawOfUnit=v=>{
 return v.map(x=>Math.abs(x)<.5?Q(x>0?-1:1,x>0?1:-1):Q(x>0?1:-1));
};
