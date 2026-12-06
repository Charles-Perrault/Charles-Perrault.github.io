import { Square1 } from './puzzle.mjs?v=4';
import { solveSquare1 } from './solver.mjs';
import { solveSquare2 } from './square2-solver.mjs';
import { solveSquare3 } from './square3-solver.mjs?v=4';
import { solveSquare4 } from './square4-solver.mjs?v=1';
import { makeSquareSolver, maxSolvedOrder } from './square-solver.mjs?v=3';
const higherSolvers = new Map();

function shortestTurn(steps, slots) {
  const limit = slots / 2 - 1;
  return ((steps + limit) % slots + slots) % slots - limit;
}

function pairSolutions(draft, flipped, report) {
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
    if (draft.variant >= 5) return higherSolvers.get(draft.variant)(pair);
    return (draft.variant === 1 ? solveSquare1(pair) : solveSquare2(pair)).flatMap(stage => stage.moves);
  });
}

export function solveSquareStack({ variant, layers, rings, flipped }, report = () => {}) {
  if (!Number.isInteger(variant) || variant < 1 || variant > maxSolvedOrder) {
    throw new RangeError(`Solving is available for Square orders 1–${maxSolvedOrder}.`);
  }
  const draft = new Square1(variant === 2, layers, variant);
  if (draft.ringCount !== rings.length || rings.some(ring => ring.length !== draft.slots)) {
    throw new Error('Invalid Square stack.');
  }
  draft.rings = rings.map(ring => ring.slice());
  draft.flipped = flipped;
  if (draft.solved) return [];
  let plans;
  try {
    plans = pairSolutions(draft, flipped, report);
  } catch (error) {
    if (draft.hasMiddle) throw error;
    plans = pairSolutions(draft, true, report);
  }

  // A slash acts independently on each mirrored pair. Run each pair's next
  // slash together and pad shorter plans with pairs of slashes at home.
  const rounds = plans.reduce((max, plan) => Math.max(max, plan.filter(move => move.slash).length), 0);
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
