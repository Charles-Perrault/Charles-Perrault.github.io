import { perspectiveCamera } from '../perspective-camera.mjs';
const slotAngle = Math.PI / 6, base = -5 * Math.PI / 12;
const halfHeight = 1/3, axisAngle = Math.PI / 12;
const body = '#17191d', colors = ['#ef5348','#3b78d6','#f48b3e','#4db671'];
const face = ['#f5d851','#f7f3e5'];
const polar = (radius, angle) => [radius * Math.cos(angle), radius * Math.sin(angle)];
const dot = (u, v) => u.reduce((sum, a, i) => sum + a * v[i], 0);
const mean = points => points[0].map((_, i) => points.reduce((sum, p) => sum + p[i], 0) / points.length);
const mix = (a,b,t) => a.map((x,i) => x+(b[i]-x)*t);
const arc = (r, a, b, count) => Array.from({length:count+1}, (_, i) => polar(r,a+(b-a)*i/count));
const onSquare = a => polar(1 / Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a))), a);
function ringPolygon(a,b) {
  const corners = [];
  for (let k = -4; k < 10; k++) {
    const angle = (k + .5) * Math.PI / 2;
    if (angle > a && angle < b) corners.push(onSquare(angle));
  }
  return [onSquare(a), ...corners, onSquare(b), ...arc(.325,b,a,Math.max(4, Math.round((b-a)/slotAngle)*5))];
}
const [ax,az] = polar(1, axisAngle);
function flipPoint([x,y,z], angle) {
  const longitudinal = x*ax + z*az, lateral = -x*az + z*ax;
  const c = Math.cos(angle), s = Math.sin(angle), v = c*lateral + s*y;
  return [ax*longitudinal-az*v,c*y-s*lateral,az*longitudinal+ax*v];
}
export function spin([x,y,z], angle) {
  const c=Math.cos(angle),s=Math.sin(angle);
  return [c*x-s*z,y,s*x+c*z];
}
function polygonContains([x,y], points) {
  let inside=false;
  for (let j=points.length-1,i=0;i<points.length;j=i++) {
    const [xa,ya]=points[j], [xb,yb]=points[i];
    if ((ya>y)!==(yb>y) && x < xa+(xb-xa)*(y-ya)/(yb-ya)) inside=!inside;
  }
  return inside;
}
export function renderer(canvas) {
  const context = canvas.getContext('2d');
  let projected = [], project;
  function draw({ring,cap}, camera, preview, controls) {
    const width=canvas.clientWidth, height=canvas.clientHeight, mobile=width<=740, dpr=Math.min(devicePixelRatio || 1,2);
    if (canvas.width !== Math.round(width*dpr) || canvas.height !== Math.round(height*dpr)) {
      canvas.width=Math.round(width*dpr); canvas.height=Math.round(height*dpr);
    }
    context.setTransform(dpr,0,0,dpr,0,0);
    context.clearRect(0,0,width,height);
    const offset=canvas.getBoundingClientRect().top;
    const top=mobile ? Math.max(100,...Array.from(document.querySelectorAll('.puzzle-switcher,.lab-setup,.setup-dock'),
      node=>node.getBoundingClientRect().bottom-offset+6)) : 0;
    const room=mobile ? Math.max(60,controls.querySelector('.moves-dock').getBoundingClientRect().top-offset-top) : height;
    const view=perspectiveCamera(camera.yaw,camera.pitch,1.49,camera.zoom,Math.min(width*(mobile?.32:.215),room*.37),
      width*(mobile?.5:.42),top+room*.5);
    project = view.project;
    const faces=[];
    const add = (points,color,kind,sticker,normal) => {
      const pivot = mean(points), cameraOffset = view.eye.map((v,i)=>v-pivot[i]);
      if (dot(normal,cameraOffset)<=0) return;
      faces.push({kind, color, points:points.map(project), pivot, sticker:sticker?.map(project), z:dot(view.forward,pivot)});
    };
    function prism(polygon, angle, sides, flipped, kind, winding = 1) {
      // Leave narrow gaps between physical pieces without changing hit areas.
      const center2=mean(polygon);
      const verts=polygon.map(p=>mix(p,center2,.021));
      const map = kind==='cap'
        ? (p)=>flipPoint(p,angle)
        : preview?.move===0 ? (p)=>flipPoint(p,angle) : (p)=>spin(p,angle);
      const h=kind==='cap' ? halfHeight+.018 : halfHeight;
      const pts=(points,y)=>points.map(([x,z])=>map([x,y,z]));
      for (const sign of [1,-1]) {
        const topColor = face[Number((sign===-1)!==flipped)];
        add(pts(verts,sign*h),topColor,kind,pts(verts.map(p=>mix(p,center2,.062)),sign*h),map([0,sign,0]));
      }
      // Determine which boundary was on a visible exterior side in the home
      // wedge before its moves. Every interior radial edge stays dark.
      for (let i=0;i<verts.length;i++) {
        const a2=verts[i], b2=verts[(i+1)%verts.length];
        const normal=map([winding*(b2[1]-a2[1]),0,winding*(a2[0]-b2[0])]);
        const colIndex=sides?.[i];
        const shape=pts([a2,b2],h).concat(pts([b2,a2],-h));
        const center3=mean(shape);
        add(shape,colIndex===undefined?body:colors[colIndex],kind,
          colIndex===undefined ? null : shape.map(p=>mix(p,center3,.105)),normal);
      }
    }
    for (let start=0;start<12;start++) {
      const value=ring[start];
      if (value===ring[(start+11)%12]) continue;
      const id=value&7, flipped=Boolean(value&8), count=id%2?1:2, angle=base+start*slotAngle;
      const homeSlot = Math.floor(id/2)*3+(id%2?2:0);
      const homeAngle = base+homeSlot*slotAngle;
      const homePoly=ringPolygon(homeAngle,homeAngle+count*slotAngle);
      const sides=Object.fromEntries(homePoly.slice(0,count===1?1:2).map((p,i)=>{
        const mid=mean([p,homePoly[i+1]]);
        const side=Math.abs(mid[0])>Math.abs(mid[1]) ? (mid[0]>0?0:2) : (mid[1]>0?1:3);
        return [i,side];
      }));
      const moving = preview && (preview.move>0 || start<6);
      const actionAngle = moving ? (preview.move===0?Math.PI:(preview.move>6?preview.move-12:preview.move)*slotAngle) * preview.fraction : 0;
      const shift = flipped ? angle+homeAngle+count*slotAngle : angle-homeAngle;
      const polygon = homePoly.map(([x,z]) => {
        const [xx,,zz] = spin([x,0,flipped?-z:z],shift);
        return [xx,zz];
      });
      prism(polygon,actionAngle,sides,flipped,'ring',flipped?-1:1);
    }
    for (let side=0;side<2;side++) {
      const a=base+side*Math.PI;
      prism(arc(.305,a+.018,a+Math.PI-.018,24),side===0&&preview?.move===0?Math.PI*preview.fraction:0,
        null,side===0&&Boolean(cap),'cap');
    }
    const fill=(points,color) => {
      context.beginPath(); context.moveTo(...points[0]); for (const p of points.slice(1)) context.lineTo(...p);
      context.closePath(); context.fillStyle=color;context.fill();
    };
    projected=faces.sort((a,b)=>a.z-b.z);
    for (const f of projected) {
      fill(f.points,body);
      if(f.sticker) fill(f.sticker,f.color);
    }
  }
  return {draw, pick(x,y) {
    const face=projected.findLast(({points})=>polygonContains([x,y],points));
    if (!face) return null;
    const a=project(spin(face.pivot,-.04)), b=project(spin(face.pivot,.04));
    return {kind:face.kind, tangent:b.map((v,i)=>v-a[i])};
  }};
}
