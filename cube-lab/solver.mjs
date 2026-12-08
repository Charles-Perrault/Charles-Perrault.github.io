import { centerOrbitLayers } from './orbit-turns.mjs';
import { Cube, solvedColors } from './cube.mjs?v=14';
import { findShortCenterPlan } from './near-centers.mjs?v=14';
import { greedyWhiteMoves } from './greedy-white.mjs?v=11';
import { maxPackedSize, PackedTurns } from './packed-turns.mjs';

const U = 0,
  D = 3,
  F = 2,
  WHITE = 0,
  YELLOW = 3,
  GREEN = 2;
// Signed face normals and local row/column directions in U R F D L B order.
const normal = [
  [1, 1],
  [0, 1],
  [2, 1],
  [1, -1],
  [0, -1],
  [2, -1],
];
const rowAxis = [
  [2, 1],
  [1, -1],
  [1, -1],
  [2, -1],
  [1, -1],
  [1, -1],
];
const colAxis = [
  [0, 1],
  [2, -1],
  [0, 1],
  [0, 1],
  [2, 1],
  [0, -1],
];

const inverse = ({ turns, ...move }) => ({ ...move, turns: turns === 2 ? 2 : -turns });
const inner = (axis, layer, turns) => ({ axis, layer, turns });
const undo = (moves) => [...moves].reverse().map(inverse);
const key = (point) => point.join(',');
const endOf = (move) => move.endLayer ?? move.layer;
const sameSlices = (a, b) => a.axis === b.axis && a.layer === b.layer && endOf(a) === endOf(b);

function appendTurn(list, move) {
  const previous = list.at(-1);
  if (!previous || !sameSlices(previous, move)) {
    list.push(move);
    return;
  }
  const turns = (previous.turns + move.turns + 4) % 4;
  if (turns === 0) list.pop();
  else list[list.length - 1] = { ...move, turns: turns === 3 ? -1 : turns };
}

function rotate(point, axis, turns, last) {
  const result = [...point];
  const a = (axis + 1) % 3,
    b = (axis + 2) % 3;
  result[a] = turns === 2 ? last - point[a] : turns === 1 ? last - point[b] : point[b];
  result[b] = turns === 2 ? last - point[b] : turns === 1 ? point[a] : last - point[a];
  return result;
}

function pointAt(face, row, col, last) {
  const point = [];
  for (const [[axis, sign], value] of [
    [normal[face], last],
    [rowAxis[face], row],
    [colAxis[face], col],
  ]) {
    point[axis] = sign > 0 ? value : last - value;
  }
  return point;
}

function faceAt(point, last) {
  return normal.findIndex(([axis, sign]) => point[axis] === (sign > 0 ? last : 0));
}

function stickerAddress(point, last) {
  const face = faceAt(point, last);
  const [r, rs] = rowAxis[face],
    [c, cs] = colAxis[face];
  return [face, rs > 0 ? point[r] : last - point[r], cs > 0 ? point[c] : last - point[c]];
}

function colorAt(cube, point) {
  return cube.stickerAt(...stickerAddress(point, cube.size - 1));
}

function faceMove(face, turns, last) {
  const [axis, sign] = normal[face];
  return inner(axis, sign > 0 ? last : 0, turns === 2 ? 2 : -sign * turns);
}

function orbit(point, last) {
  const points = [point];
  const seen = new Set([key(point)]);
  for (const current of points) {
    for (let axis = 0; axis < 3; axis++) {
      const next = rotate(current, axis, 1, last);
      const id = key(next);
      if (!seen.has(id)) {
        seen.add(id);
        points.push(next);
      }
    }
  }
  return points;
}

function orientCenters(cube, emit) {
  const last = cube.size - 1,
    mid = Math.floor(last / 2);
  const fixed = normal.map((_, face) => pointAt(face, mid, mid, last));
  const scores = fixed.map((point, face) => {
    const colors = new Uint32Array(6);
    if (cube.size % 2) colors[colorAt(cube, point)]++;
    else
      for (let row = 1; row < last; row++) {
        for (let col = 1; col < last; col++) colors[cube.stickerAt(face, row, col)]++;
      }
    return colors;
  });
  const queue = [{ points: fixed, moves: [] }];
  const seen = new Set();
  let best;
  for (const state of queue) {
    const id = state.points.map(key).join('/');
    if (seen.has(id)) continue;
    seen.add(id);
    const white = scores[state.points.findIndex((point) => faceAt(point, last) === D)][WHITE];
    const green = scores[state.points.findIndex((point) => faceAt(point, last) === F)][GREEN];
    if (!best || white > best.white || (white === best.white && green > best.green)) {
      best = { white, green, moves: state.moves };
    }
    for (let axis = 0; axis < 3; axis++) {
      for (const turns of [-1, 1, 2]) {
        queue.push({
          points: state.points.map((point) => rotate(point, axis, turns, last)),
          moves: [...state.moves, { axis, layer: 0, endLayer: last, turns }],
        });
      }
    }
  }
  emit(best.moves);
}

function colorAfterFaceSetup(cube, point, setup) {
  return colorAt(cube, setup ? rotate(point, setup.axis, inverse(setup).turns, cube.size - 1) : point);
}

function bestBar(cube, col, color) {
  const last = cube.size - 1;
  let best;
  for (const turns of [-1, 1, 2]) {
    const donor = faceAt(rotate(pointAt(F, 1, col, last), 1, inverse({ turns }).turns, last), last);
    for (const setup of [null, ...[-1, 1, 2].map((turn) => faceMove(donor, turn, last))]) {
      let start = 1,
        gain = 0;
      for (let row = 1; row <= last; row++) {
        const sendsWhite =
          row < last &&
          row !== last / 2 &&
          colorAfterFaceSetup(
            cube,
            rotate(pointAt(F, row, col, last), 1, inverse({ turns }).turns, last),
            setup,
          ) === color;
        if (sendsWhite) {
          gain += Number(cube.stickerAt(F, row, col) !== color);
          continue;
        }
        const cost = setup ? 2 : 1;
        if (gain > 0 && (!best || gain * best.cost > best.gain * cost)) {
          const shift = { axis: 1, layer: last - row + 1, endLayer: last - start, turns };
          best = { moves: setup ? [setup, shift] : [shift], gain, cost };
        }
        start = row + 1;
        gain = 0;
      }
    }
  }
  return best;
}

