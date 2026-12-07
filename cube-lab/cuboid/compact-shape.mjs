import { faces } from './model.mjs?v=6';

const AXES = [0, 1, 2];
const UNPAINTED = 0;
const MiB = 1024 ** 2;

function shapeMemoryBudget() {
  const device = globalThis.navigator?.deviceMemory;
  return Math.min(256, Math.max(64, (Number(device) || 4) * 32)) * MiB;
}
const bit = (normal, sign) => 1 << (2 * normal + Number(sign < 0));

export function shapeCapacity(dimensions, bytes = shapeMemoryBudget()) {
  if (!Array.isArray(dimensions) || dimensions.length !== 3 ||
      dimensions.some(n => !Number.isSafeInteger(n) || n < 1))
    throw new RangeError('Enter three positive whole dimensions.');
  const order = Math.max(...dimensions), pieces = dimensions.reduce((a, b) => a * b, 1);
  // One missing cell can expose at most six more faces. Allow both old
  // and new model buffers during resize, the skin index and CPU/GPU mesh copies.
  const grid = order ** 3, slabs = order ** 2;
  const surface = Math.min(6*pieces, 6*(slabs + grid - pieces));
  const estimate = 8*grid + 30*pieces + 48*Math.min(pieces,surface) + 32*surface + 40*slabs;
  if (!Number.isSafeInteger(estimate) || pieces > 0x7ffffffe || estimate > bytes)
    throw new RangeError('This shape-shifting cuboid needs too much estimated memory for this device. Try smaller dimensions or Rectangular mode.');
  return { order, pieces, estimate };
}

function rotateColors(mask, axis, factor, direction) {
  let next = 0;
  const a = (axis + 1) % 3, b = (axis + 2) % 3;
  for (const [id, { axis: normal, sign }] of faces.entries()) {
    const color = (mask >> (3 * id)) & 7;
    if (!color) continue;
    const targetAxis = factor === 2 || axis === normal ? normal : normal === a ? b : a;
    const targetSign = normal === axis ? sign : sign * (factor === 2 ? -1 : normal === a ? direction : -direction);
    next |= color << (3 * (2 * targetAxis + Number(targetSign < 0)));
  }
  return next;
}

