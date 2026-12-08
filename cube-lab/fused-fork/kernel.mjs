// Shared fixed-core bandage mechanics for Fused Fork and Fused Twist.
// These definitions are factored out of Cube Lab's existing bandage model.
export function defineBandagePuzzle(bandages){
  const faces = [['U', 1, 1], ['D', 1, -1], ['R', 0, 1], ['L', 0, -1], ['F', 2, 1], ['B', 2, -1]];
  const coordinates = [-1, 0, 1];
  const coordinateKey = p => p.join(',');
  const on = (axis, side, a, b) => {
    const pos = [0, 0, 0];
    pos[axis] = side;
    pos[(axis + 1) % 3] = a;
    pos[(axis + 2) % 3] = b;
    return pos;
  };
  const stickers = faces.flatMap(([face, axis, side]) => coordinates.flatMap(a =>
    coordinates.map(b => ({ position: on(axis, side, a, b), normal: on(axis, side, 0, 0), face }))));
  const byPos = new Map();
  for (let i = 0; i < stickers.length; i++) {
    const key = coordinateKey(stickers[i].position);
    if (!byPos.has(key)) byPos.set(key, []);
    byPos.get(key).push(i);
  }
  const positionIds = new Map([...byPos.keys()].map((key, i) => [key, i]));
  const stickerCubies = Uint8Array.from(stickers, ({ position }) => positionIds.get(coordinateKey(position)));
  const cubieCoords = [...byPos.keys()].map(key => key.split(',').map(Number));
  const stickerAt = new Map(stickers.map(({ position, normal }, i) => [`${coordinateKey(position)}|${coordinateKey(normal)}`, i]));
  const representatives = bandages.map(group => group.map(pos => byPos.get(coordinateKey(pos))[0]));
  const createState = () => Uint8Array.from(stickers, (_, i) => i);
  const isSolved = state => state.length === stickers.length && state.every((v, i) => v === i);
  const rotate = (v, axis, quarter) => {
    const u = v.slice(), a = (axis + 1) % 3, b = (axis + 2) % 3;
    for (let i = 0; i < (quarter + 4) % 4; i++) [u[a], u[b]] = [-u[b], u[a]];
    return u;
  };
  const moves = faces.flatMap(([face, axis, side]) => [1, -1, 2].map(turns => {
    const label = face + (turns === -1 ? "'" : turns === 2 ? '2' : '');
    const map = Uint8Array.from(stickers, ({ position, normal }, i) => {
      if (position[axis] !== side) return i;
      const quarter = -side * turns;
      return stickerAt.get(`${coordinateKey(rotate(position, axis, quarter))}|${coordinateKey(rotate(normal, axis, quarter))}`);
    });
    return { face, axis, side, turns, label, map };
  }));
  const moveLookup = new Map(moves.map(move => [move.label, move]));
  function normalize(move) {
    if (typeof move === 'string') return moveLookup.get(move);
    if (typeof move?.label === 'string') return moveLookup.get(move.label);
    if (!faces.some(([face]) => face === move?.face) || ![1, -1, 2].includes(move.turns)) return undefined;
    return moveLookup.get(move.face + (move.turns === -1 ? "'" : move.turns === 2 ? '2' : ''));
  }
  const inverseMove = move => {
    move = normalize(move);
    return moveLookup.get(move.face + (move.turns === 2 ? '2' : move.turns === 1 ? "'" : ''));
  };
  const inversePermutation = permutation => {
    const inverse = permutation.slice();
    permutation.forEach((v, i) => inverse[v] = i);
    return inverse;
  };
  const composePermutation = (a, b) => a.map(value => b[value]);

  function bandagePose(forward) {
    return representatives.map(group => group.map(sticker => stickerCubies[forward[sticker]]));
  }
  const poseKey = pose => String.fromCharCode(...pose.flat());
  function canTurnPose(pose, { axis, side }) {
    return pose.every(group => group.every(p => (cubieCoords[p][axis]===side)===(cubieCoords[group[0]][axis]===side)));
  }
  function canTurn(state, move) {
    const next = normalize(move);
    return Boolean(next && canTurnPose(bandagePose(inversePermutation(state)), next));
  }
  function turn(state, move) {
    const next = normalize(move);
    if (!next || !canTurn(state, next)) return false;
    const copy = state.slice();
    next.map.forEach((dst, src) => state[dst] = copy[src]);
    return true;
  }
  function legalMoves(state) {
    const pose = bandagePose(inversePermutation(state));
    return moves.filter(move => canTurnPose(pose, move));
  }
  function scramble(state, length = 30, random = Math.random) {
    const draft = Uint8Array.from(state), result = [];
    for (let i = 0; i < length; i++) {
      const legal = legalMoves(draft), choices = legal.filter(move => move.face !== result.at(-1)?.face);
      const pool = choices.length ? choices : legal;
      const next = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
      if (!next) break;
      turn(draft, next);
      result.push({ face: next.face, axis: next.axis, side: next.side, turns: next.turns, label: next.label });
    }
    return result;
  }

  function fromState(snapshot) {
    if (!validState(snapshot)) throw RangeError('Invalid fused bandage sticker state.');
    return Uint8Array.from(snapshot);
  }
  function validState(state) {
    if (!(Array.isArray(state) || ArrayBuffer.isView(state)) || state.length !== stickers.length ||
      !Array.from(state).every(v => Number.isInteger(v) && v >= 0 && v < stickers.length) ||
      new Set(state).size !== stickers.length) return false;
    // Fixed centers, contiguous physical cubelets, and matching cubie types.
    for (const slots of byPos.values()) {
      if (slots.length === 1) {
        if (state[slots[0]] !== slots[0]) return false;
      } else {
        const source = stickers[state[slots[0]]].position;
        if (source.filter(Boolean).length !== slots.length || !slots.every(i => stickerCubies[state[i]] === stickerCubies[state[slots[0]]])) return false;
      }
    }
    return true;
  }

  return {bandages,stickers,createState,isSolved,moves,inverseMove,inversePermutation,composePermutation,bandagePose,poseKey,canTurnPose,canTurn,turn,legalMoves,scramble,fromState,validState};
}
