import { faceCoordinates } from '../cube.mjs';
export const faces=faceCoordinates, faceNames='URFDLB';
export const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
export const add=(a,b)=>a.map((x,i)=>x+b[i]);
export const scale=(a,s)=>a.map(x=>x*s);
export function rotate(v,n,a){
  const c=Math.cos(a),s=Math.sin(a),k=cross(n,v),d=dot(v,n)*(1-c);
  return v.map((x,i)=>c*x+s*k[i]+d*n[i]);
}
export const point=(f,u,v,h=1)=>add(scale(faces[f].normal,h),add(scale(faces[f].col,u),scale(faces[f].row,v)));
export const sideUV=[[0,-1],[1,0],[0,1],[-1,0]];
export const sideNormal=(f,i)=>point(f,...sideUV[i],0);
export const outer=faces.flatMap(({normal},f)=>Array.from({length:9},(_,i)=>({normal,loc:point(f,i%3-1,Math.floor(i/3)-1),face:f})));
export const inner=faces.flatMap(({normal},f)=>sideUV.map((_,i)=>({normal,loc:point(f,...sideUV[i]),face:f})));
export const motionAxes=[...faces.map(f=>f.normal),faces[4].normal,faces[3].normal,faces[2].normal];
export const names=faceNames+'MES';
export function moving(tile,f,inside=false){
  const n=motionAxes[f], x=dot(tile.loc,n);
  if(f<6) return x>.5 && (!inside||dot(tile.normal,n)<.5);
  return Math.abs(x)<.5 || (inside && Math.abs(dot(tile.normal,n))>.5);
}
const ids=n=>Uint8Array.from({length:n},(_,i)=>i);
const pullFor=(tiles,f,d,inside)=>{
  const pull=ids(tiles.length),n=motionAxes[f];
  tiles.forEach((tile,i)=>{
    if(!moving(tile,f,inside))return;
    const r=p=>rotate(p,n,-d*Math.PI/2);
    const normal=r(tile.normal),loc=r(tile.loc);
    const j=tiles.findIndex(t=>dot(t.normal,normal)>.99&&t.loc.every((x,k)=>Math.abs(x-loc[k])<.01));
    if(j<0)throw new Error('Crazy cube move is not bijective');
    pull[j]=i;
  });
  if(new Set(pull).size!==tiles.length)throw new Error('Overlapping Crazy cube move');
  return pull;
};
export const moves=motionAxes.flatMap((_,face)=>[1,-1].map(direction=>({face,direction})));
export const perms=moves.map(({face,direction})=>({outer:pullFor(outer,face,direction,false),inner:pullFor(inner,face,direction,true)}));
export const home=()=>({outer:ids(54),inner:ids(24)});
export const turn=(s,{face,direction})=>{
  if(!Number.isInteger(face)||face<0||face>=9||Math.abs(direction)!==1)throw new Error('Unknown Crazy cube move');
  const p=perms[face*2+Number(direction<0)];
  return {outer:p.outer.map(i=>s.outer[i]),inner:p.inner.map(i=>s.inner[i])};
};
export const apply=(s,p)=>p.reduce(turn,s);
export const solved=s=>s.outer.every((x,i)=>Math.floor(x/9)===Math.floor(i/9))&&s.inner.every((x,i)=>x===i);
export const reverse=word=>word.slice().reverse().map(({face,direction})=>({face,direction:-direction}));
export const scramble=(count=24,random=Math.random)=>Array.from({length:count},()=>moves[Math.floor(random()*moves.length)]);
export const compose=(p,q)=>q.map(i=>p[i]);
