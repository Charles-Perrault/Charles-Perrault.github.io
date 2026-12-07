import { radiolarian } from './model.mjs?v=20261207-radio';

const invert = word => word.map(move => move ^ 1).reverse();
const repeat = (word, count) => Array.from({ length: count }, () => word).flat();
const commutator = (a, b) => [...a, ...b, ...invert(a), ...invert(b)];

// Each word cycles three pieces in one family and fixes every other sticker.
// Move numbers are twice the model's face index, plus one for the inverse.
const vertex = commutator([24, 34, 25, 35], repeat([6, 9], 9));
const edge = commutator(repeat([18, 26], 5), [14, 29, 15, 28]);
const faceCenter = commutator([12, 31], [10, 16, 11, 17]);
const wingCenter = commutator(repeat([18, 23], 5), repeat([20, 39], 5));
// One face turn cycles exactly three middle edges. It also disturbs
// other families, so solve this orbit first and fix the rest afterward.
const middleEdge = [2];

function moveMaps(model) {
  const identity = model.identities;
  return model.moves.flatMap(move => {
    const forward = identity.slice(), backward = identity.slice();
    const [source, target] = model.permutation(move);
    source.forEach((slot, index) => {
      forward[slot] = target[index];
      backward[target[index]] = slot;
    });
    return [forward, backward];
  });
}

function pieceGroups(maps, size) {
  const byMask = new Map(), pieces = [];
  for (let slot = 0; slot < size; slot++) {
    // Stickers on the same rigid piece cross exactly the same turning cuts.
    const mask = maps.map(move => Number(move[slot] !== slot)).join('');
    if (!byMask.has(mask)) byMask.set(mask, []);
    pieces[slot] = byMask.get(mask);
    pieces[slot].push(slot);
  }
  for (const piece of byMask.values()) for (const move of maps) {
    const destination = pieces[move[piece[0]]];
    if (piece.length !== destination.length || piece.some(slot => pieces[move[slot]] !== destination)) {
      throw new Error('Radiolarian piece geometry changed.');
    }
  }
  return pieces;
}

function cycleTable(word, maps, pieces, focus = () => true) {
  const apply = slot => word.reduce((current, move) => maps[move][current], slot);
  const effect = Uint16Array.from(pieces, (_, slot) => apply(slot));
  const first = effect.findIndex((slot, i) => focus(i) && slot !== i);
  if (first < 0) throw new Error('Radiolarian commutator has no effect.');
  const second = effect[first], third = effect[second];
  const supports = new Set([pieces[first], pieces[second], pieces[third]]);
  if (supports.size !== 3 || effect[third] !== first || effect.some((slot, i) =>
    focus(i) && ((supports.has(pieces[i]) !== (slot !== i)) || effect[effect[slot]] !== i))) {
    throw new Error(`Radiolarian commutator does not cycle exactly three pieces (${word.length}; ${supports.size}; ${effect.filter((v,i)=>v!==i).length}).`);
  }

  // Enumerate where a setup can send these three oriented stickers. Each
  // entry represents a conjugate of this one cycle, independent of the state.
  const slots = [first], local = new Int16Array(pieces.length).fill(-1);
  local[first] = 0;
  for (const slot of slots) for (const move of maps) {
    const next = move[slot];
    if (local[next] < 0) {
      local[next] = slots.length;
      slots.push(next);
    }
  }
  const members = [...new Set(slots.map(slot => pieces[slot]))];
  const n = slots.length, n2 = n * n;
  const moves = maps.map(map => slots.map(slot => local[map[slot]]));
  const encode = (x, y, z) => x * n2 + y * n + z;
  const root = encode(0, local[second], local[third]);
  const previous = new Int8Array(n * n2).fill(-1);
  const queue = new Uint32Array(previous.length);
  previous[root] = moves.length;
  queue[0] = root;
  for (let head = 0, tail = 1; head < tail; head++) {
    const id = queue[head], x = Math.floor(id / n2), y = Math.floor(id / n) % n, z = id % n;
    for (let move = 0; move < moves.length; move++) {
      const map = moves[move], next = encode(map[x], map[y], map[z]);
      if (previous[next] >= 0) continue;
      previous[next] = move;
      queue[tail++] = next;
    }
  }
  const supportsSlot = slot => local[slot] >= 0;
  function conjugate(x, y, z) {
    const start = encode(local[x], local[y], local[z]);
    if (previous[start] < 0) return null;
    const undoSetup = [];
    for (let id = start; id !== root;) {
      const move = previous[id] ^ 1, map = moves[move];
      undoSetup.push(move);
      id = encode(map[Math.floor(id / n2)], map[Math.floor(id / n) % n], map[id % n]);
    }
    return [...undoSetup, ...word, ...invert(undoSetup)];
  }
  return {
    members,
    anchor(piece) { return piece.find(supportsSlot); },
    cycle(x, y, z) {
      if (![x,y,z].every(supportsSlot)) return null;
      const direct = conjugate(x,y,z);
      if (direct) return direct;
      const reverse = conjugate(y,x,z);
      return reverse ? invert(reverse) : null;
    },
  };
}