function upperBar(cube, col) {
  const last = cube.size - 1;
  let best;
  for (const turns of [-1, 1, 2]) {
    const setup = faceMove(U, turns, last);
    let gain = 0,
      losesWhite = false;
    for (let row = 1; row < last; row++) {
      const previous = cube.stickerAt(F, row, col) === WHITE;
      const onUpper = rotate(pointAt(F, row, col, last), 0, -1, last);
      const source = rotate(onUpper, setup.axis, inverse(setup).turns, last);
      // The staging slice has temporarily removed this column from U.
      const incoming =
        source[0] === col
          ? colorAt(cube, rotate(source, 0, 1, last)) === WHITE
          : colorAt(cube, source) === WHITE;
      if (previous && !incoming) losesWhite = true;
      if (!previous && incoming) gain++;
    }
    if (!losesWhite && gain > (best?.gain ?? 0)) {
      best = { gain, cost: 3, moves: [inner(0, col, -1), setup, inner(0, col, 1)] };
    }
  }
  return best;
}

function stageBar(cube, col, color) {
  const staged = [];
  while (true) {
    let next = bestBar(cube, col, color);
    const upper = color === WHITE ? upperBar(cube, col) : null;
    if (upper && (!next || upper.gain * next.cost > next.gain * upper.cost)) next = upper;
    if (!next) return staged;
    for (const move of next.moves) cube.apply(move);
    staged.push(...next.moves);
  }
}

function tryBar(cube, col, emit) {
  const last = cube.size - 1;
  if (col === last / 2) return;
  const staged = stageBar(cube, col, WHITE);
  let gainsWhite = false,
    losesWhite = false;
  for (let row = 1; row < last; row++) {
    const down = cube.stickerAt(D, row, col) === WHITE;
    const front = cube.stickerAt(F, row, col) === WHITE;
    if (!down && front) gainsWhite = true;
    if (down && !front) losesWhite = true;
  }
  if (gainsWhite && !losesWhite) {
    emit(staged, true);
    emit([inner(0, col, 1)]);
  } else {
    for (const move of undo(staged)) cube.apply(move);
  }
}

function commutator(a, setup, b) {
  const conjugated = [setup, b, inverse(setup)];
  return [a, ...conjugated, inverse(a), ...undo(conjugated)];
}

function finishWhiteInOneTurn(cube, emit) {
  const last = cube.size - 1;
  let candidateCol;
  let candidateDepth;
  for (let row = 1; row < last; row++) {
    for (let col = 1; col < last; col++) {
      if (cube.stickerAt(D, row, col) === WHITE) continue;
      const depth = last - row;
      if (candidateCol === undefined) {
        candidateCol = col;
        candidateDepth = depth;
      } else {
        if (candidateCol !== col) candidateCol = -1;
        if (candidateDepth !== depth) candidateDepth = -1;
        if (candidateCol < 0 && candidateDepth < 0) return false;
      }
    }
  }
  if (candidateCol === undefined) return true;
  for (const axis of [0, 2]) {
    const layer = axis === 0 ? candidateCol : candidateDepth;
    if (layer < 0) continue;
    for (const turns of [-1, 1, 2]) {
      let allWhite = true;
      for (let index = 1; index < last; index++) {
        const target = axis === 0 ? pointAt(D, index, layer, last) : pointAt(D, last - layer, index, last);
        if (colorAt(cube, rotate(target, axis, inverse({ turns }).turns, last)) !== WHITE) {
          allWhite = false;
          break;
        }
      }
      if (allWhite) {
        emit([inner(axis, layer, turns)]);
        return true;
      }
    }
  }
  return false;
}

function scanWhiteStrip(cube, axis, layer, donorAxis, turns, alignment, choose) {
  const last = cube.size - 1;
  const parallel = donorAxis === axis;
  const reverseTurn = turns === 2 ? 2 : -turns;
  const align = alignment ? [alignment] : [];
  let lineGain = 0;
  let losesWhite = false;
  let gain = 0,
    start = 0,
    end = 0;
  for (let i = 1; i <= last; i++) {
    const point = axis === 0 ? [layer, 0, i] : [i, 0, layer];
    const incoming =
      i < last && colorAfterFaceSetup(cube, rotate(point, donorAxis, reverseTurn, last), alignment) === WHITE;
    const already = i < last && colorAt(cube, point) === WHITE;
    if (already && !incoming) losesWhite = true;
    if (incoming && !already) lineGain++;
    if (incoming && !(layer === last / 2 && i === last / 2)) {
      if (!already) {
        if (!gain) start = i;
        end = i;
        gain++;
      }
    } else {
      if (gain >= 2 && turns !== 2) {
        const strip = { axis: 2 - axis, layer: start, endLayer: end, turns: parallel ? 1 : turns };
        const line = inner(axis, layer, parallel ? turns : 1);
        const first = parallel ? line : strip;
        const second = parallel ? strip : line;
        choose(gain, [...align, first, second, inverse(first), inverse(second)], axis, layer, start, end);
      }
      gain = 0;
    }
  }
  if (parallel && layer !== last / 2 && !losesWhite) {
    choose(lineGain, [...align, inner(axis, layer, turns)], axis, layer, 1, last - 1);
  }
}

export function repairWhiteStrips(cube, emit, passLimit = cube.size - 2) {
  const last = cube.size - 1;
  const width = last - 1;
  const missingOnAxis = [new Uint32Array(cube.size), new Uint32Array(cube.size)];
  let missing = 0;
  for (let row = 1; row < last; row++) {
    for (let col = 1; col < last; col++) {
      if (cube.stickerAt(D, row, col) === WHITE) continue;
      missingOnAxis[0][col]++;
      missingOnAxis[1][last - row]++;
      missing++;
    }
  }
  if (missing > (width * width) / 4) return false;
  const mid = last / 2;
  let setup;
  let transfers = [];
  const flushTransfers = () => {
    if (!setup) return;
    emit([setup, ...transfers, inverse(setup), ...undo(transfers)], true);
    setup = undefined;
    transfers = [];
  };
  // Prefer whole lines on a lightly scrambled cube, then transfer matching portions.
  for (let pass = 0; missing && pass < passLimit; pass++) {
    let best;
    const choose = (gain, moves, axis, layer, start, end) => {
      const minimumGain = pass === 0 ? Math.max(4, Math.ceil(missingOnAxis[axis / 2][layer] * 0.75)) : 1;
      if (gain >= minimumGain && (!best || gain * best.moves.length > best.gain * moves.length)) {
        best = { gain, moves, axis, layer, start, end };
      }
    };
    for (const axis of [0, 2]) {
      for (let layer = 1; layer < last; layer++) {
        if (!missingOnAxis[axis / 2][layer]) continue;
        for (const donorAxis of [axis, 2 - axis]) {
          const parallel = donorAxis === axis;
          for (const turns of parallel ? [-1, 1, 2] : [-1, 1]) {
            const reverseTurn = turns === 2 ? 2 : -turns;
            const sample = axis === 0 ? [layer, 0, 1] : [1, 0, layer];
            const donorFace = faceAt(rotate(sample, donorAxis, reverseTurn, last), last);
            for (const rotation of [0, -1, 1, 2]) {
              const alignment = rotation ? faceMove(donorFace, rotation, last) : null;
              scanWhiteStrip(cube, axis, layer, donorAxis, turns, alignment, choose);
            }
          }
        }
      }
    }
    if (!best) break;
    const { axis, layer, start, end, moves } = best;
    const previous = [];
    for (let i = start; i <= end; i++) {
      previous.push(cube.stickerAt(D, axis === 0 ? last - i : last - layer, axis === 0 ? layer : i));
    }
    for (const move of moves) cube.apply(move);
    if (moves.length === 4) {
      const [first, across] = moves;
      if (
        setup &&
        (!sameSlices(setup, first) ||
          setup.turns !== first.turns ||
          transfers.some((transfer) => across.layer <= endOf(transfer) && transfer.layer <= endOf(across)))
      )
        flushTransfers();
      // A transfer in a disjoint perpendicular slab commutes with the other
      // strip cycles, so they can share the same setup and restore turns.
      setup = first;
      transfers.push(across);
    } else {
      flushTransfers();
      emit(moves, true);
    }
    for (let i = start; i <= end; i++) {
      const col = axis === 0 ? layer : i;
      const depth = axis === 0 ? i : layer;
      const change =
        Number(previous[i - start] === WHITE) - Number(cube.stickerAt(D, last - depth, col) === WHITE);
      missingOnAxis[0][col] += change;
      missingOnAxis[1][depth] += change;
      missing += change;
    }
  }
  flushTransfers();
  return missing === 0;
}

