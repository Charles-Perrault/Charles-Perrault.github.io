// Magic Octahedron / standard corner-turning octahedron. The physical
// independent tip and deep 90-degree cap cuts are at 2/3 and 1/3.
// https://www.jaapsch.net/puzzles/octahed.htm
export const add=(a,b)=>a.map((x,i)=>x+b[i]);
export const sub=(a,b)=>a.map((x,i)=>x-b[i]);
export const scale=(a,k)=>a.map(x=>k*x);
export const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
export function rotate(p,axis,angle){
  const c=Math.cos(angle),s=Math.sin(angle);
  return add(add(scale(p,c),scale(cross(axis,p),s)),scale(axis,dot(axis,p)*(1-c)));
}
export const vertices=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
export const axes=['R','L','U','D','F','B'];
export const colors=['#ea5149','#f4a13c','#fff1df','#f6d432','#34a45e','#476ed9','#ac55bc','#e987a0'];
const faces=[0,1].flatMap(x=>[2,3].flatMap(y=>[4,5].map(z=>[x,y,z])));
const triangular=[];
for(let face=0;face<8;face++){
  const ids=faces[face], [a,b,c]=ids.map(i=>vertices[i]);
  const normal=scale(add(add(a,b),c),1/Math.sqrt(3));
  const point=(u,v)=>scale(add(add(scale(a,3-u-v),scale(b,u)),scale(c,v)),1/3);
  for(let u=0;u<3;u++)for(let v=0;v<3-u;v++){
    const base=[3-u-v,u,v];
    function push(kind,vertex,edge,polygon){
      const centroid=scale(polygon.reduce(add),1/3);
      triangular.push({face,kind,vertex,edge,polygon,normal,centroid});
    }
    const t=u===0&&v===0?0:u===2?1:v===2?2:-1;
    const m=[2-u-v,u,v];
    if(t>=0)push('tip',ids[t],null,[point(u,v),point(u+1,v),point(u,v+1)]);
    else push('edge',null,ids.filter((_,i)=>m[i]>0).join(),[point(u,v),point(u+1,v),point(u,v+1)]);
    if(base[0]>=2){
      const center=[1-u-v,u,v];
      push('axial',ids[center.indexOf(1)],null,[point(u+1,v+1),point(u,v+1),point(u+1,v)]);
    }
  }
}
const by=(kind,key)=>triangular.filter(s=>s.kind===kind).sort((a,b)=>String(a[key]).localeCompare(String(b[key])));
export const stickers=[...by('edge','edge'),...by('axial','vertex'),...by('tip','vertex')];
export const createState=()=>Uint8Array.from(stickers,s=>s.face);
export const isSolved=state=>state?.length===72&&stickers.every((s,i)=>s.face===state[i]);
export const inLayer=(sticker,move)=>dot(sticker.centroid,vertices[move.axis])>(move.tip?2/3:1/3);
const directions=[1,-1,2];
export const moves=axes.flatMap((_,axis)=>[false,true].flatMap(tip=>directions.map(direction=>{
  const move={axis,tip,direction};
  const map=Uint8Array.from(stickers,(sticker,i)=>{
    if(!inLayer(sticker,move))return i;
    const dst=rotate(sticker.centroid,vertices[axis],-direction*Math.PI/2);
    return stickers.findIndex(({centroid})=>dot(sub(centroid,dst),sub(centroid,dst))<1e-12);
  });
  return {...move,map};
})));
export const moveId=({axis,tip,direction})=>6*axis+3*Number(tip)+directions.indexOf(direction);
export const inverseId=id=>id%3===2?id:id+(id%3===0?1:-1);
export function turn(state,move){
  if(!Number.isInteger(move?.axis)||move.axis<0||move.axis>5||typeof move.tip!=='boolean'||!directions.includes(move.direction))return false;
  const map=moves[moveId(move)].map,copy=state.slice();
  map.forEach((dst,src)=>{state[dst]=copy[src];});
  return true;
}
export function namedMove({axis,tip,direction}){
  return (tip?'t':'')+axes[axis]+(direction===2?'2':direction<0?'′':'');
}
export function scramble(random=Math.random,count=40){
  const result=[];
  while(result.length<count){
    const {axis,tip,direction}=moves[Math.floor(random()*moves.length)];
    if(axis!==result.at(-1)?.axis)result.push({axis,tip,direction});
  }
  return result;
}
