import { add, cross, dot, scale, sub } from '../shape-mods/geometry.mjs';

const vertices = [[1,-1,1],[-1,1,1],[1,1,-1],[-1,-1,-1]];
const colors = [[.98,.80,.17],[.12,.70,.35],[.99,.39,.34],[.19,.60,.97]];
const cut = .55, gap = .008, eps = 1e-9, divisions = 18;
const normalOf = points => {
  const n = cross(sub(points[1],points[0]),sub(points[2],points[0]));
  const length = Math.hypot(...n);
  return length > eps ? scale(n,1/length) : null;
};

// Original geometry: a radial triangular tessellation of four spherical
// patches (intersection of balls of radius sqrt(8) about the tetra vertices).
function shell() {
  return vertices.flatMap((center,index)=>{
    const [a,b,c] = vertices.filter(v=>v!==center);
    const lattice = Array.from({length:divisions+1},(_,i)=>Array.from({length:divisions+1-i},(_,j)=>{
      const p = scale(add(add(scale(a,divisions-i-j),scale(b,i)),scale(c,j)),1/divisions);
      const pc = dot(p,center), pp = dot(p,p);
      return scale(p,(pc+Math.sqrt(pc*pc+5*pp))/pp);
    }));
    const faces = [];
    function facet(points) {
      let normal = normalOf(points);
      if (dot(normal,sub(points[0],center)) < 0) {
        points.reverse();
        normal = scale(normal,-1);
      }
      faces.push({points, normal, color:colors[index]});
    }
    for (let i=0;i<divisions;i++) for (let j=0;j<divisions-i;j++) {
      facet([lattice[i][j],lattice[i+1][j],lattice[i][j+1]]);
      if (i+j<divisions-1) facet([lattice[i+1][j],lattice[i+1][j+1],lattice[i][j+1]]);
    }
    return faces;
  });
}

function clip(faces, axis, sign, offset) {
  const rim = [], result = [];
  for (const face of faces) {
    const points = [];
    for (let i=0;i<face.points.length;i++) {
      const a = face.points[i], b = face.points[(i+1)%face.points.length];
      const da = sign*a[axis]-offset, db = sign*b[axis]-offset;
      if (da <= 0) points.push(a);
      if ((da<=0)!==(db<=0)) {
        const mid = add(a,scale(sub(b,a),da/(da-db)));
        mid[axis] = sign*offset;
        points.push(mid); rim.push(mid);
      }
    }
    if (points.length >= 3) result.push({...face,points});
  }
  if (rim.length < 3) return result;
  // The section of a convex piece is convex. The monotone hull discards
  // duplicated rim points and microscopic collinear fragments.
  const u=(axis+1)%3, v=(axis+2)%3;
  const sorted = rim.sort((a,b)=>a[u]-b[u] || a[v]-b[v]);
  const unique = sorted.filter((p,i)=>!i || Math.hypot(...sub(p,sorted[i-1]))>eps);
  const area = (a,b,c)=>(b[u]-a[u])*(c[v]-a[v])-(b[v]-a[v])*(c[u]-a[u]);
  function chain(points) {
    const out=[];
    for (const point of points) {
      while(out.length>=2 && area(out.at(-2),out.at(-1),point)<=eps) out.pop();
      out.push(point);
    }
    return out.slice(0,-1);
  }
  const points = chain(unique).concat(chain(unique.toReversed()));
  if (points.length>=3) {
    if (sign<0) points.reverse();
    const normal=[0,0,0];normal[axis]=sign;
    result.push({points,normal,color:null});
  }
  return result;
}

export function cloverGeometry(state) {
  const uncut=shell();
  return state.pieces.map(({position})=>{
    const [x,y,z] = position;
    if (x*y*z<0 || !(x||y||z)) return {faces:[]}; // Four clipped-away tips and the core.
    let faces=uncut;
    for (let axis=0;axis<3;axis++) {
      if (position[axis]>=0) faces=clip(faces,axis,-1,position[axis]? -cut-gap : cut-gap);
      if (position[axis]<=0) faces=clip(faces,axis,1,position[axis]? -cut-gap : cut-gap);
    }
    return {faces};
  });
}