function* rectangleTargets(layouts, last) {
  for (const [width, height] of layouts) {
    for (let x = 1; x + width <= last; x += width) {
      for (let z = 1; z + height <= last; z += height) yield [x, z, width, height];
    }
  }
}

function whiteRectangles(cube, emit, report, candidates) {
  const last = cube.size - 1;
  const whites = new Uint32Array(cube.size);
  for (let col = 1; col < last; col++) {
    for (let row = 1; row < last; row++) whites[col] += Number(cube.stickerAt(D, row, col) === WHITE);
  }
  const alignDonor = whites.reduce((sum, count) => sum + count, 0) >= (last - 1) ** 2 * 0.75;
  const sizes = [];
  for (let span = 2; span * 2 <= last - 1; span *= 2) sizes.unshift(span);
  const layouts = sizes.flatMap((span) => [
    [span * 2, span],
    [span, span * 2],
    [span, span],
  ]);
  const area = candidates ? candidates.reduce((sum, [, , width, height]) => sum + width * height, 0) : layouts.reduce(
    (sum, [width, height]) =>
      sum + Math.floor((last - 1) / width) * Math.floor((last - 1) / height) * width * height,
    0,
  );
  let checked = 0;
  // Widths are powers of two. Refine the search down to 2 × 2 blocks.
  for (const [a, b, width, height] of candidates ?? rectangleTargets(layouts, last)) {
    const direct = directRectangle(cube, whites, a, width, b, height, alignDonor);
    const disjoint = a >= b + height || b >= a + width;
    const setup = disjoint ? bestRectangle(cube, whites, a, width, b, height) : null;
    const choice =
      direct && (!setup || direct.gain * setup.moves.length >= setup.gain * direct.moves.length)
        ? direct
        : setup;
    if (choice) {
      emit(choice.moves);
      for (const [col, delta] of choice.changes) whites[col] += delta;
    }
    checked += width * height;
    report(checked / area);
  }
}

function directRectangle(cube, whites, x, width, z, height, alignDonor = false) {
  const last = cube.size - 1;
  const mid = last / 2;
  if (cube.size % 2 && x <= mid && mid < x + width && z <= mid && mid < z + height) return null;
  let best;
  // Perpendicular inner slabs meet on D and U. Their four-turn commutator cycles
  // the D rectangle with one region on each of two side faces.
  for (const [axis, start, end] of [
    [0, x, x + width - 1],
    [2, z, z + height - 1],
  ]) {
    for (const turns of [-1, 1]) {
      const donorFace = faceAt(rotate([x, 0, z], axis, -turns, last), last);
      const rotations = alignDonor ? [0, -1, 1, 2] : [0];
      for (const rotation of rotations) {
        const alignment = rotation ? faceMove(donorFace, rotation, last) : null;
        const changes = new Map();
        let gain = 0,
          incoming = 0,
          losesCompleted = false;
        for (let col = x; col < x + width && !losesCompleted; col++) {
          for (let depth = z; depth < z + height; depth++) {
            const source = rotate([col, 0, depth], axis, -turns, last);
            const from = Number(colorAfterFaceSetup(cube, source, alignment) === WHITE);
            const to = Number(cube.stickerAt(D, last - depth, col) === WHITE);
            if (whites?.[col] === last - 1 && from < to) {
              losesCompleted = true;
              break;
            }
            incoming += from;
            gain += from - to;
            changes.set(col, (changes.get(col) ?? 0) + from - to);
          }
        }
        const cost = alignment ? 5 : 4;
        const minimumGain = whites ? Math.ceil(cost / 2) : 1;
        if (
          losesCompleted ||
          incoming * 2 <= width * height ||
          gain < minimumGain ||
          (best &&
            (whites
              ? gain * best.moves.length <= best.gain * cost
              : gain < best.gain || (gain === best.gain && cost >= best.moves.length)))
        )
          continue;
        const donor = { axis, layer: start, endLayer: end, turns };
        const across =
          axis === 0
            ? { axis: 2, layer: z, endLayer: z + height - 1, turns: 1 }
            : { axis: 0, layer: x, endLayer: x + width - 1, turns: 1 };
        const moves = [donor, across, inverse(donor), inverse(across)];
        if (alignment) moves.unshift(alignment);
        best = { gain, changes, moves };
      }
    }
  }
  return best;
}

