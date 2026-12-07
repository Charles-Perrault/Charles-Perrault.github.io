import {add, cross, dot, scale, sides} from '../curvy-copter-plus/puzzle.mjs';
import {corners} from './model.mjs';

const alpha=Math.acos(1/3); // angle between adjacent corner shafts
// A pair of bevel gears has sin(pitch angle) proportional to tooth count
// at a common cone distance. The pitch-cone angles sum to the shaft angle.
const bigPitch=Math.atan2(8*Math.sin(alpha),5+8*Math.cos(alpha));
const tau=2*Math.PI;
export const pitchAngles=[bigPitch,alpha-bigPitch];
const sub=(a,b)=>add(a,scale(b,-1));
const norm=v=>scale(v,1/Math.hypot(...v));
const shell=[.042,.05,.065];
const darker=[.063,.075,.095];
const sideNormals=sides.map(side=>side.axis);
const colors=sides.map(({color})=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255));
const outline=['.05','.14','.24','.40','.60','.76','.86','.95'].map(Number);
const heights=[-.04,-.04,-.036,.054,.054,-.036,-.04,-.04];

function clip(poly,normal) {
  if(!poly.length)return poly;
  const next=[];
  for(let i=0;i<poly.length;i++){
    const p=poly[i],q=poly[(i+1)%poly.length],a=dot(p,normal),b=dot(q,normal);
    if(a>=-1e-10)next.push(p);
    if(a*b < -1e-20)next.push(add(p,scale(sub(q,p),a/(a-b))));
  }
  return next;
}

function unwrap(poly, radius) {
  const samples=poly.map(p=>scale(p,radius/Math.max(...p.map(Math.abs))));
  return samples.slice(1,-1).map((p,i)=>[samples[0],p,samples[i+2]]);
}

export const meshes=corners.map(({signs,teeth,axis})=>{
  const mate=signs.map((x,i)=>i===0?-x:x), toward=norm(sub(mate,scale(axis,dot(axis,mate))));
  const tangent=cross(axis,toward);
  const pitch=pitchAngles[Number(teeth===5)];
  const makeBand=(inset)=>Array.from({length:teeth},(_,tooth)=>outline.map((fraction,index)=>{
    // The small gear's valley matches the neighboring large gear's tooth.
    const phi=tau*(tooth+fraction-.5+(teeth===5?.5:0))/teeth;
    const radius=Math.tan(pitch+heights[index]-inset);
    return add(axis,scale(add(scale(toward,Math.cos(phi)),scale(tangent,Math.sin(phi))),radius));
  })).flat();
  const boundary=makeBand(0), inner=makeBand(.031);
  const triangles=[];
  function emitFan(loop, sticker){
    for(let i=0;i<loop.length;i++){
      const fan=[axis,loop[i],loop[(i+1)%loop.length]];
      for(const [face,normal] of sideNormals.entries()){
        let clipped=fan;
        for(const other of sideNormals)if(other!==normal)clipped=clip(clipped,sub(normal,other));
        for(const vertices of unwrap(clipped,sticker?1.004:1)) {
          const [a,b,c]=vertices;
          if(Math.hypot(...cross(sub(b,a),sub(c,a)))<1e-9)continue;
          triangles.push({vertices,normal,ink:sticker?colors[face]:shell,sticker});
        }
      }
    }
  }
  emitFan(boundary,false);
  emitFan(inner,true);
  // Guard bevel thickness; use the same piece silhouette as its front cap.
  for(let i=0;i<boundary.length;i++){
    const a=boundary[i], b=boundary[(i+1)%boundary.length];
    const pa=scale(a,1/Math.max(...a.map(Math.abs))),pb=scale(b,1/Math.max(...b.map(Math.abs)));
    const pc=scale(pb,.77),pd=scale(pa,.77);
    const normal=norm(cross(sub(pb,pa),sub(pd,pa)));
    for(const vertices of [[pa,pb,pc],[pa,pc,pd]])triangles.push({vertices,normal,ink:darker});
  }
  return triangles;
});
