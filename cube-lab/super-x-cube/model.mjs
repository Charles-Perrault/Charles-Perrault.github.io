import { ShapeCuboid } from '../cuboid/model.mjs';

// Grigoriev/Hladzilin Super X-Cube: a 3^3 grid of rigid cubies, four
// perpendicular square arms, and two round axial caps cut by that same grid.
// Units are one core cubie wide. This is not Cowan's Super X hybrid.
const colors = ['#f58b38','#eb4e4e','#4abd77','#3f83db','#f5f3e7','#f4cb3a'];
const radius = 1.2, capHeight = .5, armDepth = 1;
const axes = [0,1,2];

function boxFaces(out, low, high, ink) {
  for (const axis of axes) for (const sign of [1,-1]) {
    const color=ink(axis,sign);
    if (color === undefined) continue; // a union's hidden mating face
    const a=(axis+1)%3,b=(axis+2)%3;
    const vertices=[[low[a],low[b]],[high[a],low[b]],[high[a],high[b]],[low[a],high[b]]].map(([u,v])=>{
      const point=[0,0,0];point[axis]=sign>0?high[axis]:low[axis];point[a]=u;point[b]=v;return point;
    });
    if(sign<0) vertices.reverse();
    out.push({vertices,color});
  }
}

function clip(poly,nx,ny,limit) {
  const out=[];
  for(let i=0;i<poly.length;i++) {
    const a=poly[i],b=poly[(i+1)%poly.length],da=nx*a[0]+ny*a[1]-limit,db=nx*b[0]+ny*b[1]-limit;
    if(da<=1e-10) out.push(a);
    if((da<0&&db>0)||(da>0&&db<0)) {
      const t=da/(da-db);out.push(a.map((v,j)=>v+t*(b[j]-v)));
    }
  }
  return out;
}

function geometry(doubled) {
  const p=doubled.map(n=>n/2), low=p.map(n=>n-.5), high=p.map(n=>n+.5), out=[];
  const exterior=(axis,sign)=>p[axis]===sign;
  const color=(axis,sign)=>exterior(axis,sign)?colors[axis*2+Number(sign<0)]:null;

  boxFaces(out,low,high,(axis,sign)=>axis<2&&exterior(axis,sign)?undefined:color(axis,sign));
  for(const axis of [0,1]) if(p[axis]) {
    const sign=p[axis], lo=low.slice(), hi=high.slice();
    if(sign>0){lo[axis]=hi[axis];hi[axis]+=armDepth;}
    else {hi[axis]=lo[axis];lo[axis]-=armDepth;}
    boxFaces(out,lo,hi,(i,s)=>i===axis&&s!==sign?undefined:color(i,s));
  }
  if (!p[2]) return out;
  const side=p[2], base=side*1.5001, end=side*(1.5+capHeight), paint=color(2,side);
  let poly=[[low[0],low[1]],[high[0],low[1]],[high[0],high[1]],[low[0],high[1]]];
  const segments=48;
  for(let i=0;i<segments;i++) {
    const angle=2*Math.PI*(i+.5)/segments;
    poly=clip(poly,Math.cos(angle),Math.sin(angle),radius*Math.cos(Math.PI/segments));
  }
  const on=z=>poly.map(([x,y])=>[x,y,z]);
  const top=on(end);
  if(side<0) top.reverse();
  out.push({vertices:top,color:paint});
  for(let i=0;i<poly.length;i++) {
    const a=poly[i],b=poly[(i+1)%poly.length];
    const circular=Math.hypot((a[0]+b[0])/2,(a[1]+b[1])/2)>radius-.012;
    const vertices=[[...a,base],[...b,base],[...b,end],[...a,end]];
    if(side<0)vertices.reverse();
    out.push({vertices,color:circular?paint:null});
  }
  return out;
}

export function rotateNormal(normal,axis,direction) {
  const from=normal>>1,a=(axis+1)%3,b=(axis+2)%3;
  if(from===axis)return normal;
  const sign=(normal&1?-1:1)*(from===a?direction:-direction);
  return 2*(from===a?b:a)+Number(sign<0);
}