function bestRectangle(cube, whites, a, width, b, height) {
  const last = cube.size - 1;
  let best;
  for (let face = 0; face < 6; face++) {
    const faceAxis = normal[face][0];
    for (const axis of [0, 1, 2]) {
      if (axis === faceAxis) continue;
      // With a horizontal slice, only the setup face can be D.
      if (axis === 1 && face !== D) continue;
      const across = 3 - axis - faceAxis;
      for (const sign of [-1, 1]) {
        const setup = faceMove(face, sign, last);
        const origin = pointAt(face, 1, 1, last);
        origin[axis] = a;
        origin[across] = 0;
        const mirrored = rotate(origin, setup.axis, setup.turns, last)[axis] === last;
        origin[across] = mirrored ? last - b : b;
        for (const aTurn of [-1, 1]) {
          for (const bTurn of [-1, 1]) {
            const cycle = (point) => [
              point,
              rotate(rotate(point, setup.axis, setup.turns, last), axis, -bTurn, last),
              rotate(point, axis, -aTurn, last),
            ];
            const destinations = cycle(origin).map((point) => faceAt(point, last));
            const target = destinations.indexOf(D);
            if (target < 0 || destinations.lastIndexOf(D) !== target) continue;
            for (const direction of [1, -1]) {
              const donor = (target - direction + 3) % 3;
              const changes = new Map();
              let gain = 0,
                incoming = 0,
                losesCompleted = false;
              const point = [...origin];
              for (let x = 0; x < width && !losesCompleted; x++) {
                point[axis] = a + x;
                for (let y = 0; y < height; y++) {
                  point[across] = origin[across] + (mirrored ? -y : y);
                  const positions = cycle(point);
                  const from = Number(colorAt(cube, positions[donor]) === WHITE);
                  const to = Number(colorAt(cube, positions[target]) === WHITE);
                  const col = positions[target][0];
                  if (whites[col] === last - 1 && from < to) {
                    losesCompleted = true;
                    break;
                  }
                  incoming += from;
                  gain += from - to;
                  changes.set(col, (changes.get(col) ?? 0) + from - to);
                }
              }
              if (losesCompleted || incoming * 2 <= width * height || gain < 4 || gain <= (best?.gain ?? 0))
                continue;
              const moves = commutator({ axis, layer: a, endLayer: a + width - 1, turns: aTurn }, setup, {
                axis,
                layer: b,
                endLayer: b + height - 1,
                turns: bTurn,
              });
              best = { gain, changes, moves: direction === 1 ? moves : undo(moves) };
            }
          }
        }
      }
    }
  }
  return best;
}

function incomingCycles(target, last, protectedFaces) {
  const incoming = new Map();
  const targetId = key(target);
  const connect = (from, to, moves, cycle) => {
    const id = key(to);
    if (!incoming.has(id)) incoming.set(id, []);
    incoming.get(id).push({ from, moves, cycle });
  };

  for (const intersection of orbit(target, last)) {
    const face = faceAt(intersection, last);
    for (let axis = 0; axis < 3; axis++) {
      if (axis === normal[face][0]) continue;
      const layer = intersection[axis];
      for (const setupTurn of [-1, 1]) {
        const setup = faceMove(face, setupTurn, last);
        const aligned = rotate(intersection, setup.axis, setup.turns, last);
        const otherLayer = aligned[axis];
        if (otherLayer === layer) continue;
        for (const aTurn of [-1, 1]) {
          for (const bTurn of [-1, 1]) {
            const a = inner(axis, layer, aTurn);
            const b = inner(axis, otherLayer, bTurn);
            const aSource = rotate(intersection, axis, -aTurn, last);
            const bSource = rotate(aligned, axis, -bTurn, last);
            const cycle = [intersection, bSource, aSource];
            if (cycle.some((p) => protectedFaces.includes(faceAt(p, last)) && key(p) !== targetId)) continue;
            // Parallel inner slices meet once after conjugating one by the face turn.
            const moves = commutator(a, setup, b);
            const reversed = undo(moves);
            const reverseCycle = [...cycle].reverse();
            for (let i = 0; i < 3; i++) {
              const from = cycle[i],
                to = cycle[(i + 1) % 3];
              connect(from, to, moves, cycle);
              connect(to, from, reversed, reverseCycle);
            }
          }
        }
      }
    }
  }
  return incoming;
}

function insertionPaths(target, last, protectedFaces, alignDonors) {
  const incoming = incomingCycles(target, last, protectedFaces);
  const queue = [{ point: target, steps: [] }];
  const seen = new Set([key(target)]);
  for (const { point, steps } of queue) {
    const edges = [...(incoming.get(key(point)) ?? [])];
    const face = faceAt(point, last);
    if (alignDonors && !protectedFaces.includes(face)) {
      for (const turns of [-1, 1, 2]) {
        const move = faceMove(face, turns, last);
        edges.push({ from: rotate(point, move.axis, -move.turns, last), moves: [move] });
      }
    }
    for (const edge of edges) {
      const id = key(edge.from);
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push({ point: edge.from, steps: [edge, ...steps] });
    }
  }
  return queue;
}

// Same protected-orbit graph as the default BFS, but a donor alignment
// costs one real turn and a three-cycle costs eight. Stable tie ordering
// makes the shortest nominal layer-turn path deterministic.
function weightedInsertionPaths(target, last, protectedFaces, alignDonors) {
  const incoming=incomingCycles(target,last,protectedFaces);
  const queue=[{point:target,steps:[],cost:0,age:0}], result=[];
  const best=new Map([[key(target),queue[0]]]);
  let age=1;
  while(queue.length){
    queue.sort((a,b)=>b.cost-a.cost||b.age-a.age);
    const current=queue.pop(),{point,steps,cost}=current;
    if(best.get(key(point))!==current)continue;
    result.push(current);
    const edges=[...(incoming.get(key(point))??[])],face=faceAt(point,last);
    if(alignDonors&&!protectedFaces.includes(face)){
      for(const turns of [-1,1,2]){
        const move=faceMove(face,turns,last);
        edges.push({from:rotate(point,move.axis,-move.turns,last),moves:[move]});
      }
    }
    for(const edge of edges){
      const id=key(edge.from);
      const weight=edge.moves.reduce((sum,m)=>sum+1+(m.endLayer??m.layer)-m.layer,0);
      if((best.get(id)?.cost??Infinity)<=cost+weight)continue;
      const next={point:edge.from,steps:[edge,...steps],cost:cost+weight,age:age++};
      best.set(id,next);queue.push(next);
    }
  }
  return result;
}

function blindCenterSetups(point, last) {
  const points = orbit(point, last), ids = new Map(points.map((p, id) => [key(p), id]));
  const seed = [...incomingCycles(point, last, []).values()][0]?.[0];
  if (!seed) throw new Error('Could not find a numbered center insertion.');
  const generators = [];
  for (let axis = 0; axis < 3; axis++) for (let layer = 0; layer <= last; layer++) {
    for (const turns of [1, -1]) generators.push(inner(axis, layer, turns));
  }
  const maps = generators.map(move => points.map(p => p[move.axis] === move.layer ?
    ids.get(key(rotate(p, move.axis, move.turns, last))) : ids.get(key(p))));
  const start = seed.cycle.map(p => ids.get(key(p)));
  const paths = new Map([[start.join(), null]]), queue = [start];
  for (const triple of queue) for (const [id, map] of maps.entries()) {
    const next = triple.map(slot => map[slot]), nextKey = next.join();
    if (paths.has(nextKey)) continue;
    paths.set(nextKey, { from: triple.join(), move: generators[id] });
    queue.push(next);
  }
  const verified = [];
  const side = last + 1;
  const labels = Array.from({ length: 6 }, (_, face) =>
    Uint8Array.from({ length: side ** 2 }, (_, at) => face * side ** 2 + at));
  return (a, b, c) => {
    const id = (a * 24 + b) * 24 + c;
    if (verified[id]) return verified[id];
    const target = [a, b, c].join();
    if (!paths.has(target)) throw new Error('Could not align the numbered center targets.');
    const setup = [];
    for (let step = paths.get(target); step; step = paths.get(step.from)) setup.push(step.move);
    setup.reverse();
    const moves = [...undo(setup), ...seed.moves, ...setup];
    const replay = new Cube(side, labels.map(face => face.slice()));
    const expected = replay.clone();
    expected.cycleCenterStickers([a, b, c].map(id => stickerAddress(points[id], last)));
    for (const move of moves) replay.apply(move);
    for (let face = 0; face < 6; face++) for (let row = 0; row < side; row++) for (let col = 0; col < side; col++) {
      if (replay.stickerAt(face, row, col) !== expected.stickerAt(face, row, col)) {
        throw new Error('Numbered center template moved stickers outside its three targets.');
      }
    }
    verified[id] = moves;
    return moves;
  };
}

