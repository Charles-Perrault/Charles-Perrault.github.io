import { centerSlots, cornerSlots, createState, edgeSlots, isSolved, moves, turn } from './model.mjs';

const REACHABLE = 3_732_480; // Jaap's Halpern–Meier/Jing enumeration.
const permKey = p => p.reduce((key, value) => key * p.length + value, 0);
function evenPermutations(n) {
  const permutations = [];
  function visit(prefix, unused, odd) {
    if (!unused.length) {
      if (!odd) permutations.push(prefix);
      return;
    }
    unused.forEach((v, i) => visit([...prefix, v], unused.filter((_, j) => j !== i), odd ^ (i & 1)));
  }
  visit([], Array.from({ length: n }, (_, i) => i), 0);
  return { permutations, rank: new Map(permutations.map((permutation, i) => [permKey(permutation), i])) };
}
const edges = evenPermutations(6), centers = evenPermutations(4);
const CORNER_COUNT = 81, CENTER_COUNT = centers.permutations.length;
const FRAME_COUNT = CORNER_COUNT * CENTER_COUNT;
const EDGE_COUNT = edges.permutations.length * 32;
const coordinate = (e, c, v) => e * FRAME_COUNT + c * CORNER_COUNT + v;
const edgeBySticker = new Map(edgeSlots.flatMap((pair, edge) => pair.map((id, orientation) => [id, 2 * edge + orientation])));
const centerBySticker = new Map(centerSlots.map((id, face) => [id, face]));
const parity = n => {
  n ^= n >> 4;
  n ^= n >> 2;
  return (n ^ n >> 1) & 1;
};
function encode(state) {
  if (!(Array.isArray(state) || ArrayBuffer.isView(state)) || state.length !== 28 || new Set(state).size !== 28 ||
      !Array.from(state).every(id => Number.isInteger(id) && id >= 0 && id < 28)) return -1;
  let twist = 0;
  for (const slots of cornerSlots) {
    const phase = slots.indexOf(state[slots[0]]);
    if (phase < 0 || !slots.every((slot, i) => state[slot] === slots[(i + phase) % 3])) return -1;
    twist = twist * 3 + phase;
  }
  let flip = 0;
  const permutation = [];
  for (const [a, b] of edgeSlots) {
    const edge = edgeBySticker.get(state[a]);
    if (edge === undefined || edgeBySticker.get(state[b]) !== (edge ^ 1)) return -1;
    permutation.push(edge >> 1);
    flip = flip * 2 + (edge & 1);
  }
  const edgeRank = edges.rank.get(permKey(permutation));
  const centerPerm = centerSlots.map(slot => centerBySticker.get(state[slot]));
  const centerRank = centers.rank.get(permKey(centerPerm));
  if (edgeRank === undefined || centerRank === undefined || parity(flip)) return -1;
  return coordinate(edgeRank * 32 + (flip >> 1), centerRank, twist);
}

function transitions() {
  const edge = new Uint16Array(EDGE_COUNT * 8);
  const frame = new Uint16Array(FRAME_COUNT * 8);
  moves.forEach(({ map }, move) => {
    const incomingEdges = edgeSlots.map(([first]) => edgeBySticker.get(map[first]));
    for (const [rank, permutation] of edges.permutations.entries()) {
      const nextRank = edges.rank.get(permKey(incomingEdges.map(e => permutation[e >> 1])));
      for (let flip = 0; flip < 32; flip++) {
        const bits = flip * 2 + parity(flip);
        let next = 0;
        for (const incoming of incomingEdges) next = next * 2 + ((bits >> (5 - (incoming >> 1)) ^ incoming) & 1);
        edge[(rank * 32 + flip) * 8 + move] = nextRank * 32 + (next >> 1);
      }
    }
    const centerMap = centerSlots.map(first => centerBySticker.get(map[first]));
    const vertexDelta = cornerSlots.map(slots => slots.indexOf(map[slots[0]]));
    for (const [i, order] of centers.permutations.entries()) {
      const nextCenter = centers.rank.get(permKey(centerMap.map(j => order[j])));
      for (let phase = 0; phase < CORNER_COUNT; phase++) {
        let next = 0, rest = phase;
        for (const power of [27, 9, 3, 1]) {
          const axis = power === 27 ? 0 : power === 9 ? 1 : power === 3 ? 2 : 3;
          const t = Math.floor(rest / power);
          next = next * 3 + ((t + vertexDelta[axis]) % 3);
          rest %= power;
        }
        frame[(i * CORNER_COUNT + phase) * 8 + move] = nextCenter * CORNER_COUNT + next;
      }
    }
  });
  return { edge, frame };
}
let prepared;
function buildTable(report) {
  const stateCount = EDGE_COUNT * FRAME_COUNT;
  const { edge, frame } = transitions();
  const parents = new Int8Array(stateCount).fill(-2);
  const queue = new Uint32Array(REACHABLE), histogram = [1];
  const target = encode(createState());
  parents[target] = -1;
  queue[0] = target;
  let head = 0, tail = 1, depth = 0;
  while (head < tail) {
    const end = tail;
    while (head < end) {
      const state = queue[head++];
      const e = Math.floor(state / FRAME_COUNT) * 8, f = (state % FRAME_COUNT) * 8;
      for (let move = 0; move < 8; move++) {
        const next = edge[e + move] * FRAME_COUNT + frame[f + move];
        if (parents[next] !== -2) continue;
        if (tail >= queue.length) throw new Error('Jing state count is inconsistent with its physical cuts.');
        parents[next] = move ^ 1;
        queue[tail++] = next;
      }
      if ((head & 65535) === 0) report?.({ fraction: .99 * head / REACHABLE, status: 'Building the shortest-solution table' });
    }
    if (tail > end) histogram[++depth] = tail - end;
  }
  if (tail !== REACHABLE) throw new Error('The Jing solution table is incomplete.');
  return { parents, edge, frame, histogram };
}

export function statistics() {
  const { histogram } = prepared ??= buildTable();
  return { histogram: histogram.slice(), positions: REACHABLE, maximum: histogram.length - 1 };
}
export function solveJing(input, report) {
  let state = encode(input);
  if (state < 0) throw new Error('Invalid Jing Pyraminx sticker state.');
  if (isSolved(input)) return [];
  const { parents, edge, frame } = prepared ??= buildTable(report);
  const result = [], check = Uint8Array.from(input);
  while (parents[state] >= 0) {
    const step = parents[state], { axis, direction } = moves[step];
    result.push({ axis, direction });
    turn(check, { axis, direction });
    state = edge[Math.floor(state / FRAME_COUNT) * 8 + step] * FRAME_COUNT + frame[(state % FRAME_COUNT) * 8 + step];
  }
  if (parents[state] !== -1 || !isSolved(check)) throw new Error('This Jing Pyraminx position is not reachable.');
  report?.({ fraction: 1, status: 'Solution verified' });
  return result;
}
