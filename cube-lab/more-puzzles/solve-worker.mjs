import { canPlanLargerHypercube, hypercube, spatialPuzzle } from './model.mjs?v=10';
import { solveRedi } from './redi-solver.mjs';
import { solveSkewb } from './skewb-solver.mjs?v=2';
import { solveTutt } from './tutt-solver.mjs?v=2';
import { alignDodeca, solveDodeca } from './dodeca-solver.mjs?v=2';

const solvers = {
  redi: [3, solveRedi],
  skewb: [2, solveSkewb],
  tuttminx: [2, solveTutt],
  dodecacopter: [3, solveDodeca],
};

async function finishHypercube(state, layers) {
  if (layers >= 4) {
    const { solveLargerHypercube } = await import('./hyper-size-four.mjs?v=2');
    return solveLargerHypercube(state, layers, (status, fraction) => postMessage({ status, fraction }));
  }
  const [{ solveHypercube }, { solveMoves }] = await Promise.all([
    import('./hyper-solver.mjs?v=2'),
    import('./ndsolve.mjs'),
  ]);
  return solveHypercube(state, solveMoves, layers);
}

self.onmessage = async ({ data: { kind, state, layers, shape, method, deadline = Date.now() + 9400, deviceMemory } }) => {
  try {
    if (kind === 'hypercube' && method === 'blocks') {
      const { planHyperBlocks } = await import('./hyper-blocks.mjs');
      const plan = planHyperBlocks(layers, state);
      if ((layers <= 3 || canPlanLargerHypercube(layers)) && plan.remaining) {
        const draft = hypercube(layers);
        draft.state.set(state);
        for (const { index, direction } of plan.moves) draft.turn(draft.moves[index], direction);
        const endgame = await finishHypercube(draft.state, layers);
        plan.moves = plan.moves.concat(endgame);
        plan.remaining = 0;
      }
      postMessage(plan);
      return;
    }
    if (kind === 'hypercube' && layers >= 2 && (layers <= 3 || canPlanLargerHypercube(layers))) {
      postMessage({ moves: await finishHypercube(state, layers) });
      return;
    }
    if (kind === 'wandering-tuttminx') {
      if (!shape?.shell || !shape?.gear) {
        throw new Error('Import the current shell and gear state before solving.');
      }
      const { solveWanderingTuttminx } = await import('./wandering-tuttminx-solver.mjs?v=2');
      const workerDeadline = Math.min(deadline, Date.now() + 9400);
      const result = solveWanderingTuttminx(shape, {
        deadline: workerDeadline,
        deviceMemory: deviceMemory ?? self.navigator?.deviceMemory,
        onIncumbent(moves, search) {
          postMessage({ incumbent: moves, search });
        },
      });
      if (result.status !== 'solved') {
        postMessage({ statusKind: result.status, error: 'No replay-verified solution within the 10-second budget.' });
      } else {
        postMessage({
          moves: result.moves,
          complete: true,
          optimal: result.optimal,
          lowerBound: result.lowerBound,
          gap: result.gap,
          nodes: result.nodes,
        });
      }
      return;
    }
    if (!Object.hasOwn(solvers, kind)) throw new Error('No solver for this puzzle.');
    let [order, solve] = solvers[kind];
    if (kind === 'skewb' && (layers === 3 || layers === 7)) {
      order = layers;
      const { solveDaYanSkewb } = await import('./dayan-skewb-solver.mjs?v=2');
      solve = (puzzle, state) => solveDaYanSkewb(puzzle, state, status => postMessage({ status }));
    }
    if (kind === 'tuttminx' && layers > 2) {
      if (!Number.isInteger(layers) || layers > 5) throw new Error('Tuttminx solving supports sizes 2 through 5.');
      order = layers;
      ({ solveHigherTutt: solve } = await import('./tutt-higher-solver.mjs?v=2'));
    }
    if (kind === 'redi' && layers > 3) {
      order = layers;
      ({ solveHigherRedi: solve } = await import('./tutt-higher-solver.mjs?v=2'));
    }
    const puzzle = spatialPuzzle(kind, order);
    if (shape) puzzle.restore(shape);
    const alignment = kind === 'dodecacopter' ? alignDodeca(puzzle) : [];
    const moves = solve(puzzle, shape ? puzzle.state : state)
      .map(({ turn, direction }) => ({ index: puzzle.moves.indexOf(turn), direction }));
    postMessage({ moves: [...alignment, ...moves] });
  } catch (error) {
    postMessage({ error: error.message });
  }
};
