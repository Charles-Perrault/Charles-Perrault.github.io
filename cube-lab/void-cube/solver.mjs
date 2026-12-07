import { parseMoves } from '../cube.mjs';
import CubeModel from '../vendor/cubejs/cube.mjs';
import { applyMove, colorFrames, isSolved } from './model.mjs';

const letters = 'URFDLB';
function validated(state) {
  if ((!Array.isArray(state) && !(state instanceof Uint8Array)) || state.length !== 48) {
    throw new TypeError('Expected exactly 48 visible Void Cube stickers.');
  }
  const counts = Array(6).fill(0);
  for (const color of state) {
    if (!Number.isInteger(color) || color < 0 || color >= 6) throw new TypeError('Unknown Void Cube sticker color.');
    counts[color]++;
  }
  if (counts.some(n => n !== 8)) throw new TypeError('Expected eight stickers of every Void Cube color.');
}
const parity = values => values.reduce((p,v,i) => p ^ (values.slice(i+1).filter(w => w < v).length % 2),0);
const sumMod = (values, modulus) => values.reduce((sum,n) => sum+n,0) % modulus;

function encode(state, frame) {
  let offset = 0, facelets = '';
  const symbol = Object.fromEntries(frame.map((color,face) => [color,letters[face]]));
  for (let face = 0; face < 6; face++) for (let i = 0; i < 9; i++) {
    facelets += i === 4 ? letters[face] : symbol[state[offset++]];
  }
  return facelets;
}

export function inferFrame(state) {
  validated(state);
  for (const frame of colorFrames) {
    const facelets = encode(state, frame), cube = CubeModel.fromString(facelets);
    // Cubejs's parser does not reject all malformed color arrangements.
    // Roundtrip ensures every cubie label/orientation was actually decoded.
    if (new Set(cube.cp).size !== 8 || new Set(cube.ep).size !== 12 ||
        cube.asString() !== facelets || sumMod(cube.co,3) || sumMod(cube.eo,2) ||
        parity(cube.cp) !== parity(cube.ep)) continue;
    return {frame, cube};
  }
  throw new Error('No legal center frame fits these Void Cube stickers.');
}

let solverReady;
export async function solveVoid(state, report = () => {}) {
  // Do not read or construct move history. Choose a fixed-center target
  // consistent with the visible pieces, even for physical Void parity.
  validated(state);
  if (isSolved(state)) return [];
  report(undefined,'Finding a legal hidden center frame');
  const {cube} = inferFrame(state);
  if (!solverReady) solverReady = import('../vendor/cubejs/solve.mjs').then(({default:Cube}) => Cube.initSolver());
  report(undefined,'Planning a Void Cube solution');
  await solverReady;
  const moves = parseMoves(cube.solve(),3);
  if (moves.some(m => m.layer === 1 || m.endLayer != null)) throw new Error('Unexpected non-face turn in Void solve.');
  report(.9,'Verifying visible stickers');
  const result = moves.reduce(applyMove,state);
  if (!isSolved(result)) throw new Error('Void Cube solution did not replay to solved.');
  report(1,'Solution verified');
  return moves;
}
