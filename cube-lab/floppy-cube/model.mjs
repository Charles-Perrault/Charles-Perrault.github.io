// The coordinate frame is X right, Y up, Z front. Each corner is
// orientated by its original and present X/Z signs; each edge can only flip.
export const cornerSlots=Object.freeze([
  Object.freeze([-1,0,-1]),Object.freeze([1,0,-1]),Object.freeze([1,0,1]),Object.freeze([-1,0,1]),
]);
export const moves=Object.freeze([
  Object.freeze({label:'F',axis:2,sign:1,slots:[2,3]}),
  Object.freeze({label:'R',axis:0,sign:1,slots:[1,2]}),
  Object.freeze({label:'B',axis:2,sign:-1,slots:[0,1]}),
  Object.freeze({label:'L',axis:0,sign:-1,slots:[0,3]}),
]);
export const home=Object.freeze({corners:Object.freeze([0,1,2,3]),edgeFlips:0});
export function turn(state, move) {
  if (!Number.isInteger(move)||!moves[move]) throw new RangeError('Floppy Cube allows only F, R, B and L half turns.');
  const [a,b]=moves[move].slots, corners=state.corners.slice();
  [corners[a],corners[b]]=[corners[b],corners[a]];
  return {corners,edgeFlips:state.edgeFlips^(1<<move)};
}
export const keyOf=({corners,edgeFlips}) => corners.join('')+':'+edgeFlips;
export const solved=state => state.edgeFlips===0 && state.corners.every((piece,slot)=>piece===slot);
export function validate(state) {
  if (!Array.isArray(state?.corners)||state.corners.length!==4||
      new Set(state.corners).size!==4||state.corners.some(i=>!Number.isInteger(i)||i<0||i>3)||
      !Number.isInteger(state.edgeFlips)||state.edgeFlips<0||state.edgeFlips>15) {
    throw new TypeError('Invalid Floppy Cube cubie snapshot.');
  }
}

export const cells=[];
for (const x of [-1,0,1]) for (const z of [-1,0,1]) cells.push(Object.freeze([x,0,z]));
Object.freeze(cells);
const color=(axis,sign)=>axis===0?(sign>0?'red':'orange'):
  axis===1?(sign>0?'white':'yellow'):(sign>0?'green':'blue');

export function stickerColor(state,cell,normal) {
  const axis=normal.findIndex(Boolean), sign=normal[axis];
  if(axis!==1&&cell[axis]!==sign)return null;
  const corner=cornerSlots.findIndex(p=>p[0]===cell[0]&&p[2]===cell[2]);
  if(corner>=0){
    const origin=cornerSlots[state.corners[corner]];
    // Every rigid move flips Y and exactly one of X/Z. Consequently the
    // two relative horizontal signs uniquely fix whether Y is upside down.
    const verticalSign=origin[0]*cell[0]*origin[2]*cell[2];
    return color(axis,axis===1?sign*verticalSign:origin[axis]);
  }
  const edge=moves.findIndex(move=>cell[move.axis]===move.sign);
  return color(axis,axis===1&&edge>=0&&(state.edgeFlips&(1<<edge))?-sign:sign);
}
