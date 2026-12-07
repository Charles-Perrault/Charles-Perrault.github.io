import { ShapeCuboid } from '../cuboid/model.mjs';
const sides = ['#f08e42','#e9574e','#f5d953','#f5f2e8','#5188e5','#43b76e'];
const radius = 1.5, segments = 48;
// Clip a piece's horizontal square against a regular polygon approximating a circle.
function clip(poly, nx, nz, limit) {
  const out=[];
  for(let i=0;i<poly.length;i++) {
    const a=poly[i], b=poly[(i+1)%poly.length], da=nx*a[0]+nz*a[1]-limit, db=nx*b[0]+nz*b[1]-limit;
    if(da<=1e-9) out.push(a);
    if((da<0 && db>0)||(da>0 && db<0)) { const t=da/(da-db); out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]); }
  }
  return out;
}
function geometry(position) {
  const [x,y,z]=position.map(v=>v/2), bottom=y-.5, top=y+.5;
  let poly=[[x-.5,z-.5],[x+.5,z-.5],[x+.5,z+.5],[x-.5,z+.5]];
  for(let i=0;i<segments;i++){const a=2*Math.PI*(i+.5)/segments;poly=clip(poly,Math.cos(a),Math.sin(a),radius*Math.cos(Math.PI/segments));}
  const surfaces=[];
  const points=height=>poly.map(([a,b])=>[a,height,b]);
  surfaces.push({vertices:points(top).reverse(),color:y===1?sides[3]:null});
  surfaces.push({vertices:points(bottom),color:y===-1?sides[2]:null});
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    const outer=Math.hypot(...mid)>radius-.015;
    const color=outer ? (Math.abs(mid[0])>Math.abs(mid[1])?sides[mid[0]>0?1:0]:sides[mid[1]>0?5:4]):null;
    const cut = p => p.some(v => Math.abs(Math.abs(v) - .5) < 1e-8);
    surfaces.push({vertices:[[a[0],bottom,a[1]],[a[0],top,a[1]],[b[0],top,b[1]],[b[0],bottom,b[1]]],color,outer,startCut:cut(a),endCut:cut(b)});
  }
  return surfaces;
}
// A signed normal is 2 * axis + (sign < 0). A tangent normal tracks the roll
// of each one-sticker center, which plain 3×3 facelets cannot distinguish.
export function rotateNormal(normal, axis, direction) {
  const source = normal >> 1, a = (axis + 1) % 3, b = (axis + 2) % 3;
  if (source === axis) return normal;
  const sign = (normal & 1 ? -1 : 1) * (source === a ? direction : -direction);
  return 2 * (source === a ? b : a) + Number(sign < 0);
}

export class BarrelState extends ShapeCuboid {
  constructor() {
    super([3,3,3]);
    this.centerIds = Array.from({length:6}, (_, normal) => this.pieces.findIndex(piece =>
      piece.position.filter(Boolean).length === 1 && piece.stickers[normal] === normal));
    this.centerDirections = this.centerIds.map((_, normal) => 2 * (((normal >> 1) + 1) % 3));
  }
  get solved() {
    return super.solved && this.centerDirections.every((dir, normal) => dir === 2 * (((normal >> 1) + 1) % 3));
  }
  snapshot() {
    return {pieces: this.pieces, centerDirections: this.centerDirections};
  }
  turn(move) {
    const level = this.levels(move.axis)[move.layer];
    const selected = this.centerIds.map(id => this.pieces[id].position[move.axis] === level);
    if (!super.turn(move)) return false;
    this.centerDirections = this.centerDirections.map((normal, i) => selected[i] ?
      rotateNormal(normal, move.axis, move.direction) : normal);
    return true;
  }
}

export class Barrel extends BarrelState {
  constructor() { super(); this.surfaces=this.pieces.map(piece=>geometry(piece.position)); }
  turn(move) {
    const level=this.levels(move.axis)[move.layer], selected=this.pieces.map(p=>p.position[move.axis]===level);
    const factor=this.factor(move.axis);
    if(!super.turn(move)) return false;
    const a=(move.axis+1)%3,b=(move.axis+2)%3;
    for(let i=0;i<this.surfaces.length;i++) if(selected[i]) for(const surface of this.surfaces[i]) for(const point of surface.vertices){
      const x=point[a],y=point[b];
      if(factor===2){point[a]=-x;point[b]=-y;} else {point[a]=-move.direction*y;point[b]=move.direction*x;}
    }
    return true;
  }
}
