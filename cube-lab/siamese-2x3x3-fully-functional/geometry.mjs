import {ARM_COUNT,add,cells,coord,scale,world} from './model.mjs';
const signs=[-1,1],quad=[[-1,-1],[1,-1],[1,1],[-1,1]];
function cubeFaces(id,position,core){
  return coord.flatMap((axis,j)=>signs.map(s=>{
    const n=scale(axis,s),center=add(position,n),u=coord[(j+1)%3],v=coord[(j+2)%3];
    const polygon=(radius,bias=0)=>quad.map(([a,b])=>add(add(add(center,scale(u,a*radius)),scale(v,b*radius)),scale(n,bias)));
    const at=p=>core===undefined?p:world(p,core);
    const neighborPos=add(position,scale(n,2));
    let neighbor;
    if(core!==undefined){
      neighbor=cells.findIndex(c=>c.arm===core&&c.p.every((x,i)=>x===neighborPos[i]));
      if(neighbor<0)neighbor=neighborPos[0]<=0&&neighborPos[1]<=0&&Math.abs(neighborPos[2])===1?ARM_COUNT+4*Number(position[2]>0):undefined;
    }
    return {
      id,axis:j,n:core===undefined?n:world(n,core,true),center:at(center),points:polygon(1).map(at),neighbor,
      ink:core!==undefined&&Math.sign(position[j])===s?polygon(.95,.006).map(at):null,
    };
  }));
}
export const armGeometry=cells.map(({arm,p},id)=>({id,faces:cubeFaces(id,p,arm)}));
export const hubGeometry=signs.flatMap((z,index)=>signs.flatMap((x,i)=>signs.flatMap((y,j)=>
  cubeFaces(ARM_COUNT+4*index+2*i+j,[x,y,z]).map(f=>({
    ...f,painted:f.n[2]===z,internal:f.n[2]===-z,wall:f.n[2]===0,
  })),
)));
