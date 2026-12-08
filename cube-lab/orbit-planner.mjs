import { Cube, parseMoves, solvedColors } from './cube.mjs?v=18';
import { solveBlind } from './blind-solver.mjs?v=26';
import { solvePocketCube } from './pocket-cube.mjs';
import { solveBlindWingsInPlace, wingShotTemplate } from './edge-solver.mjs?v=turbo-1';
import { orientWhitePlanningCube, solveBlindCentersInPlace } from './solver.mjs?v=turbo-1';

function cornersAndMiddle(cube) {
  const last = cube.size - 1, odd = last % 2 === 0;
  const layers = odd ? [0, last / 2, last] : [0, last];
  const virtual = new Cube(layers.length, solvedColors.map((_, face) =>
    Uint8Array.from(layers.flatMap(row => layers.map(col => cube.stickerAt(face, row, col))))));
  let moves, goal = solvedColors;
  if (odd) {
    moves = [...orientWhitePlanningCube(virtual), ...solveBlind(virtual)];
  } else {
    moves = parseMoves(solvePocketCube(virtual).join(' '), 2);
    for (const move of moves) virtual.apply(move);
    goal = solvedColors.map((_, face) => virtual.stickerAt(face, 0, 0));
  }
  return {
    goal,
    moves: moves.map(({ axis, layer, endLayer = layer, turns }) => ({
      axis, layer: layers[layer], endLayer: layers[endLayer], turns,
    })),
  };
}

function addressMap(layers, moves) {
  const side = layers.length, area = side * side;
  // Every relevant layer is present in this small model, with reflections
  // preserved. Its stickers are IDs, so the result is a backward lookup.
  const labeled = new Cube(side, solvedColors.map((_, face) =>
    Uint8Array.from({ length: area }, (_, i) => face * area + i)));
  for (const { axis, layer, endLayer = layer, turns } of moves) {
    const first = layers.findIndex(value => value >= layer && value <= endLayer);
    if (first === -1) continue;
    let final = first;
    while (final + 1 < side && layers[final + 1] <= endLayer) final++;
    labeled.apply({ axis, layer: first, endLayer: final, turns });
  }
  return (face, row, col) => {
    const id = labeled.stickerAt(face, row, col);
    return [Math.floor(id / area), Math.floor(id % area / side), id % side];
  };
}

export function planByOrbit(cube, emit, shot, progress = () => {}, wingShot) {
  const last = cube.size - 1, middle = last / 2;
  const { moves, goal } = cornersAndMiddle(cube);
  for (const move of moves) emit(move);
  const parity = new Uint8Array(cube.size);
  const wingLayers = Number.isInteger(middle) ? [0, 1, middle, last - 1, last] : [0, 1, last - 1, last];
  const wingMap = addressMap(wingLayers, moves);
  const wingAddresses = solvedColors.map((_, face) =>
    wingLayers.map((_, row) => wingLayers.map((_, col) => wingMap(face, row, col))));
  progress('orbit-wings', null);
  const wings = [];
  solveBlindWingsInPlace(cube, ({ moves }) => {
    for (const move of moves) emit(move);
  }, {
    goal, parity, wingShot: wingShot ? (depth, a, b) => wings.push([depth, a, b]) : undefined,
    snapshot(depth) {
      const far = last - depth;
      const layers = Number.isInteger(middle) ? [0, depth, middle, far, last] : [0, depth, far, last];
      const slot = coordinate => coordinate === far ? layers.length - 2 : coordinate === last ? layers.length - 1 : coordinate === 0 ? 0 : 1;
      return {
        stickerAt(face, row, col) {
          const [f, r, c] = wingAddresses[face][slot(row)][slot(col)];
          return cube.stickerAt(f, layers[r], layers[c]);
        },
      };
    },
  });
  if (wings.length) {
    progress('orbit-wing-cycles', null);
    for (const [depth, a, b] of wings) {
      const { moves: template, addresses } = wingShotTemplate(a, b);
      wingShot(4, depth, 0, a, b, template, addresses);
    }
  }
  // Each wing correction is a single slice and each wing 3-cycle preserves
  // centers. A center orbit intersects at most two of the parity slices.
  const centerMaps = [];
  progress('orbit-centers', 0);
  solveBlindCentersInPlace(cube, undefined, undefined, {
    goal, shot,
    addresses(id, row, col, layers, slots) {
      const other = Math.min(col, last - col);
      const rowParity = parity[row];
      const colParity = other !== row && other !== middle ? parity[other] : 0;
      const key = id * 4 + rowParity + 2 * colParity;
      if (!centerMaps[key]) {
        const opener = moves.slice();
        if (rowParity) opener.push(...parseMoves(`${row}m`, cube.size));
        if (colParity) opener.push(...parseMoves(`${other}m`, cube.size));
        const back = addressMap(layers, opener);
        centerMaps[key] = slots.map(([face, r, c]) => back(face, r, c));
      }
      return centerMaps[key];
    },
    progress: fraction => progress('orbit-centers', fraction),
  });
}
