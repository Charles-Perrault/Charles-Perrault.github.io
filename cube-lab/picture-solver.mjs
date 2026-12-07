import { faceCoordinates, parseMoves } from './cube.mjs?v=17';
import { solveBlindCentersInPlace } from './solver.mjs?v=20';
import { isPictureSolved } from './picture-equivalence.mjs';
export { isPictureSolved, pictureFaceGroups } from './picture-equivalence.mjs';

const notationFaces = 'URFDLB';
const opposite = (a, b) => Math.abs(a - b) === 3;
const rotations = [{ faces: [0, 1, 2, 3, 4, 5], axes: [] }];
const known = new Set(['012345']);
for (const { faces, axes } of rotations) {
  for (const axis of [0, 1, 2]) {
    const next = faces.map(face => {
      const normal = faceCoordinates[face].normal;
      const first = (axis + 1) % 3, second = (axis + 2) % 3;
      const turned = [...normal];
      turned[first] = -normal[second];
      turned[second] = normal[first];
      return faceCoordinates.findIndex(({ normal }) => normal.every((value, i) => value === turned[i]));
    });
    const key = next.join('');
    if (known.has(key)) continue;
    known.add(key);
    rotations.push({ faces: next, axes: [...axes, axis] });
  }
}

function repeatOnFaces(word, repeats, faces, size) {
  const notation = word.replace(/[URFDLB]/g, letter => notationFaces[faces[notationFaces.indexOf(letter)]]);
  const moves = parseMoves(notation, size);
  return Array.from({ length: repeats }, () => moves).flat();
}

// These words leave every corner and edge in place. The first rotates only
// the two named faces by opposite quarter turns. The other rotates only U by 180°.
const halfTwist = "R U R' U";

/**
 * Finish a position whose colors already form uniform faces. Corners and
 * wings are uniquely specified by their colors and their physical orbit.
 * Each center orbit then has even parity (its generators' permutation signs
 * are determined by the corresponding corner and wing orbit signs).
 */
export function finishPicture(state, emit, groups) {
  if (groups && isPictureSolved(state, groups)) return;
  const { size, channels } = state;
  const [columns, rows, faces, turns, columnHigh, rowHigh] = channels;
  const orient = rotations.find(({ faces: destinations }) => destinations.every((face, from) =>
    face === faces.stickerAt(from, 0, 0)));
  if (!orient) throw new Error('Solve the cube colors before restoring the picture.');
  const replayAndEmit = move => {
    state.apply(move);
    emit(move);
  };
  for (const axis of orient.axes) replayAndEmit({ axis, layer: 0, endLayer: size - 1, turns: 1 });

  if (size % 2) {
    const mid = size >> 1;
    const twistAt = face => (turns.stickerAt(face, mid, mid) + turns.orientations[face]) % 4;
    const odd = [...notationFaces].map((_, face) => face).filter(face => twistAt(face) % 2);
    if (odd.length % 2) throw new Error('Picture fixed centers have invalid orientation parity.');
    const quarter = (negative, positive) => {
      const across = opposite(negative, positive);
      const positiveTemplateFace = across ? 0 : 5;
      const { faces } = rotations.find(({ faces }) =>
        faces[3] === negative && faces[positiveTemplateFace] === positive);
      const word = across ? "B2 D' B2 D2 L2 U' L2" : "B' R' D R";
      for (const move of repeatOnFaces(word, across ? 3 : 7, faces, size)) replayAndEmit(move);
    };
    for (let i = 0; i < odd.length; i += 2) {
      const a = odd[i], b = odd[i + 1];
      if (twistAt(a) === 1 || twistAt(b) === 3) quarter(a, b);
      else quarter(b, a);
    }
    for (let face = 0; face < 6; face++) {
      if (twistAt(face) === 0) continue;
      const { faces } = rotations.find(({ faces }) => faces[0] === face);
      for (const move of repeatOnFaces(halfTwist, 5, faces, size)) replayAndEmit(move);
      if (twistAt(face) !== 0) throw new Error('Picture fixed center could not be oriented.');
    }
  }

  // The rest of the tiles have their orientation fixed by their position.
  // Emit verified three-cycles without replaying each on the planner state.
  solveBlindCentersInPlace(faces, ({ moves }) => {
    for (const move of moves) emit(move);
  }, (face, row, col, slots, layers) => {
    const homeFace = faces.stickerAt(face, row, col);
    const homeRow = rows.stickerAt(face, row, col) + ((rowHigh?.stickerAt(face, row, col) ?? 0) << 8);
    const homeColumn = columns.stickerAt(face, row, col) + ((columnHigh?.stickerAt(face, row, col) ?? 0) << 8);
    return slots.findIndex(([f, r, c]) => f === homeFace && layers[r] === homeRow && layers[c] === homeColumn);
  });
}