export function solveBlindCentersInPlace(cube, onStage = () => {}, exactCenterAt, orbitPlan) {
  const { size } = cube, last = size - 1;
  const tables = [], colors = new Uint8Array(24), labels = new Int8Array(24);
  const available = new Uint32Array(6), usedColors = new Int8Array(6);
  const orbitLayers = [[0, 0, 0, 0], [0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]];
  const middle = last / 2;
  const goal = orbitPlan?.goal ?? solvedColors;
  if (!exactCenterAt && !orbitPlan && Number.isInteger(middle) &&
      solvedColors.some((color, face) => cube.stickerAt(face, middle, middle) !== color)) {
    throw new Error('A fixed center orbit has the wrong orientation.');
  }

  // The first of four U-face positions in row order identifies each orbit.
  for (let row = 1; row < middle; row++) {
    for (let col = row; col < last - row; col++) {
      const id = col === row ? 0 : col < middle ? 1 : col === middle ? 2 : 3;
      const layers = centerOrbitLayers(id, row, col, last, orbitLayers[id]);
      let table = tables[id];
      if (!table) {
        const canonical = [id === 0 ? 1 : id === 3 ? 3 : 2, layers.length - 1, 1];
        const points = orbit(canonical, layers.length - 1);
        const slots = points.map(point => stickerAddress(point, layers.length - 1));
        table = { canonical, slots, wanted: slots.map(([face]) => goal[face]) };
        tables[id] = table;
      }
      const { canonical, slots, wanted } = table;
      const length = slots.length;
      available.fill(0);
      const back = orbitPlan?.addresses(id, row, col, layers, slots) ?? slots;
      let mismatches = 0;
      let exactTargets = 0;
      for (let i = 0; i < length; i++) {
        const [face, r, c] = slots[i];
        if (exactCenterAt) {
          const target = exactCenterAt(face, layers[r], layers[c], slots, layers);
          if (target < 0 || target >= length || (exactTargets & (1 << target))) {
            throw new Error('Invalid picture tile in a center orbit.');
          }
          exactTargets |= 1 << target;
          labels[i] = target;
          if (target !== i) mismatches++;
          continue;
        }
        const [sourceFace, sourceRow, sourceCol] = back[i];
        const color = cube.stickerAt(sourceFace, layers[sourceRow], layers[sourceCol]);
        colors[i] = color;
        labels[i] = color === wanted[i] ? i : -1;
        if (labels[i] >= 0) continue;
        mismatches++;
        available[wanted[i]] |= 1 << i;
      }
      if (!mismatches) continue;
      // Keep home-colored centers in place where possible and assign the rest
      // to unique numbered slots. Same-color labels can absorb odd parity.
      if (!exactCenterAt) {
        for (let i = 0; i < length; i++) {
          if (labels[i] >= 0) continue;
          const color = colors[i];
          const target = available[color] & -available[color];
          if (!target) throw new Error('Invalid colors in a center orbit.');
          labels[i] = 31 - Math.clz32(target);
          available[color] ^= target;
        }
      }
      // Each length-k cycle contributes k - 1 transpositions.
      let visited = 0, odd = 0;
      for (let i = 0; i < length; i++) {
        if (visited & (1 << i)) continue;
        odd ^= 1;
        for (let at = i; !(visited & (1 << at)); at = labels[at]) {
          visited |= 1 << at;
          odd ^= 1;
        }
      }
      if (odd) {
        if (exactCenterAt) throw new Error('Picture center parity remains after the color solve.');
        usedColors.fill(-1);
        for (let i = 0; i < length; i++) {
          const color = colors[i], other = usedColors[color];
          if (other < 0) {
            usedColors[color] = i;
            continue;
          }
          const target = labels[other];
          labels[other] = labels[i];
          labels[i] = target;
          break;
        }
      }
      table.cycle ??= blindCenterSetups(canonical, layers.length - 1);
      const moves = orbitPlan ? null : [], memo = orbitPlan ? null : [];
      const number = i => {
        const [face, r, c] = slots[i];
        return 1 + (face * size + layers[r]) * size + layers[c];
      };
      let first = 1;
      while (first < length) {
        if (labels[first] === first) {
          first++;
          continue;
        }
        const a = labels[0] || first;
        let b = labels[a];
        if (b === 0) {
          b = first;
          while (b < length && (b === a || labels[b] === b)) b++;
          if (b === length) throw new Error('Could not close the numbered center cycle.');
        }
        const template = table.cycle(0, a, b);
        if (orbitPlan) orbitPlan.shot(id, row, col, a, b, template, slots);
        else {
          for (const { axis, layer, turns } of template) moves.push({ axis, layer: layers[layer], turns });
          if (!exactCenterAt) memo.push(number(a), number(b));
        }
        const target = labels[b];
        labels[b] = labels[a];
        labels[a] = labels[0];
        labels[0] = target;
        if (a < first) first = a;
        if (b < first) first = b;
      }
      if (orbitPlan) continue;
      // Each emitted word was verified as its exact three-cycle. The labels now
      // register the solved orbit, so write it once instead of updating each shot.
      if (!exactCenterAt) {
        for (let i = 0; i < length; i++) {
          if (colors[i] === wanted[i]) continue;
          const [face, r, c] = slots[i];
          cube.setSticker(face, layers[r], layers[c], wanted[i]);
        }
      }
      onStage({ name: `Centers · buffer ${number(0)}`, moves, memo });
    }
    orbitPlan?.progress(row / Math.floor(middle - 0.5));
  }
}

const insertionTemplates = new Map();

