import { forEachTransfer, Pyraminx } from './puzzle.mjs?v=2';
import { solveCenters } from './center-solver.mjs';
import { solveCore } from './core-solver.mjs';
import { solveWings } from './wing-solver.mjs';
import { solveWingsParallel } from './parallel-wings.mjs';
import { solveCentersParallel } from './parallel-centers.mjs';
import { finishCenters, finishWings } from './finish.mjs';

const inverse = move => ({ ...move, direction: -move.direction });
let mainSearch;

function prepareMainSearch() {
  const size = 3, puzzle = new Pyraminx(size);
  const tips = new Set();
  for (let axis = 0; axis < 4; axis++) forEachTransfer(size, axis, 1, 1, from => tips.add(from));
  const core = [...puzzle.state.keys()].filter(id => !tips.has(id));
  const slots = new Map(core.map((id, index) => [id, index]));
  const values = core.map((_, index) => 4 ** index);
  const encode = state => core.reduce((position, id, index) => position + state[id] * values[index], 0);
  const moves = [];
  for (let axis = 0; axis < 4; axis++) for (const direction of [1, -1]) {
    const transfers = [];
    forEachTransfer(size, axis, 2, direction, (from, to) => {
      const source = values[slots.get(from)], target = values[slots.get(to)];
      transfers.push([source, target - source]);
    });
    moves.push({ axis, layer: 2, direction, transfers });
  }
  const apply = (state, move) => {
    let next = state;
    for (const [source, difference] of moves[move].transfers) {
      next += Math.floor(state / source) % 4 * difference;
    }
    return next;
  };
  const goal = encode(puzzle.state);
  const towardHome = new Map([[goal, { move: -1 }]]);
  let queue = [goal];
  for (let depth = 0; depth < 5; depth++) {
    const nextQueue = [];
    for (const position of queue) for (let move = 0; move < moves.length; move++) {
      if ((move >> 1) === (towardHome.get(position).move >> 1)) continue;
      const next = apply(position, move);
      if (towardHome.has(next)) continue;
      towardHome.set(next, { move: move ^ 1, next: position });
      nextQueue.push(next);
    }
    queue = nextQueue;
  }
  return { encode, moves, apply, goal, towardHome };
}

function mainSolution(state) {
  const { encode, moves, apply, goal, towardHome } = mainSearch ??= prepareMainSearch();
  const start = encode(state);
  const seen = new Map([[start, { move: -1 }]]);
  const queue = [start];
  let head = 0;
  while (head < queue.length) {
    const position = queue[head++];
    if (towardHome.has(position)) {
      const path = [];
      for (let from = position; from !== start;) {
        const node = seen.get(from);
        path.push(node.move);
        from = node.previous;
      }
      path.reverse();
      for (let from = position; from !== goal;) {
        const node = towardHome.get(from);
        path.push(node.move);
        from = node.next;
      }
      return path.map(id => {
        const { axis, layer, direction } = moves[id];
        return { axis, layer, direction };
      });
    }
    for (let move = 0; move < moves.length; move++) {
      if ((move >> 1) === (seen.get(position).move >> 1)) continue;
      const next = apply(position, move);
      if (seen.has(next)) continue;
      seen.set(next, { move, previous: position });
      queue.push(next);
    }
  }
  throw new Error('No solution was found for this sticker state.');
}

function solveTips(puzzle) {
  const moves = [];
  for (let axis = 0; axis < 4; axis++) {
    const move = { axis, layer: 1, direction: 1 };
    const good = direction => {
      let matches = true;
      forEachTransfer(puzzle.size, axis, 1, direction, (from, to) => {
        matches &&= puzzle.state[from] === Math.floor(to / puzzle.faceArea);
      });
      return matches;
    };
    if (good(1)) moves.push(move);
    else if (good(-1)) moves.push(inverse(move));
  }
  for (const move of moves) puzzle.turn(move.axis, move.layer, move.direction);
  return moves;
}

