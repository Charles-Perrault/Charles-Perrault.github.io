/** Plane intersections for a cube-shaped shell cut by a separate 3×3 mechanism. */
export const add = (a,b) => a.map((x,i) => x+b[i]);
export const sub = (a,b) => a.map((x,i) => x-b[i]);
export const scale = (a,s) => a.map(x => x*s);
export const dot = (a,b) => a.reduce((sum,x,i) => sum+x*b[i],0);
export const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eps = 1e-8;
const unit = a => scale(a,1/Math.hypot(...a));
const basis = [[1,0,0],[0,1,0],[0,0,1]];

export function rotateOn(point, axis, radians) {
  const ret = point.slice(), a = (axis+1)%3, b = (axis+2)%3;
  const c = Math.cos(radians), s = Math.sin(radians);
  ret[a] = c*point[a]-s*point[b]; ret[b] = s*point[a]+c*point[b];
  return ret;
}

export function polyhedron(planes) {
  const points = [];
  for (let a=0;a<planes.length;a++) for(let b=a+1;b<planes.length;b++) for(let c=b+1;c<planes.length;c++) {
    const [p,q,r] = [planes[a],planes[b],planes[c]];
    const qr = cross(q.normal,r.normal), rp = cross(r.normal,p.normal), pq = cross(p.normal,q.normal);
    const det = dot(p.normal,qr);
    if (Math.abs(det)<eps) continue;
    const pos = scale(add(add(scale(qr,p.offset),scale(rp,q.offset)),scale(pq,r.offset)),1/det);
    if (planes.every(({normal,offset}) => dot(normal,pos)<=offset+eps) &&
        !points.some(other => Math.hypot(...sub(other,pos))<eps)) points.push(pos);
  }
  return planes.flatMap(({normal,offset,color}) => {
    const corners = points.filter(p=>Math.abs(dot(normal,p)-offset)<eps);
    if (corners.length<3) return [];
    const center = scale(corners.reduce(add,[0,0,0]),1/corners.length);
    const u = unit(sub(corners[0],center)), v = cross(normal,u);
    const angle = p => { const seen = sub(p,center); return Math.atan2(dot(seen,v),dot(seen,u)); };
    corners.sort((a,b)=>angle(a)-angle(b));
    const vector = corners.reduce((sum,p,i)=>add(sum,cross(sub(p,center),sub(corners[(i+1)%corners.length],center))),[0,0,0]);
    if(Math.hypot(...vector)<eps) return [];
    return [{points:corners,normal,color:color??null}];
  });
}

const defaults = [[-1/3,1/3],[-1/3,1/3],[-1/3,1/3]];
/**
 * Shell is given in the completed external pose. A parked layer rotation
 * changes which part of that shell belongs to its pieces; transform the shell
 * planes into aligned coordinates before intersecting the unrotated cell.
 */
export function shapePieces({shell,cuts=defaults,parked=null}, gap=.009) {
  return Array.from({length:27},(_,id)=>{
    const cell = [Math.floor(id/9),Math.floor(id/3)%3,id%3];
    const angle = parked?.radians[cell[parked.axis]] ?? 0;
    const planes = shell.map(plane=> angle ? {...plane,normal:rotateOn(plane.normal,parked.axis,-angle)} : plane);
    for(let axis=0;axis<3;axis++) {
      const [lo,hi] = cuts[axis].length===4?cuts[axis].slice(1,3):cuts[axis];
      if(cell[axis]>0) planes.push({normal:scale(basis[axis],-1),offset:-(cell[axis]===1?lo:hi)-gap});
      if(cell[axis]<2) planes.push({normal:basis[axis],offset:(cell[axis]===0?lo:hi)-gap});
    }
    const faces = polyhedron(planes);
    if(!faces.length) throw RangeError('The shell leaves a mechanism piece without solid geometry: '+cell.join(','));
    return {cell,faces};
  });
}
