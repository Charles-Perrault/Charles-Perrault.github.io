import { boundsFromState, thicknessByColor } from './model.mjs?v=4';

const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const maxWidth=Math.max(...Object.values(thicknessByColor));

// Same projection as surface-renderer.mjs. The traversal touches only the
// grid cells crossed by the pointer ray; picking remains O(n), not O(n²).
export function pickMirrorFace(state,event,canvas,{yaw,pitch,distance}){
  const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;
  if(!w||!h)return null;
  const aspect=w/h,compact=w<680,zoom=compact?Math.min(1.8,aspect*2.25):2.4;
  const x=((event.clientX-rect.left)/w*2-1)*aspect/zoom;
  const y=(1-(event.clientY-rect.top)/h*2-(compact?.32:0))/zoom;
  const cp=Math.cos(pitch),look=[Math.sin(yaw)*cp,Math.sin(pitch),Math.cos(yaw)*cp];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(look,right);
  const eye=look.map(v=>v*distance),ray=look.map((v,i)=>-v+right[i]*x+up[i]*y);
  const n=state.size,last=n-1,extent=(n-2+maxWidth)/n;
  const bounds=Array.from({length:3},()=>[-extent,extent]);
  const eps=1e-8;

  function boxHit(ranges){
    let near=-Infinity,far=Infinity,axis=0,high=false;
    for(let a=0;a<3;a++){
      if(Math.abs(ray[a])<1e-10){
        if(eye[a]<ranges[a][0]||eye[a]>ranges[a][1])return null;
        continue;
      }
      let d1=(ranges[a][0]-eye[a])/ray[a],d2=(ranges[a][1]-eye[a])/ray[a];
      const positive=d1>d2;
      if(positive)[d1,d2]=[d2,d1];
      if(d1>near){near=d1;axis=a;high=positive;}
      far=Math.min(far,d2);
      if(near>far)return null;
    }
    return far>0?{near,far,axis,high}:null;
  }

  const outside=boxHit(bounds);
  if(!outside)return null;
  let t=Math.max(0,outside.near);
  const cell=eye.map((v,a)=>Math.max(0,Math.min(last,Math.floor((v+ray[a]*(t+eps)+1)*n/2))));
  const boundary=(i,increasing)=>increasing
    ? i===last?extent:(2*(i+1)-n)/n
    : i===0?-extent:(2*i-n)/n;
  while(t<=outside.far+eps&&cell.every(i=>i>=0&&i<n)){
    const crossings=cell.map((i,a)=>Math.abs(ray[a])<1e-10?Infinity:
      (boundary(i,ray[a]>0)-eye[a])/ray[a]);
    const next=Math.min(...crossings);
    if(cell.some(i=>i===0||i===last)){
      const hit=boxHit(boundsFromState(state,cell));
      if(hit&&hit.near>=t-eps&&hit.near<=next+eps){
        if(cell[hit.axis]!== (hit.high?last:0))return null; // Dark inner wall.
        return (hit.high?'RUF':'LDB')[hit.axis];
      }
    }
    if(!Number.isFinite(next))break;
    for(let a=0;a<3;a++)if(crossings[a]<=next+eps)cell[a]+=ray[a]>0?1:-1;
    t=next;
  }
  return null;
}
