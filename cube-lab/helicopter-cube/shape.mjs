import { applyPose, commandOf, cubeSlots, edges, optionsAt, sides, tiles, transform } from './model.mjs';

const orders = [[0,1,2],[1,2,0],[2,0,1],[0,2,1],[1,0,2],[2,1,0]];
export const frames = orders.flatMap((order, parity) => [1,-1].flatMap(x => [1,-1].flatMap(y => [1,-1].map(z => {
  const signs = [x,y,z];
  const rotate = point => order.map((a, i) => point[a] * signs[i]);
  const axes = edges.map(({axis}) => rotate(axis));
  const forward = axes.map(axis => edges.findIndex(({axis: candidate}) =>
    Math.abs(axis[0] - candidate[0]) + Math.abs(axis[1] - candidate[1]) + Math.abs(axis[2] - candidate[2]) < 1e-7));
  return { rotate, forward, back: forward.map((_, i) => forward.indexOf(i)), det: x*y*z*(parity < 3 ? 1 : -1) };
}))));

const locationIds = new Map(), stickerCache = new WeakMap();
const scale = point => point.map(x => Math.round(x * 1e6)).join(',');
function locations(pose, id) {
  let cache = stickerCache.get(pose);
  if (!cache) stickerCache.set(pose, cache = []);
  if (cache[id]) return cache[id];
  const {kind, anchor, face} = tiles[id];
  const point = transform(anchor, pose), normal = transform(sides[face].axis, pose);
  return cache[id] = Uint16Array.from(frames, ({rotate}) => {
    const key = kind + ':' + scale(rotate(point)) + ':' + scale(rotate(normal));
    if (!locationIds.has(key)) {
      if (locationIds.size >= 65536) throw new Error('Exceeded the exact Helicopter geometry key table.');
      locationIds.set(key, locationIds.size);
    }
    return locationIds.get(key);
  });
}

export function shapeKey({poses, rotors}) {
  // The caps have no stickers. Only their stop modulo a half-turn matters.
  let best = Infinity, options = [];
  for (const [i, {back, det}] of frames.entries()) {
    let code = 0;
    for (const at of back) {
      let stop = rotors[at] % 3;
      if (det < 0 && stop) stop = 3 - stop;
      code = code * 3 + stop;
    }
    if (code > best) continue;
    if (code < best) { best = code; options = []; }
    options.push(i);
  }
  const stickerLocations = tiles.map(({part}, id) => locations(poses[part], id));
  let minimum;
  for (const frame of options) {
    const encoded = String.fromCharCode(...Uint16Array.from(stickerLocations, list => list[frame]).sort());
    if (minimum === undefined || encoded < minimum) minimum = encoded;
  }
  return best.toString(36) + ':' + minimum;
}

function shapeRank({ poses, rotors }) {
  let score = rotors.reduce((sum, stop) => sum + Number(stop % 3 !== 0), 0);
  for (const {anchor, face, part} of tiles) {
    const pose = poses[part], center = transform(anchor, pose), normal = transform(sides[face].axis, pose);
    const out = Math.abs(Math.max(...center.map(Math.abs)) - 1) > 1e-6;
    if (out || Math.abs(Math.max(...normal.map(Math.abs)) - 1) > 1e-6) score++;
  }
  return score;
}

function transitions(state, previous) {
  return edges.flatMap((_, edge) => edge === previous ? [] : optionsAt(state, edge).map(item =>
    ({state: applyPose(state, item), command: commandOf(item)})));
}

export function restoreShape(origin, report = () => {}) {
  if (cubeSlots(origin)) return [];
  const initial = shapeKey(origin);
  // A narrow best-first walk is convenient on routine scrambles. A complete
  // breadth-first pass over exact shape classes recovers discarded alternatives.
  let queue = [{state: origin, rank: shapeRank(origin)}];
  let visited = new Set([initial]);
  const collect = item => {
    const commands = [];
    for (; item.parent; item = item.parent) commands.push(item.command);
    return commands.reverse();
  };
  for (let depth = 0; depth < 32 && queue.length; depth++) {
    const next = [];
    for (const item of queue) for (const child of transitions(item.state, item.command?.edge)) {
      if (cubeSlots(child.state)) return collect({...child, parent: item});
      const key = shapeKey(child.state);
      if (visited.has(key)) continue;
      visited.add(key);
      next.push({...child, parent: item, rank: shapeRank(child.state)});
    }
    queue = next.sort((a, b) => a.rank - b.rank).slice(0, 48);
  }
  queue = [{state: origin}];
  visited = new Set([initial]);
  for (let head = 0; head < queue.length; head++) {
    const item = queue[head];
    for (const child of transitions(item.state)) {
      if (cubeSlots(child.state)) return collect({...child, parent: item});
      const key = shapeKey(child.state);
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push({...child, parent: item});
    }
    if (head % 256 === 0) report(head + 1);
  }
  throw new Error('No cube shape is reachable with this Helicopter Cube model.');
}
