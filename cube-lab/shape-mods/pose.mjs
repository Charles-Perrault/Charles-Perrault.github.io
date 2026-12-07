import { BarrelState, rotateNormal } from '../barrel/model.mjs';
import { rotateOn } from './geometry.mjs';

// A signed basis label is 2*axis + (negative ? 1 : 0).
const home = new BarrelState();
const rotations = [[0,1,2,3,4,5]], seen = new Set(['012345']);
for (const pose of rotations) for (const axis of [0,1,2]) {
  const next = pose.map(n=>rotateNormal(n,axis,1)), key = next.join('');
  if(!seen.has(key)) { seen.add(key); rotations.push(next); }
}

export function rigidPoint(p, orientation) {
  const result = [0,0,0];
  for(let axis=0; axis<3; axis++){
    const target = orientation[2*axis];
    result[target>>1] = (target&1 ? -1 : 1)*p[axis];
  }
  return result;
}

function pieceOrientation(state,id) {
  const start=home.pieces[id], current=state.pieces[id];
  const normal=start.stickers.find(n=>n>=0);
  if(normal===undefined) return rotations[0]; // Invisible core.
  const center=start.stickers.filter(n=>n>=0).length===1;
  const frame=rotations.find(pose=>
    start.stickers.every((color,n)=>current.stickers[pose[n]]===color) &&
    (!center || pose[2*((normal>>1)+1)%6]===state.centerDirections[normal]));
  if(!frame) throw Error('Cannot render an invalid shape-mod piece orientation');
  return frame;
}

/**
 * For a settled mechanism state, render each rigid piece in its recovered
 * pose, then apply non-cardinal real-space parking or turn animation.
 */
export function posePieces(state, original, {axis=1,radians=[0,0,0]}={}, preview=null) {
  return original.map(({faces},id)=>{
    const cell=state.pieces[id].position.map(x=>1+x/2);
    const frame=pieceOrientation(state,id), parked=radians[cell[axis]];
    const twist=preview && cell[preview.axis]===preview.layer?preview.angle:0;
    const transform=point=>{
      let p=rigidPoint(point,frame);
      // Lattice turns are expressed in the mechanism frame. An orthogonal
      // move is only legal when all parked phases match, so it precedes
      // the common physical rotation. Partial moves share the parking axis.
      if(twist) p=rotateOn(p,preview.axis,twist);
      if(parked) p=rotateOn(p,axis,parked);
      return p;
    };
    return {cell,faces:faces.map(({points,normal,color})=>({points:points.map(transform),normal:transform(normal),color}))};
  });
}
