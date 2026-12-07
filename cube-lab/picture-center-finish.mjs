import { PictureState } from './cube-display.mjs';
import { isPictureSolved } from './picture-equivalence.mjs';
import { solveBlindCentersInPlace } from './solver.mjs';

const parity = permutation => {
  let odd = false;
  for (let i=0; i<permutation.length; i++) for (let j=0; j<i; j++) {
    if (permutation[j] > permutation[i]) odd = !odd;
  }
  return odd;
};

function assignTargets(actual, desired) {
  const targets = Array(actual.length).fill(-1);
  const rest = new Map();
  for (const [i,key] of desired.entries()) {
    if (actual[i] === key) targets[i] = i;
    else {
      if (!rest.has(key)) rest.set(key,[]);
      rest.get(key).push(i);
    }
  }
  for (const [i,key] of actual.entries()) if (targets[i] < 0) {
    const target = rest.get(key)?.shift();
    if (target == null) return null;
    targets[i] = target;
  }
  if (parity(targets)) {
    // An invisible swap within one class changes labeled parity without
    // changing the goal. Break as few already-correct assignments as possible.
    let candidate, minPenalty = Infinity;
    for (let i=0; i<targets.length; i++) for (let j=i+1; j<targets.length; j++) {
      if (actual[i] !== actual[j]) continue;
      const penalty = Number(targets[i]===i) + Number(targets[j]===j) -
                      Number(targets[j]===i) - Number(targets[i]===j);
      if (penalty < minPenalty) { candidate=[i,j]; minPenalty=penalty; }
    }
    if (!candidate) return null;
    const [a,b] = candidate;
    [targets[a],targets[b]] = [targets[b],targets[a]];
  }
  return targets;
}

/**
 * Fast alternative when the rim and fixed centers already look solved.
 * Preserve them with center-only commutators and aim at matching image tiles,
 * not hidden face identities. Returns null when the usual solver should run.
 * Replays before returning any move; does not mutate the caller's snapshot.
 */
export function planPictureCenterFinish(state, groups) {
  const n=state.size;
  if (!groups || new Set(groups).size===6 || n<4 || n>14) return null;
  const [cols,rows,faces,turns]=state.channels;
  const last=n-1, mid=(n-1)/2;
  const visible=(face,row,col) =>
    groups[faces.stickerAt(face,row,col)]===groups[face] &&
    rows.stickerAt(face,row,col)===row && cols.stickerAt(face,row,col)===col &&
    !((turns.stickerAt(face,row,col)+cols.orientations[face])&3);

  for (let f=0; f<6; f++) {
    for (let i=0; i<n; i++) {
      if (!visible(f,i,0) || !visible(f,i,last) || !visible(f,0,i) || !visible(f,last,i)) return null;
    }
    if (Number.isInteger(mid) && !visible(f,mid,mid)) return null;
  }

  try {
    let orbit, targets, indices;
    const moves=[];
    solveBlindCentersInPlace(faces, ({moves:chunk}) => {
      if (moves.length + chunk.length > 2000) throw new Error('Center shortcut is too long.');
      moves.push(...chunk);
    }, (face,row,col,slots,layers) => {
      if (layers !== orbit) {
        orbit = layers;
        const key = (f,r,c) => (f*n+r)*n+c;
        const classKey = (f,r,c) => key(groups[f],r,c);
        const absolute = slots.map(([f,r,c])=>[f,layers[r],layers[c]]);
        indices = new Map(absolute.map(([f,r,c],i)=>[key(f,r,c),i]));
        targets = assignTargets(absolute.map(([f,r,c])=>classKey(
          faces.stickerAt(f,r,c),rows.stickerAt(f,r,c),cols.stickerAt(f,r,c),
        )), absolute.map(([f,r,c])=>classKey(f,r,c)));
        if (!targets) throw new Error('Cannot assign a legal visual center permutation.');
      }
      return targets[indices.get((face*n+row)*n+col)];
    });
    const replay = new PictureState(n,{
      faces:state.channels.map(channel=>channel.faces.map(face=>face.slice())),
      orientations:cols.orientations,
    });
    for (const move of moves) replay.apply(move);
    return isPictureSolved(replay,groups) ? moves : null;
  } catch {
    return null;
  }
}