function fillSpot(cube, target, color, protectedFaces, emit, alignDonors, simulateCycles, weighted = false) {
  const last = cube.size - 1;
  // Center commutators depend only on coordinate equality and reflection.
  // Reuse the same insertion paths at every depth with the same geometry.
  const layers = [...new Set([0, last, ...target, ...target.map((value) => last - value)])].sort((a, b) => a - b);
  const canonical = target.map((value) => layers.indexOf(value));
  const id = (weighted ? 'weighted:' : '') + JSON.stringify([layers.length, canonical, protectedFaces, alignDonors]);
  let paths = insertionTemplates.get(id);
  if (!paths) {
    paths = (weighted ? weightedInsertionPaths : insertionPaths)(canonical, layers.length - 1, protectedFaces, alignDonors);
    insertionTemplates.set(id, paths);
  }
  const expand = (point) => point.map((value) => layers[value]);
  for (const { point, steps } of paths) {
    if (colorAt(cube, expand(point)) === color) {
      for (const { moves, cycle } of steps) {
        const applied = Boolean(simulateCycles && cycle);
        const addresses = applied ? cycle.map((p) => stickerAddress(expand(p), last)) : undefined;
        if (addresses) cube.cycleCenterStickers(addresses);
        emit(moves.map((move) => ({ ...move, layer: layers[move.layer] })), applied, addresses);
      }
      return;
    }
  }
  throw new Error('Could not place a compatible center.');
}

function whiteCenter(cube, emit, report, candidates) {
  orientCenters(cube, emit);
  const last = cube.size - 1;
  if (finishWhiteInOneTurn(cube, emit)) return;
  const short = findShortCenterPlan(cube, false);
  if (short) {
    emit(short.moves);
    if (short.complete || finishWhiteInOneTurn(cube, emit)) return;
  }
  if (repairWhiteStrips(cube, emit)) return;
  const rectangleShare = last >= 5 ? 0.35 : 0;
  whiteRectangles(cube, emit, (fraction) => report(fraction * rectangleShare), candidates);
  for (let col = 1; col < last; col++) {
    if (!columnSolved(cube, D, col, WHITE)) {
      tryBar(cube, col, emit);
      fillColumn(cube, D, col, WHITE, [D], emit);
    }
    report(rectangleShare + ((0.99 - rectangleShare) * col) / (last - 1));
  }
}

function sweepWhiteRuns(cube, emit, report, weighted = false) {
  const last = cube.size - 1;
  let totalGain = 0;
  for (const axis of [0, 2]) {
    const across = 2 - axis;
    const point = [0, 0, 0];
    for (let layer = 1; layer < last; layer++) {
      point[axis] = layer;
      for (const turns of [-1, 1]) {
        const donor = inner(axis, layer, turns);
        const ranges = [];
        let start = 0;
        let end = 0;
        let gain = 0;
        for (let index = 1; index <= last; index++) {
          point[across] = index;
          const fixed = layer === last / 2 && index === last / 2;
          const white = index < last && colorAt(cube, point) === WHITE;
          const incoming = index < last && !fixed && colorAt(cube, rotate(point, axis, -turns, last)) === WHITE;
          if (index === last || fixed || (weighted ? !incoming || white : white && !incoming)) {
            if (gain >= (weighted ? 1 : 2)) {
              ranges.push({ axis: across, layer: start, endLayer: end, turns: 1 });
              if (!weighted) totalGain += gain;
            }
            gain = 0;
          } else if (incoming && !white) {
            if (!gain) start = index;
            end = index;
            gain++;
          }
        }
        if (weighted) {
          const improved = ranges.reduce((sum, slice) => sum + slice.endLayer - slice.layer + 1, 0);
          if (improved >= 2) {
            emit([donor, ...ranges, inverse(donor), ...undo(ranges)]);
            totalGain += improved;
          }
        } else if (ranges.length) emit([donor, ...ranges, inverse(donor), ...undo(ranges)]);
      }
      report((axis / 2 + layer / (last - 1)) / 2);
    }
  }
  return totalGain;
}

function fastWhiteCenter(cube, emit, report, weighted = false) {
  orientCenters(cube, emit);
  if (finishWhiteInOneTurn(cube, emit)) return;
  const short = findShortCenterPlan(cube, false);
  if (short) {
    emit(short.moves);
    if (short.complete || finishWhiteInOneTurn(cube, emit)) return;
  }
  if (repairWhiteStrips(cube, emit, 2)) return;
  for (const move of greedyWhiteMoves(cube, { keepFixedCenters: true })) emit([move]);
  if (cube.hasSolvedCenters([D])) return;
  const firstSweepGain = sweepWhiteRuns(cube, emit, (fraction) => report(fraction * 0.1), weighted);
  if (firstSweepGain >= (cube.size - 2) ** 2 / 160) {
    sweepWhiteRuns(cube, emit, (fraction) => report(0.1 + fraction * 0.1), weighted);
  }
  const last = cube.size - 1;
  for (let col = 1; col < last; col++) {
    fillColumn(cube, D, col, WHITE, [D], emit, true, true, weighted);
    report(0.2 + (0.79 * col) / (last - 1));
  }
}

function centerRunRecipes(face, axis, protectedFaces, last) {
  const recipes = [];
  for (const sign of [-1, 1]) {
    const setup = faceMove(face, sign, last);
    for (const aTurn of [-1, 1]) {
      for (const bTurn of [-1, 1]) {
        const positions = (point) => [
          point,
          rotate(rotate(point, setup.axis, setup.turns, last), axis, -bTurn, last),
          rotate(point, axis, -aTurn, last),
        ];
        const [, first, second] = positions(pointAt(face, 1, 1, last));
        if ([first, second].some((point) => protectedFaces.includes(faceAt(point, last)))) continue;
        for (const donor of [1, 2]) {
          recipes.push({ setup, aTurn, bTurn, donor, positions });
        }
      }
    }
  }
  return recipes;
}

