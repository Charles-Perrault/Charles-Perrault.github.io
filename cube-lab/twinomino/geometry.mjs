import {add,cells,center,coord,scale,sticker,byCell} from './model.mjs';
const signs=[-1,1],quad=[[-1,-1],[1,-1],[1,1],[-1,1]];
export const armGeometry=cells.map(({p},id)=>{
  const faces=coord.flatMap((axis,j)=>signs.map(s=>{
    const n=scale(axis,s),c=add(center(id),n),u=coord[(j+1)%3],v=coord[(j+2)%3];
    const polygon=(r,bias=0)=>quad.map(([a,b])=>add(add(add(c,scale(u,a*r)),scale(v,b*r)),scale(n,bias)));
    const neighbor=byCell.get(add(p,n).join(',')),slot=sticker(id,j,s);
    return {id,slot,n,center:c,points:polygon(1),neighbor,ink:slot===undefined?null:polygon(.95,.006)};
  }));
  return {id,faces};
});
