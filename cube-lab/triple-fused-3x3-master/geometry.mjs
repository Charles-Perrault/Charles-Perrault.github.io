import {H,D,R,ARM_COUNT,arms,axes,cells,world,add,sub,scale,dot,cross} from './model.mjs';
const eps=1e-8,basis=[[1,0,0],[0,1,0],[0,0,1]],signs=[-1,1];
const mean=p=>scale(p.reduce(add,[0,0,0]),1/p.length);
const idx=(arm,p)=>arm+'|'+p.join(',');
const byCell=new Map(cells.map(({arm,p},i)=>[idx(arm,p),i]));
const quad=[[-1,-1],[1,-1],[1,1],[-1,1]];
export const armGeometry=cells.map(({arm,p},id)=>{
  const center=[2*D*p[0],2*D*p[1],2*D*p[2]];
  const faces=basis.flatMap((v,axis)=>signs.map(s=>{
    const n=scale(v,s), c=add(center,scale(n,D)), u=basis[(axis+1)%3], w=basis[(axis+2)%3];
    const rectangle=(d,bias=0)=>quad.map(([x,y])=>world(add(add(add(c,scale(n,bias)),scale(u,x*d)),scale(w,y*d)),arm));
    const neighbor=byCell.get(idx(arm,p.map((x,i)=>i===axis?x+s:x)));
    return {id,axis,n:world(n,arm,true),center:world(c,arm),points:rectangle(D),neighbor,
      ink:p[axis]===s?rectangle(D-.023,.003):null};
  }));
  return {id,faces};
});
const polygon=arms.map(i=>[R*Math.sin(2*Math.PI*i/3),-R*Math.cos(2*Math.PI*i/3),0]);
export const cutPlanes=axes.slice(0,6).map(({n,pivot})=>({n:scale(n,-1),d:-D-dot(n,pivot)}));
function clip(poly,n,d){
  const next=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length], da=dot(a,n)-d,db=dot(b,n)-d;
    if(da<=eps)next.push(a);
    if((da>eps&&db< -eps)||(da< -eps&&db>eps))next.push(add(a,scale(sub(b,a),da/(da-db))));
  }
  return next.filter((v,i)=>next.findIndex(p=>Math.hypot(...sub(p,v))<eps)===i);
}
const trim=poly=>cutPlanes.reduce((p,{n,d})=>clip(p,n,d),poly);
const outline=trim(polygon);
const originalEdge=arms.map(i=>{
  const a=polygon[(i+1)%3],b=polygon[(i+2)%3],n0=cross(sub(b,a),[0,0,1]),n=scale(n0,1/Math.hypot(...n0));
  return {n,d:dot(n,a)};
});
export const hubGeometry=[-1,0,1].flatMap((z,layer)=>{
  const at=(p,h)=>[p[0],p[1],h],lo=2*D*z-D,hi=2*D*z+D;
  const caps=z===0?[]:arms.map(i=>{
    const apex=polygon[i],a=mean([apex,polygon[(i+1)%3]]),b=mean([apex,polygon[(i+2)%3]]);
    const points=trim([apex,a,[0,0,0],b]).map(p=>at(p,z*H));
    return {id:ARM_COUNT+3*layer+i,n:[0,0,z],center:mean(points),points,painted:true,wall:false};
  });
  const walls=outline.map((a,i)=>{
    const b=outline[(i+1)%outline.length],v=cross(sub(b,a),[0,0,1]),n=scale(v,1/Math.hypot(...v));
    const sector=originalEdge.findIndex(({n,d})=>Math.abs(dot(a,n)-d)<eps&&Math.abs(dot(b,n)-d)<eps);
    const points=[at(a,lo),at(b,lo),at(b,hi),at(a,hi)];
    return {id:ARM_COUNT+3*layer+Math.max(0,sector),n,center:mean(points),points,painted:sector>=0,wall:true};
  });
  const seams=[[-1,lo],[1,hi]].filter(([s])=>z!==s).map(([sign,h])=>{
    const points=outline.map(p=>at(p,h));
    return {id:ARM_COUNT+3*layer,n:[0,0,sign],center:mean(points),points,painted:false,wall:false,internal:true};
  });
  return [...caps,...walls,...seams];
});