let tables;
function prepare(model, report) {
  const maps = moveMaps(model), pieces = pieceGroups(maps, model.identities.length);
  const isolated = [faceCenter, wingCenter, edge, vertex].map((word, index) => {
    const table = cycleTable(word, maps, pieces);
    report((index + 1) * .05, 'Preparing piece cycles');
    return table;
  });
  const handled = new Set(isolated.flatMap(table => table.members));
  const cycles = [cycleTable(middleEdge, maps, pieces, slot => !handled.has(pieces[slot])), ...isolated];
  report(.25, 'Piece cycles ready');
  return { pieces, cycles };
}

export function solveRadiolarian(snapshot, report = () => {}) {
  const model = radiolarian();
  if (snapshot.length !== model.identities.length) throw new Error('Invalid Radiolarian snapshot.');
  tables ??= prepare(model, report);
  report(.25, 'Solving piece families');
  const { pieces, cycles } = tables;
  const positions = new Uint16Array(snapshot.length);
  const seen = new Set();
  for (const [slot, id] of snapshot.entries()) {
    if (!Number.isInteger(id) || id < 0 || id >= snapshot.length || seen.has(id)) {
      throw new Error('Invalid Radiolarian sticker identity.');
    }
    seen.add(id);
    model.state[slot] = model.home[id];
    model.identities[slot] = id;
    positions[id] = slot;
  }
  const plan = [];
  function apply(word) {
    if (!word) throw new Error('Could not place a Radiolarian piece.');
    for (const id of word) {
      const move = id >> 1, direction = id % 2 ? -1 : 1;
      model.turn(model.moves[move], direction);
      if (plan.at(-1) === (id ^ 1)) plan.pop();
      else if (plan.at(-1) === id) plan[plan.length - 1] ^= 1;
      else plan.push(id);
    }
    model.identities.forEach((id, slot) => { positions[id] = slot; });
  }

  for (const [family, table] of cycles.entries()) {
    const ordered = table.members.map(piece => table.anchor(piece));
    const unplaced = new Set(table.members);
    for (const target of ordered) {
      const home = pieces[target], source = positions[target], away = pieces[source];
      unplaced.delete(home);
      if (home === away) continue;
      let word;
      for (const helper of unplaced) {
        if (helper === away) continue;
        for (const slot of helper) {
          word = table.cycle(source, target, slot);
          if (word) break;
        }
        if (word) break;
      }
      apply(word);
    }
    // Compose two cycles with the same helpers to rotate a piece in its
    // slot and transfer the compensating rotation to a remaining piece.
    const pending = ordered.filter(slot => positions[slot] !== slot);
    while (pending.length > 1) {
      const target = pending.shift(), source = positions[target];
      if (source === target) continue;
      let word;
      for (const helper of pending) {
        for (const bridge of ordered) {
          if (bridge === helper || bridge === target) continue;
          for (const slot of pieces[helper]) {
            const first = table.cycle(source, bridge, slot);
            const second = first && table.cycle(target, bridge, slot);
            if (second) { word = [...first, ...invert(second)]; break; }
          }
          if (word) break;
        }
        if (word) break;
      }
      apply(word);
    }
    if (ordered.some(slot => positions[slot] !== slot)) throw new Error('Radiolarian piece orientation did not resolve.');
    report(.25 + (family + 1) * .13, 'Solving piece families');
  }
  if (model.identities.some((id, slot) => id !== slot)) throw new Error('Radiolarian solution did not restore all stickers.');
  // Replay the reduced word on a fresh model before returning it.
  model.identities.set(snapshot);
  model.state.forEach((_, slot) => { model.state[slot] = model.home[snapshot[slot]]; });
  const moves = plan.map(id => ({ face: id >> 1, direction: id % 2 ? -1 : 1 }));
  for (const {face,direction} of moves) model.turn(model.moves[face], direction);
  if (model.identities.some((id, slot) => id !== slot)) throw new Error('Radiolarian replay failed.');
  report(1, 'Solution verified');
  return moves;
}
