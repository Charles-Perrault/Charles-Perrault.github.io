import {add,cells,coord,scale,world,byCell} from './model.mjs';
const signs=[-1,1],quad=[[-1,-1],[1,-1],[1,1],[-1,1]];
export const armGeometry=cells.map(({arm,p},id)=>{
  const faces=coord.flatMap((axis,j)=>signs.map(s=>{
    const n=scale(axis,s),center=scale(add(p,n),.5),u=coord[(j+1)%3],v=coord[(j+2)%3];
    const polygon=(r,bias=0)=>quad.map(([a,b])=>world(add(add(add(center,scale(u,a*r)),scale(v,b*r)),scale(n,bias)),arm));
    const neighbor=byCell.get(arm+':'+add(p,scale(n,2)).join(','));
    return {id,axis:j,n:world(n,arm,true),center:world(center,arm),points:polygon(.5),neighbor,
      ink:p[j]===s?polygon(.47,.005):null};
  }));
  return {id,faces};
});
