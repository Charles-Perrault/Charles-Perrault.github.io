import { apply, home, isSolved, moves } from './model.mjs';

const key = state => String.fromCharCode(...state);
let table;
export function solutionTable() {
  if (table) return table;
  const root = {state:home, moves:[]};
  const paths = new Map([[key(home), root]]);
  const frontier = [root];
  for (const {state, moves: tail} of frontier) for (const action of moves) {
    const next = apply(state, action), id = key(next);
    if (paths.has(id)) continue;
    const node = {state:next, moves:[{corner:action.corner, direction:-action.direction}, ...tail]};
    paths.set(id, node);
    frontier.push(node);
  }
  if (paths.size !== 324 || Math.max(...frontier.map(({moves}) => moves.length)) !== 4) {
    throw new Error('Pyraminx Duo state table does not match the standard puzzle.');
  }
  return table = paths;
}

export function solvePyraminxDuo(snapshot, report = () => {}) {
  if (!snapshot || snapshot.length !== home.length ||
      !Array.from(snapshot).every(color => Number.isInteger(color) && color >= 0 && color < 4)) {
    throw new Error('Invalid Pyraminx Duo sticker layout.');
  }
  report('Finding an optimal solution', 0);
  const entry = solutionTable().get(key(snapshot));
  if (!entry) throw new Error('Unreachable Pyraminx Duo position.');
  const word = entry.moves.map(action => ({...action}));
  if (!isSolved(word.reduce(apply, Uint8Array.from(snapshot)))) throw new Error('Pyraminx Duo solution replay failed.');
  report('Solution verified', 1);
  return word;
}
