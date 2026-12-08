import { traceCubeWeightedPlan } from './full-solver.mjs?v=ccm-1';
import { PackedTurns, maxPackedSize } from './packed-turns.mjs';
import { createWeightedPlanCompactor } from './weighted-turns.mjs?v=ccm-1';
import { createCenterScheduler } from './ccm-scheduler.mjs?v=ccm-1';

const sliceCount = move => (move.endLayer ?? move.layer) - move.layer + 1;
const verifiedGoal = cube => cube.isSolved() && new Set(cube.faces.map(face => face[0])).size === 6;

export function solveCubeCombinedCenters(source, report = () => {}) {
  const { size } = source;
  if (size < 4 || size > maxPackedSize) throw new RangeError('Combined center moves needs at least four layers and packed-move support.');
  if (source.isSolved() && !verifiedGoal(source)) throw new Error('CCM requires six distinct solved colors.');
  const optimized = createWeightedPlanCompactor(size);
  const baseline = createWeightedPlanCompactor(size);
  const scheduler = createCenterScheduler(size, optimized.push);
  let centersFinished = false;
  const finishCenters = () => {
    if (!centersFinished) {
      scheduler.finish();
      centersFinished = true;
    }
  };
  traceCubeWeightedPlan(source, (phase, fraction) => {
    if (phase === 'edges') finishCenters();
    report(phase, fraction);
  }, op => {
    for (const move of op.word) baseline.push(move);
    scheduler.push(op);
  }, move => {
    baseline.push(move);
    optimized.push(move);
  });
  finishCenters();

  let baselineCost = 0;
  baseline.finish({ append(move) { baselineCost += sliceCount(move); } });
  let optimizedCost = 0;
  const packed = new PackedTurns();
  optimized.finish({ append(move) {
    optimizedCost += sliceCount(move);
    packed.append(move);
  } });
  if (optimizedCost > baselineCost) throw new Error('CCM exceeded the original normalized turn count.');

  // Recheck the actual packed candidate independently; the constructive
  // planner verified the unscheduled path, not this compressed replay.
  const replay = source.clone();
  report('ccm-replay', 0);
  let completed = 0;
  for (const move of packed) {
    replay.apply(move);
    if ((++completed & 4095) === 0) report('ccm-replay', completed / packed.length);
  }
  if (!verifiedGoal(replay)) throw new Error('Combined center moves failed verified physical replay.');
  report('ccm-replay', 1);
  return packed;
}
