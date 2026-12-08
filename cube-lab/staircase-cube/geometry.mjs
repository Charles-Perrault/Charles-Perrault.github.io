import {add,scale} from '../shape-mods/geometry.mjs';
import {carrierId,octants} from './model.mjs';

// Align the pCubes section vertically: its z is up and its y is depth.
const upright=([x,y,z])=>[x,z,-y], signs=[-1,1], key=p=>p.join(',');
const axes=[[1,0,0],[0,1,0],[0,0,1]];
export const palette=[['#ef554c','#f49037'],['#f1d44b','#efece4'],['#3bb577','#4c82e0']];
const between=normal=>[0,1,2].filter(i=>!normal[i]);
function face(p,axis,sign,radii,tag,join=()=>false){
  const n=scale(axes[axis],sign), mid=add(p,scale(n,radii[axis]));
  const [a,b]=between(n);
  const polygon=gap=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t])=>{
    const q=mid.slice();
    q[a]+=s*(radii[a]-(join(a,s)?0:gap));q[b]+=t*(radii[b]-(join(b,t)?0:gap));
    return q;
  });
  return {center:mid,normal:n,color:tag,body:polygon(0),ink:tag?polygon(.026):null};
}
function stairs(n,steps){
  const cells=[];
  for(let level=0;level<steps;level++)for(let x=level;x<steps;x++)for(const y of [0,1]){
    const p=upright([2*x-n+1,2*y-1,2*(n-steps+level)-n+1]);
    cells.push({p,id:carrierId(p)});
  }
  const byPos=new Map(cells.map(o=>[key(o.p),o])),carriers=octants.map(()=>[]);
  const neighbor=(p,axis,sign)=>byPos.get(key(add(p,scale(axes[axis],2*sign))));
  for(const {p,id} of cells)for(let a=0;a<3;a++)for(const side of signs){
    const next=neighbor(p,a,side);
    if(next?.id===id)continue;
    const ink=next?null:palette[a][Number(side>0)];
    carriers[id].push(face(scale(p,1/n),a,side,Array(3).fill(1/n),ink,(j,s)=>{
      const same=neighbor(p,j,s);return same?.id===id&&!neighbor(same.p,a,side);
    }));
  }
  return {carriers,cells:cells.length,name:steps===3?'Staircase Cube':'Staircase Cube Master'};
}
function trominoes(){
  const carriers=octants.map(()=>[]);
  // The positive-offset source cube occupies the four majority-negative
  // octants after its three outside corner-pair removals; the negative
  // cube occupies the other four. Each source side of the cut is 1 or 2
  // lattice units deep; colored surfaces are on the pre-cut boundaries.
  for(const x of signs)for(const y of signs)for(const z of signs){
    const s=[x,y,z], offset=x+y+z>0?-1:1;
    const p=upright(s),dimsSigned=upright(s.map(u=>u*(u===offset?2:1)));
    const radii=dimsSigned.map(v=>Math.abs(v)/4),mid=p.map((u,i)=>u*radii[i]);
    for(let a=0;a<3;a++)for(const side of signs){
      const ink=side===p[a]?palette[a][Number(side>0)]:null;
      carriers[carrierId(p)].push(face(mid,a,side,radii,ink));
    }
  }
  return {carriers,cells:14,name:'Linked Trominoes'};
}
export const variants={classic:stairs(4,3),master:stairs(6,4),linked:trominoes()};