function sweepCenterRuns(cube, face, protectedFaces, emit, weighted = false) {
  const last = cube.size - 1;
  if (last < 3) return 0;
  const color = solvedColors[face];
  const faceAxis = normal[face][0];
  let totalGain = 0;
  for (const axis of [rowAxis[face][0], colAxis[face][0]]) {
    const across = 3 - axis - faceAxis;
    const recipes = centerRunRecipes(face, axis, protectedFaces, last);
    if (!recipes.length) continue;
    const point = pointAt(face, 1, 1, last);
    for (let layer = 1; layer < last; layer++) {
      point[axis] = layer;
      let best;
      for (const recipe of recipes) {
        const { setup, donor, positions } = recipe;
        point[across] = 0;
        const mirrored = rotate(point, setup.axis, setup.turns, last)[axis] === last;
        point[across] = 1;
        const [targetFace, row, col] = stickerAddress(point, last);
        const [sourceFace, sourceRow, sourceCol] = stickerAddress(positions(point)[donor], last);
        point[across] = 2;
        const [, nextRow, nextCol] = stickerAddress(point, last);
        const [, donorRow, donorCol] = stickerAddress(positions(point)[donor], last);
        const rowStep = nextRow - row, colStep = nextCol - col;
        const sourceRowStep = donorRow - sourceRow, sourceColStep = donorCol - sourceCol;
        const ranges = [];
        let start = 0, end = 0, runGain = 0, gain = 0;
        for (let index = 1; index <= last; index++) {
          const alignment = mirrored ? last - index : index;
          const excluded = index === last || layer === alignment;
          const offset = index - 1;
          const previous = !excluded && cube.stickerAt(targetFace, row + offset * rowStep, col + offset * colStep) === color;
          const incoming = !excluded && cube.stickerAt(sourceFace,
            sourceRow + offset * sourceRowStep, sourceCol + offset * sourceColStep) === color;
          if (excluded || (weighted ? !incoming || previous : previous && !incoming)) {
            if (runGain) {
              ranges.push([start, end]);
              gain += runGain;
              runGain = 0;
            }
          } else if (incoming && !previous) {
            if (!runGain) start = index;
            end = index;
            runGain++;
          }
        }
        const cost = 6 + 2 * (weighted ? ranges.reduce((sum, [lo, hi]) => sum + hi - lo + 1, 0) : ranges.length);
        if (gain * 6 >= cost && (!best || gain * best.cost > best.gain * cost)) {
          best = { recipe, ranges, mirrored, gain, cost };
        }
      }
      if (!best) continue;
      const { recipe, ranges, mirrored } = best;
      totalGain += best.gain;
      const { setup, aTurn, bTurn, donor, positions } = recipe;
      const a = inner(axis, layer, aTurn);
      const b = ranges.map(([start, end]) => ({
        axis, layer: mirrored ? last - end : start, endLayer: mirrored ? last - start : end, turns: bTurn,
      }));
      const joined = [setup, ...b, inverse(setup)];
      const moves = [a, ...joined, inverse(a), ...undo(joined)];
      // The conjugated slabs intersect the setup slice at disjoint center stickers.
      // Record the physical commutator while simulating only its affected cycles.
      for (const [start, end] of ranges) {
        for (let index = start; index <= end; index++) {
          point[across] = index;
          const cycle = positions(point);
          if (donor === 1) cycle.reverse();
          cube.cycleCenterStickers(cycle.map((p) => stickerAddress(p, last)));
        }
      }
      emit(donor === 1 ? undo(moves) : moves, true);
    }
  }
  return totalGain;
}

function fillCenterRuns(cube, face, protectedFaces, emit, report, weighted = false) {
  const maxPasses = 6;
  const minimumGain = Math.max(1, Math.floor((cube.size - 2) ** 2 / 160));
  for (let pass = 0; pass < maxPasses; pass++) {
    const gain = sweepCenterRuns(cube, face, protectedFaces, emit, weighted);
    report((pass + 1) / maxPasses);
    if (gain < minimumGain) break;
  }
}

function columnSolved(cube, face, col, color) {
  for (let row = 1; row < cube.size - 1; row++) {
    if (cube.stickerAt(face, row, col) !== color) return false;
  }
  return true;
}

function fillColumn(cube, face, col, color, protectedFaces, emit, alignDonors = false, simulateCycles = false, weighted = false) {
  const last = cube.size - 1;
  for (let row = 1; row < last; row++) {
    if (cube.stickerAt(face, row, col) === color) continue;
    fillSpot(cube, pointAt(face, row, col, last), color, protectedFaces, emit, alignDonors, simulateCycles, weighted);
    if (cube.stickerAt(face, row, col) !== color) throw new Error('Center placement did not land.');
  }
}

function tryYellowBar(cube, col, emit, stage = true) {
  const last = cube.size - 1;
  const stagedCol = last - col;
  const staged = stage ? stageBar(cube, stagedCol, YELLOW) : [];
  let complete = true;
  for (let row = 1; row < last; row++) {
    if (col === last / 2 && row === last / 2) continue;
    if (cube.stickerAt(F, row, stagedCol) !== YELLOW) {
      complete = false;
      break;
    }
  }
  if (!complete) {
    for (const move of undo(staged)) cube.apply(move);
    return;
  }
  emit(staged, true);
  if (col === last / 2) emit([faceMove(U, 1, last)]);
  emit([inner(0, stagedCol, -1), faceMove(U, col === last / 2 ? 1 : 2, last), inner(0, stagedCol, 1)]);
}

function yellowCenter(cube, emit, report, stageBars = true, weighted = false) {
  const short = findShortCenterPlan(cube, true);
  if (short?.complete) {
    emit(short.moves);
    return;
  }
  const last = cube.size - 1;
  const runShare = stageBars ? 0 : 0.25;
  if (!stageBars) fillCenterRuns(cube, U, [D, U], emit, (fraction) => report(fraction * runShare), weighted);
  let checked = 0;
  for (let col = 1; col < last / 2; col++) {
    for (const target of [col, last - col]) {
      if (!columnSolved(cube, U, target, YELLOW)) {
        tryYellowBar(cube, target, emit, stageBars);
        fillColumn(cube, U, target, YELLOW, [D, U], emit, !stageBars, !stageBars, weighted);
      }
      checked++;
      report(runShare + ((0.99 - runShare) * checked) / (last - 1));
    }
  }
  if (cube.size % 2 && !columnSolved(cube, U, last / 2, YELLOW)) {
    tryYellowBar(cube, last / 2, emit, stageBars);
    fillColumn(cube, U, last / 2, YELLOW, [D, U], emit, !stageBars, !stageBars, weighted);
  }
}

export function orientWhitePlanningCube(cube) {
  const moves = [];
  orientCenters(cube, (sequence) => {
    for (const move of sequence) cube.apply(move);
    moves.push(...sequence);
  });
  return moves;
}

export function solveWhiteCenter(source, onProgress, candidates, onMove) {
  return solveCenters(source, 'white', onProgress, candidates, onMove);
}

export function solveYellowCenter(source, onProgress, candidates, onMove) {
  return solveCenters(source, 'yellow', onProgress, candidates, onMove);
}

export function solveAllCenters(source, onProgress, candidates, onMove) {
  return solveCenters(source, 'all', onProgress, candidates, onMove);
}

export function planAllCentersInPlace(cube, onProgress, candidates, onMove) {
  return solveCentersInPlace(cube, 'all', onProgress, candidates, undefined, onMove);
}

const fastCenterStrategy = { white: (cube, emit, report) => fastWhiteCenter(cube, emit, report), stageYellowBars: false };

export function planFastCentersInPlace(cube, onProgress, candidates, onMove) {
  return solveCentersInPlace(cube, 'all', onProgress, undefined, fastCenterStrategy, onMove);
}

const weightedCenterStrategy = {
  white: (cube, emit, report) => fastWhiteCenter(cube, emit, report, true),
  stageYellowBars: false,
  weighted: true,
};

export function planWeightedCentersInPlace(cube, onProgress, candidates, onMove, trace) {
  return solveCentersInPlace(cube, 'all', onProgress, undefined, weightedCenterStrategy, onMove, trace);
}

export function solveWhiteCenterFast(source, onProgress) {
  return solveCentersInPlace(source.clone(), 'white', onProgress, undefined, fastCenterStrategy);
}

