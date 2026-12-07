import { cross, dot } from '../pyraminx/renderer.mjs';
import { projectionBasis, stickerInstances, zonotopeEdges } from './high-cube-zonotope.mjs';

// Mirrors the projection's camera, displayed instance stride and facet cutaway.
export function projectedStickerAt(cube, view, width, height, x, y, fallback = false, dpr = 1) {
  const {n,dimensions:d}=cube;
  const {yaw,pitch,zoom,axis,tilt,explode,cut,focus,interior}=view;
  const basis=projectionBasis(d,axis,tilt);
  const edges=zonotopeEdges(focus<0?basis:basis.filter((_,i)=>i!==(focus>>1)),interior);
  let extent=0;
  for(let i=0;i<edges.length;i+=3)extent=Math.max(extent,Math.hypot(edges[i],edges[i+1],edges[i+2]));
  const eye=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(eye,right);
  const basisDepth=basis.map(v=>dot(v,eye)/extent);
  const basisRight=basis.map(v=>dot(v,right)/extent);
  const basisUp=basis.map(v=>dot(v,up)/extent);
  const fit=1.4*Math.min(width,height)*zoom, cutoff=cut===0?Infinity:1-2*cut;
  const area=n**(d-1), facets=focus<0?2*d:1;
  const stride=fallback?Math.max(1,Math.ceil(area*facets/18_000)):stickerInstances(area,facets).stride;
  const count=Math.ceil(area/stride)*facets;
  const size=Math.min(.07,.34/Math.cbrt(count));
  const fallbackRadius=Math.max(2,Math.min(10,Math.min(width,height)/Math.cbrt(area*facets)*.22))*zoom/2;
  const maxPoint=12/Math.min(dpr,2);
  const p=new Float64Array(d);
  function screen(coords) {
    let depth=0,r=0,u=0;
    for(let i=0;i<d;i++){depth+=coords[i]*basisDepth[i];r+=coords[i]*basisRight[i];u+=coords[i]*basisUp[i];}
    const k=fit/(3.6-depth);
    return [width/2+k*r,height/2-k*u,depth];
  }
  let best;
  for(let f=0;f<facets;f++){
    const facet=focus<0?f:focus, normal=facet>>1, sign=facet%2?-1:1;
    for(let offset=0;offset<area;offset+=stride){
      let digits=offset,depth=0,r=0,u=0;
      for(let i=d-1;i>=0;i--){
        const value=i===normal?(focus<0?sign*(1+explode):0):2*(digits%n+.5)/n-1;
        if(i!==normal)digits=Math.floor(digits/n);
        p[i]=value;depth+=value*basisDepth[i];r+=value*basisRight[i];u+=value*basisUp[i];
      }
      if(depth>cutoff||best&&depth<best.depth)continue;
      const k=fit/(3.6-depth), sx=width/2+k*r, sy=height/2-k*u;
      const radius=fallback?fallbackRadius:count>30_000?Math.min(maxPoint,2.1*zoom/(1-depth*.20))/2:k*size*1.45;
      if(Math.abs(sx-x)>Math.max(1,radius)||Math.abs(sy-y)>Math.max(1,radius))continue;
      best={facet,normal,layer:sign>0?n-1:0,depth,point:Array.from(p),screen};
    }
  }
  return best;
}

export function projectedTurn(cube, hit, dx, dy) {
  const {point,screen,normal,layer}=hit;
  const [x,y]=screen(point), length=Math.hypot(dx,dy);
  let chosen, score=0;
  for(let a=0;a<cube.dimensions;a++) for(let b=a+1;b<cube.dimensions;b++){
    if(a===normal||b===normal)continue;
    const target=point.slice();
    target[a]-=point[b]*.08;target[b]+=point[a]*.08;
    const [u,v]=screen(target), tx=u-x,ty=v-y;
    const norm=Math.hypot(tx,ty);
    if(norm<.1)continue;
    const alignment=(tx*dx+ty*dy)/(norm*length);
    if(Math.abs(alignment)<=score)continue;
    score=Math.abs(alignment);chosen={a,b,c:normal,layer,direction:Math.sign(alignment)};
  }
  return chosen;
}
