import {add,cross,dot,scale,sub} from '../shape-mods/geometry.mjs';
export {add,cross,dot,scale,sub};
export const eps=2e-8;
export const unit=p=>scale(p,1/Math.hypot(...p));
export const average=points=>scale(points.reduce(add,[0,0,0]),1/points.length);
export const key=p=>p.map(x=>Math.round(x*1e7)).join('/');
export const unique=points=>[...new Map(points.map(p=>[key(p),p])).values()];
export const rotate=(p,n,a)=>add(add(scale(p,Math.cos(a)),scale(cross(n,p),Math.sin(a))),scale(n,dot(n,p)*(1-Math.cos(a))));

export function describe(faces){return {faces,vertices:unique(faces.flatMap(f=>f.points))};}

export function split(body,normal,height){
  const below=body.vertices.some(p=>dot(p,normal)<height-eps),above=body.vertices.some(p=>dot(p,normal)>height+eps);
  if(!above||!below)return [body];
  const target=[[],[]],rim=[];
  for(const face of body.faces){
    const halves=[[],[]];
    for(const [i,p] of face.points.entries()){
      const q=face.points[(i+1)%face.points.length],a=dot(p,normal)-height,b=dot(q,normal)-height;
      if(a<=eps)halves[0].push(p);
      if(a>=-eps)halves[1].push(p);
      if(Math.abs(a)<=eps)rim.push(p);
      if(a*b<0&&Math.min(Math.abs(a),Math.abs(b))>eps){
        const edge=add(p,scale(sub(q,p),a/(a-b)));
        rim.push(edge);halves[0].push(edge);halves[1].push(edge);
      }
    }
    for(const [j,points] of halves.entries()){
      if(points.length<3)continue;
      const area=points.reduce((v,p,i)=>add(v,cross(p,points[(i+1)%points.length])),[0,0,0]);
      if(Math.hypot(...area)>eps)target[j].push({...face,points});
    }
  }
  const boundary=unique(rim),mid=average(boundary),u=unit(sub(boundary[0],mid)),v=cross(normal,u);
  const angle=p=>Math.atan2(dot(sub(p,mid),v),dot(sub(p,mid),u));
  boundary.sort((a,b)=>angle(a)-angle(b));
  if(boundary.length<3)throw Error('Invalid solid cut plane.');
  target[0].push({points:boundary,normal,color:null});
  target[1].push({points:boundary.toReversed(),normal:scale(normal,-1),color:null});
  return target.map(describe);
}

export function rotated(body,n,angle) {
  return describe(body.faces.map(({points,normal,color})=>({
    points:points.map(p=>rotate(p,n,angle)),normal:rotate(normal,n,angle),color,
  })));
}