export class CompactShape {
  constructor(dimensions) {
    const { order, pieces } = shapeCapacity(dimensions);
    this.dimensions = dimensions.slice();
    this.order = order;
    this.pieceCount = pieces;
    this.bias = order - 1;
    this.stride = [order * order, order, 1];
    this.grid = new Int32Array(order ** 3);
    this.positions = AXES.map(() => new Int16Array(pieces));
    this.paint = new Uint32Array(pieces);
    this.homePaint = new Uint32Array(pieces);
    this.counts = AXES.map(() => new Uint32Array(2 * order - 1));
    this.parity = dimensions.map(n => (n - 1) & 1);
    this.layers = new Array(3);
    this.skin = new Set();
    this.exposed = new Uint8Array(pieces);
    this.slice = new Int32Array(order * order);
    this.unsolved = 0;
    this.revision = 0;
    this.surfaceDirty = false;
    let id = 0;
    const [nx, ny, nz] = this.dimensions;
    for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++, id++) {
      const a = 2*x-nx+1, b = 2*y-ny+1, c = 2*z-nz+1;
      this.positions[0][id] = a;
      this.positions[1][id] = b;
      this.positions[2][id] = c;
      this.counts[0][a+this.bias]++;
      this.counts[1][b+this.bias]++;
      this.counts[2][c+this.bias]++;
      this.grid[this.index(a,b,c)] = id+1;
      let mask = 0, colors = 0;
      if (x === nx-1) { mask |= 1; colors |= 1; }
      if (x === 0)    { mask |= 2; colors |= 2 << 3; }
      if (y === ny-1) { mask |= 4; colors |= 3 << 6; }
      if (y === 0)    { mask |= 8; colors |= 4 << 9; }
      if (z === nz-1) { mask |= 16; colors |= 5 << 12; }
      if (z === 0)    { mask |= 32; colors |= 6 << 15; }
      this.paint[id] = this.homePaint[id] = colors;
      if(mask) { this.exposed[id] = mask; this.skin.add(id); }
    }
  }

  index(x,y,z) {
    const b = this.bias, n = this.order;
    return (((x+b)>>1)*n + ((y+b)>>1))*n + ((z+b)>>1);
  }

  occupant(x,y,z) {
    const b = this.bias, p = this.parity;
    return Math.abs(x) > b || Math.abs(y) > b || Math.abs(z) > b ||
      (x & 1) !== p[0] || (y & 1) !== p[1] || (z & 1) !== p[2] ? -1 : this.grid[this.index(x,y,z)]-1;
  }

  levels(axis) {
    return this.layers[axis] ??= Array.from(this.counts[axis].keys())
      .filter(i => this.counts[axis][i]).map(i => i-this.bias);
  }

  bounds() { return AXES.map(axis => { const l = this.levels(axis); return [l[0], l.at(-1)]; }); }

  factor(axis, levels = this.levels(axis)) {
    return levels.length > 1 && this.parity[(axis+1)%3] !== this.parity[(axis+2)%3] ? 2 : 1;
  }

  get solved() { return this.unsolved === 0; }

  isAtHome(id) {
    const [nx, ny, nz] = this.dimensions, [x,y,z] = this.positions;
    return this.paint[id] === this.homePaint[id] && z[id] === 2*(id%nz)-nz+1 &&
      y[id] === 2*(Math.floor(id/nz)%ny)-ny+1 && x[id] === 2*Math.floor(id/(ny*nz))-nx+1;
  }

  levelMoves(move) {
    if (move.layer !== undefined) return move;
    const levels = this.levels(move.axis);
    return {axis:move.axis,layer:Math.min(levels.length-1,Math.floor(move.sample*levels.length)),direction:move.direction};
  }

  // Enumerate only a plane of the lattice, not the full cuboid.
  visitPlane(axis, level, visit) {
    if (Math.abs(level) > this.bias || (level&1)!==this.parity[axis]) return;
    const a=(axis+1)%3,b=(axis+2)%3, al=this.levels(a), bl=this.levels(b);
    for (let u=al[0];u<=al.at(-1);u+=2) for(let v=bl[0];v<=bl.at(-1);v+=2) {
      const id=axis===0?this.grid[this.index(level,u,v)]:
        axis===1?this.grid[this.index(v,level,u)]:this.grid[this.index(u,v,level)];
      if(id) visit(id-1);
    }
  }

  updateSkin(id) {
    const [x,y,z]=this.positions, a=x[id], b=y[id], c=z[id];
    const mask = (this.occupant(a+2,b,c)<0?1:0) | (this.occupant(a-2,b,c)<0?2:0) |
      (this.occupant(a,b+2,c)<0?4:0) | (this.occupant(a,b-2,c)<0?8:0) |
      (this.occupant(a,b,c+2)<0?16:0) | (this.occupant(a,b,c-2)<0?32:0);
    if(mask && !this.exposed[id]) this.skin.add(id);
    else if(!mask && this.exposed[id]) this.skin.delete(id);
    this.exposed[id]=mask;
  }

  turn(input, deferSurface = false) {
    const { axis, layer, direction }=this.levelMoves(input);
    if (!AXES.includes(axis) || !Number.isInteger(layer) || ![1,-1].includes(direction)) return false;
    const levels=this.levels(axis), level=levels[layer];
    if(level===undefined) return false;
    const factor=this.factor(axis,levels), a=(axis+1)%3, b=(axis+2)%3;
    const coords=this.positions, count=this.counts, [x,y,z]=coords;
    let size=0;
    this.visitPlane(axis,level,id => { this.slice[size++]=id; this.grid[this.index(x[id],y[id],z[id])]=0; });
    for(let i=0;i<size;i++){
      const id=this.slice[i], previousHome=this.isAtHome(id);
      const u=coords[a][id],v=coords[b][id];
      const nu=factor===2?-u:-direction*v, nv=factor===2?-v:direction*u;
      count[a][u+this.bias]--; count[b][v+this.bias]--;
      count[a][nu+this.bias]++; count[b][nv+this.bias]++;
      coords[a][id]=nu; coords[b][id]=nv;
      // Most cells are internal and have no paint.
      if(this.paint[id]!==UNPAINTED) this.paint[id]=rotateColors(this.paint[id],axis,factor,direction);
      this.grid[this.index(x[id],y[id],z[id])]=id+1;
      this.unsolved += Number(previousHome)-Number(this.isAtHome(id));
    }
    if(factor===1 && levels.length===1) [this.parity[a],this.parity[b]]=[this.parity[b],this.parity[a]];
    this.layers[a]=this.layers[b]=undefined;
    if(deferSurface) this.surfaceDirty = true;
    if(!this.surfaceDirty)
      for(const d of [level-2,level,level+2]) this.visitPlane(axis,d,id=>this.updateSkin(id));
    this.revision++;
    return true;
  }

  oneTurnSolution() {
    if(this.solved) return [];
    let id=0;
    while(this.isAtHome(id)) id++;
    const from=this.positions.map(axis=>axis[id]);
    for(const axis of AXES){
      const layer=this.levels(axis).indexOf(from[axis]);
      for(const direction of this.factor(axis)===2?[1]:[1,-1]){
        const move={axis,layer,direction};
        if(!this.turn(move))continue;
        const solved=this.solved;
        this.turn({axis,layer,direction:-direction});
        if(solved)return [move];
      }
    }
    return null;
  }

  forSurface(move, angle, visit) {
    if(this.surfaceDirty) {
      // An instant run can change every slice. Rebuild the skin once at its
      // next visible frame rather than maintaining invisible intermediate meshes.
      for(let id=0;id<this.pieceCount;id++) this.updateSkin(id);
      this.surfaceDirty = false;
    }
    const level=move && angle ? this.levels(move.axis)[move.layer] : undefined;
    // Slice seams become exposed while the turning cubies rotate away.
    const cuts=new Map();
    if(level!==undefined) {
      const a=move.axis;
      for(const sign of [-1,1]) {
        this.visitPlane(a,level,id => cuts.set(id,(cuts.get(id)||0)|bit(a,sign)));
        this.visitPlane(a,level+sign*2,id => cuts.set(id,(cuts.get(id)||0)|bit(a,-sign)));
      }
    }
    for(const id of this.skin) visit(id,this.exposed[id]|(cuts.get(id)||0));
    for(const [id,mask] of cuts) if(!this.exposed[id]) visit(id,mask);
  }

  snapshot() {
    const [x,y,z]=this.positions;
    const pieces=Array.from({length:this.pieceCount},(_,id)=>({
      position:[x[id],y[id],z[id]], stickers:faces.map((_,face)=>((this.paint[id]>>(3*face))&7)-1),
    }));
    return {dimensions:this.dimensions,pieces};
  }

  scramble(random=Math.random,length=Math.max(12,6*this.order)) {
    return Array.from({length},()=>({axis:Math.floor(random()*3),sample:random(),direction:random()<.5?-1:1}));
  }
}