export function solveWhiteBlocks(source, onProgress, candidates, onMove) {
  return solveCenters(source, 'blocks', onProgress, undefined, onMove);
}

function upperBlock(cube, { x, width, z, height, whites }) {
  const last = cube.size - 1;
  const area = width * height;
  let best;
  for (const axis of [0, 2]) {
    const across = 2 - axis;
    const aStart = axis === 0 ? x : z;
    const aEnd = aStart + (axis === 0 ? width : height) - 1;
    const first = [x, 0, z];
    const opposite = [x + width - 1, 0, z + height - 1];
    for (const turns of [-1, 1]) {
      const a = { axis, layer: aStart, endLayer: aEnd, turns };
      const side = faceAt(rotate(first, axis, turns, last), last);
      for (const turn of [-1, 1]) {
        const setup = faceMove(side, turn, last);
        const crossPosition = (point) =>
          rotate(rotate(point, axis, turns, last), setup.axis, setup.turns, last);
        const bStart = crossPosition(first)[axis],
          bEnd = crossPosition(opposite)[axis];
        const b = { axis, layer: Math.min(bStart, bEnd), endLayer: Math.max(bStart, bEnd), turns: -turns };
        if (aStart <= b.endLayer && b.layer <= aEnd) continue;
        for (const alignment of [null, ...[-1, 1, 2].map((rotation) => faceMove(U, rotation, last))]) {
          let incoming = 0;
          for (let col = x; col < x + width; col++) {
            for (let depth = z; depth < z + height; depth++) {
              const source = rotate(crossPosition([col, 0, depth]), axis, -b.turns, last);
              incoming += Number(colorAfterFaceSetup(cube, source, alignment) === WHITE);
            }
          }
          if (incoming <= whites || incoming * 2 <= area || incoming <= (best?.incoming ?? 0)) continue;
          const moves = commutator(a, setup, b);
          if (alignment) moves.unshift(alignment);
          best = { incoming, gain: incoming - whites, moves };
        }
      }
    }
  }
  return best;
}

function bestBlock(cube, block) {
  const { x, width, z, height, whites } = block;
  const side = directRectangle(cube, null, x, width, z, height, true);
  if (side?.gain === width * height - whites) return side;
  const upper = upperBlock(cube, block);
  return upper && (!side || upper.gain > side.gain) ? upper : side;
}

function whiteBlocks(cube, emit, report) {
  orientCenters(cube, emit);
  const last = cube.size - 1;
  const total = (last - 1) ** 2;
  let solved = 0;
  let pending = [{ x: 1, width: last - 1, z: 1, height: last - 1 }];
  while (pending.length) {
    for (const block of pending) {
      const { x, width, z, height } = block;
      block.area = width * height;
      block.whites = 0;
      for (let col = x; col < x + width; col++) {
        for (let depth = z; depth < z + height; depth++) {
          block.whites += Number(cube.stickerAt(D, last - depth, col) === WHITE);
        }
      }
      if (block.whites < block.area && block.area > 1) block.swap = bestBlock(cube, block);
    }
    const revision = cube.revision;
    const hasLargerBlocks = pending.some((block) => block.area > 1 && block.whites < block.area);
    // All blocks at this scale compete before any region is split further.
    pending.sort(
      (a, b) =>
        a.whites / a.area - b.whites / b.area ||
        (b.whites + (b.swap?.gain ?? 0)) / b.area - (a.whites + (a.swap?.gain ?? 0)) / a.area,
    );
    const next = [];
    for (const block of pending) {
      const { x, width, z, height, area } = block;
      if (area === 1 && !block.whites && hasLargerBlocks) {
        next.push(block);
        continue;
      }
      if (block.whites < area && area > 1) {
        const swap = cube.revision === revision ? block.swap : bestBlock(cube, block);
        if (swap) {
          emit(swap.moves);
          block.whites += swap.gain;
        }
      }
      if (block.whites === area || area === 1) {
        if (!block.whites) fillSpot(cube, [x, 0, z], WHITE, [D], emit);
        solved += area;
        report((0.99 * solved) / total);
      } else if (width >= height) {
        const left = Math.floor(width / 2);
        next.push({ x, width: left, z, height }, { x: x + left, width: width - left, z, height });
      } else {
        const first = Math.floor(height / 2);
        next.push({ x, width, z, height: first }, { x, width, z: z + first, height: height - first });
      }
    }
    pending = next;
  }
}

function solveCenters(source, mode, onProgress, candidates, onMove) {
  return solveCentersInPlace(source.clone(), mode, onProgress, candidates, undefined, onMove);
}

function solveCentersInPlace(cube, mode, onProgress = () => {}, candidates, strategy, onMove = () => {}, trace) {
  const { size } = cube;
  if (size === 2) return [];
  onProgress('white', 0);
  const packed = strategy && size <= maxPackedSize;
  const moves = packed ? new PackedTurns() : [];
  const record = trace ? () => {} : packed ? (move) => moves.append(move) : (move) => appendTurn(moves, move);
  const emit = (sequence, alreadyApplied = false, addresses) => {
    trace?.(sequence, addresses);
    for (const move of sequence) {
      if (!alreadyApplied) cube.apply(move);
      record(move);
      onMove(move);
    }
  };
  // An already white D is the preferred orientation when continuing to yellow.
  const solveWhite = mode === 'blocks' ? whiteBlocks : strategy?.white ?? whiteCenter;
  solveWhite(cube, emit, (fraction) => onProgress('white', fraction), candidates);
  const includeYellow = mode === 'yellow' || mode === 'all';
  let whiteMoves = [];
  if (includeYellow) {
    if (!packed) whiteMoves = moves.splice(0);
    onProgress('yellow', 0);
    yellowCenter(cube, emit, (fraction) => onProgress('yellow', fraction), strategy?.stageYellowBars, strategy?.weighted);
  }
  const completed = includeYellow ? [D, U] : [D];
  if (mode === 'all') {
    // Match RubiksProgram's five-face order. Red follows from the remaining stickers.
    for (const [face, phase] of [[5, 'blue'], [1, 'orange'], [F, 'green']]) {
      completed.push(face);
      onProgress(phase, 0);
      const runShare = strategy ? 0.25 : 0;
      if (strategy) fillCenterRuns(cube, face, completed, emit, (fraction) => onProgress(phase, fraction * runShare), strategy.weighted);
      for (let col = 1; col < size - 1; col++) {
        fillColumn(cube, face, col, solvedColors[face], completed, emit, true, Boolean(strategy), strategy?.weighted);
        onProgress(phase, runShare + ((1 - runShare) * col) / (size - 2));
      }
    }
    completed.push(4);
  }
  if (!cube.hasSolvedCenters(completed)) throw new Error('Center solution verification failed.');
  return packed ? moves : whiteMoves.concat(moves);
}
