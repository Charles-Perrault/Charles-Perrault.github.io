import { Square1, readRing, validOrder } from './puzzle.mjs?v=4';
import { solveSquare1 } from './solver.mjs';
import { solveSquare2 } from './square2-solver.mjs';
import { solveSquare3 } from './square3-solver.mjs?v=5';
import { solveSquare4 } from './square4-solver.mjs?v=2';
import { makeSquareSolver, SquarePlanError } from './square-solver.mjs?v=4';
const higherSolvers = new Map();

function shortestTurn(steps, slots) {
  const limit = slots / 2 - 1;
  return ((steps + limit) % slots + slots) % slots - limit;
}

function pairSolutions(draft, flipped, report, milliseconds) {
  if (draft.variant >= 5 && !higherSolvers.has(draft.variant)) {
    higherSolvers.set(draft.variant, makeSquareSolver(draft.variant));
  }
  const home = new Square1(draft.split, 3, draft.variant).home.flat();
  const rings = draft.rings, count = draft.ringCount / 2;
  return Array.from({ length: count }, (_, index) => {
    report(`Solving layer pair ${index + 1}/${count}`);
    const opposite = rings.length - 1 - index;
    const labels = new Map([...draft.home[index], ...draft.home[opposite]]
      .map((id, slot) => [id, home[slot]]));
    const normalize = ring => ring.map(id => labels.get(id));
    const pair = { top: normalize(rings[index]), bottom: normalize(rings[opposite]), flipped };
    if (draft.variant === 3) return solveSquare3(pair);
    if (draft.variant === 4) return solveSquare4(pair);
    if (draft.variant >= 5) return higherSolvers.get(draft.variant)(pair, milliseconds);
    return (draft.variant === 1 ? solveSquare1(pair) : solveSquare2(pair)).flatMap(stage => stage.moves);
  });
}

export function squareSnapshot({ variant, layers, rings, flipped }) {
  const invalid = () => new SquarePlanError('INVALID', 'Invalid Square stack.');
  if (!validOrder(variant, layers) || typeof flipped !== 'boolean') throw invalid();
  const draft = new Square1(variant === 2, layers, variant);
  if ((!draft.hasMiddle && flipped) || !Array.isArray(rings) || draft.ringCount !== rings.length ||
      rings.some(ring => !Array.isArray(ring) || ring.length !== draft.slots)) throw invalid();
  const seen = new Set();
  for (const [index, ring] of rings.entries()) {
    for (const id of ring) if (!Number.isInteger(id) || !draft.pieces[id]) throw invalid();
    for (const { id, width } of readRing(ring)) {
      const piece = draft.pieces[id];
      if (seen.has(id) || piece.width !== width ||
          (piece.layer !== index && piece.layer !== rings.length - 1 - index)) throw invalid();
      seen.add(id);
    }
  }
  if (seen.size !== draft.pieces.length) throw invalid();
  draft.rings = rings.map(ring => ring.slice());
  draft.flipped = flipped;
  return draft;
}

export function solveSquareStack(state, report = () => {}, milliseconds) {
  const draft = squareSnapshot(state);
  if (draft.solved) return [];
  let plans, parity, failure;
  for (const odd of draft.hasMiddle ? [draft.flipped] : [false, true]) {
    try {
      plans = pairSolutions(draft, odd, report, milliseconds);
      parity = odd;
      break;
    } catch (error) {
      if (!(error instanceof SquarePlanError)) throw error;
      if (!failure || failure.code === 'UNREACHABLE') failure = error;
    }
  }
  if (!plans) throw failure;

  // A slash acts independently on each mirrored pair. Run each pair's next
  // slash together and pad shorter plans with pairs of slashes at home.
  const counts = plans.map(plan => plan.filter(move => move.slash).length);
  const rounds = counts.reduce((max, count) => Math.max(max, count), 0);
  if (counts.some(count => Boolean(count % 2) !== parity)) throw new Error('Square layer pair used the wrong slash parity.');
  if (counts.some(count => count < rounds) && !new Square1(draft.split, draft.layers, draft.variant).canSlash) {
    throw new Error('Square home layers cannot be aligned for padding.');
  }
  const offsets = new Uint32Array(plans.length), moves = [];
  for (let round = 0; round <= rounds; round++) {
    const turns = Array(draft.ringCount).fill(0);
    plans.forEach((plan, index) => {
      let move;
      while ((move = plan[offsets[index]++]) && !move.slash) {
        turns[index] += move.top;
        turns[draft.ringCount - 1 - index] -= move.bottom;
      }
      const opposite = draft.ringCount - 1 - index;
      turns[index] = shortestTurn(turns[index], draft.slots);
      turns[opposite] = shortestTurn(turns[opposite], draft.slots);
    });
    if (turns.some(Boolean)) {
      if (!draft.turnLayers(turns)) throw new Error('The Square stack solution has an invalid turn.');
      moves.push({ turns });
    }
    if (round < rounds) {
      if (!draft.slash()) throw new Error('The Square stack solution has a blocked slash.');
      if (moves.at(-1)?.slash) moves.pop();
      else moves.push({ slash: true });
    }
  }
  if (!draft.solved) throw new Error('The Square stack solution did not solve all layers.');
  return [{ name: 'Solving the layer pairs', moves }];
}
