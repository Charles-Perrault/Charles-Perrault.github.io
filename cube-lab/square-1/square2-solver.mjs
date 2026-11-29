const N = 24;
const identity = () => Uint8Array.from({ length: N }, (_, i) => i);
const inverse = word => word.slice().reverse().map(move => move ^ 1);
const compose = (a, b) => a.map(id => b[id]);
function generators() {
  const turns = [identity(), identity(), identity()];
  for (let i = 0; i < 12; i++) {
    turns[0][i] = (i + 1) % 12;
    turns[1][i + 12] = (i + 11) % 12 + 12;
  }
  for (let i = 0; i < 6; i++) {
    turns[2][i] = 17 - i;
    turns[2][i + 12] = 5 - i;
  }
  const actions = turns.flatMap(forward => {
    const backward = identity();
    forward.forEach((to, from) => { backward[to] = from; });
    return [forward, backward];
  });

  const powers = [0, 2].flatMap(id => {
    let forward = identity();
    return Array.from({ length: 11 }, (_, i) => {
      forward = compose(forward, actions[id]);
      const word = i < 6 ? Array(i + 1).fill(id) : Array(11 - i).fill(id ^ 1);
      return { forward, word };
    });
  });
  const slash = { forward: actions[4], word: [4] };
  const wordMap = word => word.reduce((map, move) => compose(map, actions[move]), identity());
  const comm = (a, b) => {
    const word = [...a.word, ...b.word, ...inverse(a.word), ...inverse(b.word)];
    return { word, forward: wordMap(word) };
  };
  const pool = [...powers, slash, ...powers.map(({word}) => {
    const setup = [...word, 4, ...inverse(word)];
    return { word: setup, forward: wordMap(setup) };
  })];
  const pairs = [];
  const seen = new Set();
  function inspect(candidate) {
    const { forward } = candidate;
    const changed = [...forward.keys()].filter(i => forward[i] !== i);
    if (changed.length === 3) return { ...candidate, triple: [changed[0], forward[changed[0]], forward[forward[changed[0]]]] };
    if (changed.length) {
      const key = forward.join(',');
      if (!seen.has(key)) { seen.add(key); pairs.push(candidate); }
    }
  }
  let seed;
  outer: for (const a of pool) for (const b of pool) {
    seed = inspect(comm(a, b));
    if (seed) break outer;
  }
  if (!seed) {
    outer: for (const a of pairs.slice()) for (const b of pool) {
      seed = inspect(comm(a, b));
      if (seed) break outer;
    }
  }
  if (!seed) throw new Error('Could not initialize Square-2 three-cycles.');
  return { actions, seed };
}


let tables;
function setupTable() {
  const { actions, seed } = generators();
  const code = ([a, b, c]) => (a * N + b) * N + c;
  const nodes = new Map([[code(seed.triple), { triple: seed.triple }]]);
  for (const previous of nodes.values()) for (const [move, action] of actions.entries()) {
    if (move === 5) continue;
    const triple = previous.triple.map(i => action[i]);
    const id = code(triple);
    if (!nodes.has(id)) nodes.set(id, { triple, previous, move });
  }
  function cycle(a, b, c) {
    const candidates = [[a,b,c], [b,c,a], [c,a,b]].map(triple => nodes.get(code(triple)));
    const paths = candidates.filter(Boolean).map(node => {
      const undo = [];
      for (; node.previous; node = node.previous) undo.push(node.move ^ 1);
      return undo;
    });
    paths.sort((a,b) => a.length - b.length);
    if (!paths.length) throw new Error('Could not place a Square-2 piece.');
    const setup = paths[0];
    return [...setup, ...seed.word, ...inverse(setup)];
  }
  return { actions, cycle };
}

export function solveSquare2({ top, bottom, flipped }) {
  const state = [...top, ...bottom];
  if (top.length !== 12 || bottom.length !== 12 || new Set(state).size !== N ||
      state.some(id => !Number.isInteger(id) || id < 0 || id >= N)) throw new Error('Invalid Square-2 pieces.');
  const { actions, cycle } = tables ??= setupTable();
  let target = state.slice(), plan = [];
  function execute(word) {
    for (const move of word) target = compose(actions[move ^ 1], target);
    plan.push(...word);
  }
  if (flipped) execute([4]);
  let odd = false;
  target.forEach((id,i) => { for (let j = 0; j < i; j++) if (target[j] > id) odd = !odd; });
  if (odd) execute([0]);
  for (let a = target.findIndex((id,i) => id !== i); a >= 0; a = target.findIndex((id,i) => id !== i)) {
    const b = target[a];
    const c = target[b] === a ? target.findIndex((id,i) => id !== i && i !== a && i !== b) : target[b];
    execute(cycle(a, b, c));
  }

  const moves = [];
  const normalize = value => ((value + 17) % 12 + 12) % 12 - 5;
  for (const id of plan) {
    const last = moves.at(-1);
    if (id >= 4) {
      if (last?.slash) moves.pop();
      else moves.push({ slash: true });
      continue;
    }
    const turn = !last || last.slash ? { top: 0, bottom: 0 } : moves.pop();
    const side = id < 2 ? 'top' : 'bottom';
    turn[side] = normalize(turn[side] + (id % 2 ? -1 : 1));
    if (turn.top || turn.bottom) moves.push(turn);
  }
  return [{ name: 'Solve Square-2', moves }];
}
