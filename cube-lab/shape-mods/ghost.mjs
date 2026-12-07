/** A shape-changing 3×3 mechanism with independently parked axial slabs.
 *  Adam Cowan/Meffert established the misaligned shell. These dimensions are
 *  a digital reconstruction, not factory measurements. The 28° staircase
 *  follows the documented Distorted Android Ghost Cube model.
 */
export const ghostAxis = 0;
export const ghostIncrement = 28;
export const ghostRest = Object.freeze([-ghostIncrement, 0, ghostIncrement]);
const home = Object.freeze([0, 0, 0]);
const toRadians = degrees => degrees * Math.PI / 180;

const outward = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const shellCenter = [-.08, -.12, -.16].map(x => x * 2/3);
const dot = (a,b) => a.reduce((sum,x,i) => sum+x*b[i],0);
// In shell coordinates the solved outline is a unit half-sided cube with a
// small center shift. Rotate the face normals back into mechanism coordinates.
function around(axis, angle, p) {
  const c = Math.cos(angle), s = Math.sin(angle), projection = dot(axis,p);
  const cross = [axis[1]*p[2]-axis[2]*p[1], axis[2]*p[0]-axis[0]*p[2], axis[0]*p[1]-axis[1]*p[0]];
  return p.map((v,i) => v*c + cross[i]*s + axis[i]*projection*(1-c));
}
const diagonal = [Math.SQRT1_2,0,Math.SQRT1_2];
export const ghostGeometry = {
  shell: outward.map(n => ({
    normal: around(diagonal, toRadians(-10), around([0,1,0], toRadians(-45), n)),
    offset: 1 + dot(n,shellCenter),
    color: '#dde1eb',
  })),
  parked: {axis: ghostAxis, radians: ghostRest.map(toRadians)},
};

function validOffsets(offsets) {
  return Array.isArray(offsets) && offsets.length === 3 &&
    offsets.every(a => a === -ghostIncrement || a === 0 || a === ghostIncrement) &&
    offsets[0] <= offsets[1] && offsets[1] <= offsets[2];
}

export function ghostLegalMove(offsets, move) {
  if (!validOffsets(offsets) || !Number.isInteger(move?.axis) || move.axis < 0 || move.axis > 2 ||
      !Number.isInteger(move.layer) || move.layer < 0 || move.layer > 2) return false;
  if (!move.offset) {
    return (move.direction === 1 || move.direction === -1) &&
      (move.axis === ghostAxis || offsets.every(a => a === offsets[0]));
  }
  if (move.axis !== ghostAxis || ![ghostIncrement, -ghostIncrement, ghostIncrement*2, -ghostIncrement*2].includes(move.angle)) return false;
  return validOffsets(offsets.map((old,i) => i === move.layer ? old + move.angle : old));
}

export function ghostApply(offsets, move) {
  if (!ghostLegalMove(offsets,move)) return null;
  if (move.offset) return {offsets:offsets.map((old,i) => i===move.layer?old+move.angle:old), cubical:null};
  return {offsets:offsets.slice(), cubical:move};
}

export function ghostAlign(offsets, target=home) {
  if (!validOffsets(offsets) || !validOffsets(target)) throw RangeError('Invalid Ghost Cube layer offsets.');
  const moves = [];
  const make = layer => ({axis:ghostAxis, layer, offset:true, angle:target[layer]-offsets[layer]});
  // Lower along the staircase first, then raise in reverse. Every
  // intermediate triple stays monotone; each differing slab moves once.
  for (const layer of [0,1,2]) if (target[layer] < offsets[layer]) moves.push(make(layer));
  for (const layer of [2,1,0]) if (target[layer] > offsets[layer]) moves.push(make(layer));
  return moves;
}