export function countMisplaced(puzzle) {
  let count = 0;
  for (let face = 0; face < 4; face++) {
    const end = (face + 1) * puzzle.faceArea;
    for (let id = face * puzzle.faceArea; id < end; id++) count += Number(puzzle.state[id] !== face);
  }
  return count;
}

// Collects the solution, merging consecutive turns on the same axis (slices
// of one axis commute, and three quarter turns cancel), and streams it to
// `report` in batches. Only the newest run of same-axis turns can still
// change, so everything before it is safe to send.
function createCompactor(report) {
  const runs = [];
  let total = 0;
  const emit = list => {
    const moves = [];
    for (const { axis, powers } of list) for (const [layer, power] of powers) {
      moves.push({ axis, layer, direction: power === 1 ? 1 : -1 });
    }
    total += moves.length;
    return moves;
  };
  return {
    push(moves) {
      for (const { axis, layer, direction } of moves) {
        let run = runs.at(-1);
        if (run?.axis !== axis) runs.push(run = { axis, powers: new Map() });
        const power = ((run.powers.get(layer) ?? 0) + (direction > 0 ? 1 : 2)) % 3;
        if (power) run.powers.set(layer, power);
        else run.powers.delete(layer);
        if (!run.powers.size) runs.pop();
      }
    },
    // Send everything except the newest run (or everything when final).
    flush(misplaced, final = false) {
      const keep = final ? 0 : Math.min(1, runs.length);
      const ready = runs.splice(0, runs.length - keep);
      const moves = emit(ready);
      if (moves.length || final) report(moves, misplaced);
    },
    get total() { return total; },
  };
}

// Single-move-at-a-time guard for the legacy phases: they report batches of
// moves they have already applied to the puzzle.
function legacyFinish(puzzle, push) {
  if (puzzle.solved) return;
  solveCore(puzzle, push);
  if (!puzzle.solved) solveWings(puzzle, push);
  if (!puzzle.solved) solveCenters(puzzle, push);
}

export function solve(size, state, report = () => {}) {
  const puzzle = new Pyraminx(size);
  if (state.length !== puzzle.state.length) throw new RangeError('Sticker state size does not match the Pyraminx.');
  puzzle.state.set(state);
  const tipMoves = solveTips(puzzle);
  let misplaced = countMisplaced(puzzle);
  if (size <= 3) {
    if (tipMoves.length) report(tipMoves, misplaced);
    const moves = size === 3 ? mainSolution(puzzle.state) : [];
    for (const { axis, layer, direction } of moves) puzzle.turn(axis, layer, direction);
    if (!puzzle.solved) throw new Error('The planned moves did not solve the puzzle.');
    if (moves.length) report(moves, 0);
    return 0;
  }
  const out = createCompactor(report);
  const push = moves => out.push(moves);
  out.push(tipMoves);
  out.flush(misplaced);
  if (!puzzle.solved) {
    // 1. Core: axial pieces, middle edges and face centers (tiny BFS per depth).
    solveCore(puzzle, push);
    out.flush(countMisplaced(puzzle));
    // 2. Wings: parallel commutators [X, M] (may scramble ordinary centers),
    //    then per-orbit conjugated 3-cycles for what is left.
    solveWingsParallel(puzzle, push);
    out.flush(countMisplaced(puzzle));
    finishWings(puzzle, push);
    out.flush(countMisplaced(puzzle));
    // 3. Centers: parallel commutators [X, B Z B'] (touch centers only),
    //    then per-orbit conjugated 3-cycles.
    solveCentersParallel(puzzle, push);
    out.flush(countMisplaced(puzzle));
    finishCenters(puzzle, push);
    // 4. Safety net: the original phase solvers, then one more finishing pass.
    if (!puzzle.solved) {
      legacyFinish(puzzle, push);
      finishWings(puzzle, push);
      finishCenters(puzzle, push);
    }
  }
  misplaced = countMisplaced(puzzle);
  out.flush(misplaced, true);
  return misplaced;
}