export const whole = axis => [0,1,2].map(layer=>({axis,layer,direction:1}));
export const invert = move => ({...move,direction:-move.direction});
export const rotations=[{normals:[0,1,2,3,4,5],moves:[]}];
const seen=new Set(['012345']);
for(const {normals,moves} of rotations) for(const axis of axes) {
  const next=normals.map(n=>rotateNormal(n,axis,1)),key=next.join('');
  if(seen.has(key))continue;
  seen.add(key);
  rotations.push({normals:next,moves:[...moves,...whole(axis)]});
}

export class SuperXState extends ShapeCuboid {
  constructor(){super([3,3,3]);}
  get solved() {
    // pCubes accepts any globally rotated solved orientation.
    const centers=this.centers;
    return this.pieces.every(({stickers})=>stickers.every((color,n)=>color<0||centers[n]===color));
  }
  get centers() {
    const result=[];
    for(const {position,stickers} of this.pieces) if(position.filter(Boolean).length===1) {
      const normal=stickers.findIndex(color=>color>=0);
      result[normal]=stickers[normal];
    }
    return result;
  }
  snapshot(){return structuredClone({puzzle:'super-x-cube',version:1,pieces:this.pieces});}
}

export function restoreSnapshot(snapshot,state=new SuperXState()) {
  const home=new SuperXState().pieces, occupied=new Set();
  const pieces=snapshot?.pieces;
  if(snapshot?.puzzle!=='super-x-cube'||snapshot.version!==1||!Array.isArray(pieces)||pieces.length!==27)
    throw Error('Invalid Super X-Cube state.');
  const poses=[];
  for(let i=0;i<27;i++) {
    const p=pieces[i], h=home[i];
    if(!Array.isArray(p?.position)||p.position.length!==3||!p.position.every(n=>[-2,0,2].includes(n))||
       !Array.isArray(p.stickers)||p.stickers.length!==6||!p.stickers.every(n=>Number.isInteger(n)&&n>=-1&&n<6))
      throw Error('Invalid Super X-Cube piece.');
    const key=String(p.position);
    if(occupied.has(key))throw Error('Two pieces share a slot.');
    occupied.add(key);
    const pose=rotations.find(({normals})=>{
      const position=[0,0,0];
      for(const axis of axes) {
        const n=normals[2*axis];
        position[n>>1]=h.position[axis]*(n&1?-1:1);
      }
      return position.every((v,i)=>v===p.position[i])&&h.stickers.every((color,n)=>p.stickers[normals[n]]===color);
    });
    if(!pose)throw Error('Impossible Super X-Cube piece orientation.');
    poses.push(pose);
  }
  if(state instanceof SuperXCube) {
    state.surfaces=home.map(piece=>geometry(piece.position));
    // x/y center arms are square; z center caps have fourfold symmetry.
    // Thus a rotation compatible with its sticker is enough for any center.
    for(let i=0;i<poses.length;i++) for(const move of poses[i].moves) {
      if(move.layer===0) spinSurfaces(state.surfaces[i],move.axis,move.direction);
    }
  }
  state.pieces=structuredClone(pieces);
  return state;
}
function spinSurfaces(surfaces,axis,direction) {
  const a=(axis+1)%3,b=(axis+2)%3;
  for(const {vertices} of surfaces) for(const v of vertices)
    [v[a],v[b]]=[-direction*v[b],direction*v[a]];
}
export class SuperXCube extends SuperXState {
  constructor() {super();this.surfaces=this.pieces.map(piece=>geometry(piece.position));}
  turn(move) {
    const level=this.levels(move.axis)[move.layer];
    const selected=this.pieces.map(p=>p.position[move.axis]===level);
    if(!super.turn(move))return false;
    for(let i=0;i<selected.length;i++)if(selected[i])spinSurfaces(this.surfaces[i],move.axis,move.direction);
    return true;
  }
}
