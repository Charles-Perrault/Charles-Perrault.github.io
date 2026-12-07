// Tom van der Zanden's original Curvy Copter: curved cuts, visible two-color
// edge rotors, and UNSPLIT center pieces. See:
// https://www.tomvanderzanden.nl/puzzle.php?puz=Curvy+Copter
// https://www.jaapsch.net/puzzles/helicopter.htm
import { add, cross, dot, scale, rotate, edges, sides,
  tiles as plusTiles } from '../curvy-copter-plus/puzzle.mjs';
import { edgeCut as sphericalCut, parts as plusParts } from '../curvy-copter-plus/jumbling.mjs';
import {
  cubePoses, edgeCut as straightCut, colorsAtSlots, isSolved as straightSolved, jumbleAngle,
  stops, optionsAt as straightOptions, applyPose as straightApply, tiles as straightTiles,
  parts as straightParts, transform,
} from '../helicopter-cube/model.mjs';

export { add, cross, dot, scale, rotate, edges, sides, cubePoses, jumbleAngle, transform };

const bySlot = (kind, tile) => [kind, tile.face, ...tile.neighbors].join(':');
const straightIds = new Map(straightTiles.map(tile =>
  [bySlot(tile.kind === 'center' ? 'petal' : tile.kind, tile), tile.part]));
const pieceOfPlus = plusParts.map(({kind, ids}) => {
  const tile = plusTiles[ids[0]];
  return kind === 'edge' ? straightParts.length + tile.moving[0] :
    straightIds.get(bySlot(kind === 'corner' ? 'corner' : 'petal', tile));
});
if (pieceOfPlus.some(id => id === undefined) ||
  new Set(pieceOfPlus).size !== straightParts.length + edges.length) {
  throw new Error('Could not map the unsplit Curvy Copter pieces.');
}

const byPlusTile = new Map(plusTiles.map(tile => [bySlot(tile.kind, tile), tile]));
const pointKey = point => point.map(x => Math.round(x * 1e8)).join(':');
// Two regions share the Plus-only split curve. Delete its duplicate edges
// from the boundary union; the remaining outline contains the original cuts.
function unionPolygon(a, b) {
  const points = new Map(), boundary = new Map();
  for (const loop of [a,b]) for (const [i, point] of loop.entries()) {
    const next = loop[(i + 1) % loop.length], k = pointKey(point), m = pointKey(next);
    if (k === m) continue;
    points.set(k, point); points.set(m, next);
    const key = k < m ? k + ';' + m : m + ';' + k;
    if (boundary.has(key)) boundary.delete(key);
    else boundary.set(key, [k,m]);
  }
  const neighbors = new Map();
  for (const [a,b] of boundary.values()) for (const [from,to] of [[a,b],[b,a]]) {
    if (!neighbors.has(from)) neighbors.set(from, []);
    neighbors.get(from).push(to);
  }
  if ([...neighbors.values()].some(adjacency => adjacency.length !== 2)) {
    throw new Error('The original Curvy Copter petal boundary did not close.');
  }
  const start = pointKey(a[0]), outline = [];
  let previous, current = start;
  do {
    outline.push(points.get(current));
    const next = neighbors.get(current).find(key => key !== previous);
    previous = current; current = next;
    if (outline.length > neighbors.size) throw new Error('Invalid Curvy Copter petal loop.');
  } while (current !== start);
  if (outline.length !== neighbors.size) throw new Error('The original petal has multiple loops.');
  return outline;
}

export const tiles = plusTiles.flatMap(tile => {
  if (tile.kind === 'tip') return [];
  const {kind, face, neighbors, moving} = tile;
  const part = kind === 'edge' ? straightParts.length + moving[0] : straightIds.get(bySlot(kind, tile));
  return [{
    kind: kind === 'petal' ? 'center' : kind,
    face, neighbors, moving, part,
    polygon: kind === 'petal' ? unionPolygon(tile.polygon, byPlusTile.get(bySlot('tip', tile)).polygon) : tile.polygon,
  }];
});

export const pieceCount = straightParts.length + edges.length;
const basis = [[1,0,0],[0,1,0],[0,0,1]];
const rotorPoses = edges.map(({axis}) => stops.map(angle => basis.map(point => rotate(point, axis, angle))));
const expanded = new WeakMap();
export function piecePoses(state) {
  let poses = expanded.get(state);
  if (!poses) expanded.set(state, poses = [
    ...state.poses, ...edges.map((_, i) => rotorPoses[i][state.rotors[i]]),
  ]);
  return poses;
}

const sphericalPoses = new WeakMap();
export function curvedCut(state, edge) {
  if (!edges[edge]) return null;
  let poses = sphericalPoses.get(state);
  if (!poses) {
    const physical = piecePoses(state);
    sphericalPoses.set(state, poses = pieceOfPlus.map(id => physical[id]));
  }
  const split = sphericalCut(poses, edge);
  if (!split) return null;
  const captured = new Set(split.map(id => pieceOfPlus[id]));
  const selected = new Set(split);
  // A cut permitted by the Plus is blocked on the original if it moves only
  // half a center. The independent exhaustive graph test checks this quotient.
  if (pieceOfPlus.some((piece, id) => captured.has(piece) !== selected.has(id))) return null;
  return [...captured].sort((a,b) => a-b);
}

export function optionsAt(state, edge) {
  const curved = curvedCut(state, edge), straight = straightCut(state, edge);
  const expected = straight && [...straight, straightParts.length + edge];
  if ((curved?.join() ?? '') !== (expected?.join() ?? '')) {
    throw new Error('Curved and straight cuts disagree for this Curvy Copter snapshot.');
  }
  if (!curved) return [];
  return straightOptions(state, edge).map(option => ({...option, physicalCapture:curved}));
}

export function move(state, {edge, angle}) {
  const command = optionsAt(state, edge).find(item => Math.abs(Math.sin((item.angle - angle) / 2)) < 1e-7);
  if (!command) throw new Error('Blocked Curvy Copter turn.');
  return straightApply(state, command);
}

export function isSolved(state) {
  return state.rotors.every(value => value === 0) && straightSolved(colorsAtSlots(state));
}

export function scramble(origin, length, random = Math.random, jumbled = false) {
  let state = origin;
  const word = [];
  for (let i = 0; i < length; i++) {
    const options = edges.flatMap((_, edge) => optionsAt(state, edge)
      .filter(command => jumbled || Math.abs(Math.cos(command.angle / 2)) < 1e-7));
    const changed = options.filter(command => command.edge !== word.at(-1)?.edge);
    const choices = changed.length ? changed : options;
    if (!choices.length) break;
    const command = choices[Math.floor(random() * choices.length)];
    word.push({edge: command.edge, angle: command.angle});
    state = straightApply(state, command);
  }
  return word;
}
