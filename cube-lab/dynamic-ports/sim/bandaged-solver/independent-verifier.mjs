import { createDynamicSimulator } from '../dynamic-simulator.mjs';


/**
 * Strip a simulator or snapshot down to pure geometric pose state ({ framePose, partPoses }).
 * Zero move history, zero undo stack, and zero accumulated layerAngles winding numbers.
 */
export function stripToStateOnlySnapshot(simOrSnapshot) {
  if (!simOrSnapshot || typeof simOrSnapshot !== 'object') {
    throw new TypeError('Expected simulator or state snapshot object.');
  }
  if ('history' in simOrSnapshot || 'sequence' in simOrSnapshot || 'scramble' in simOrSnapshot || 'undoStack' in simOrSnapshot) {
    throw new Error('Refusing input object containing scramble/move history fields.');
  }
  const framePose = typeof simOrSnapshot.getFramePose === 'function'
    ? Array.from(simOrSnapshot.getFramePose())
    : Array.from(simOrSnapshot.framePose);
  const partPoses = typeof simOrSnapshot.getPartPoses === 'function'
    ? simOrSnapshot.getPartPoses().map(p => Array.from(p))
    : simOrSnapshot.partPoses.map(p => Array.from(p));

  return Object.freeze({
    framePose: Object.freeze(framePose),
    partPoses: Object.freeze(partPoses.map(p => Object.freeze(p))),
  });
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t ^ (t >>> 14))) >>> 0) / 4294967296;
  };
}

function stdMulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generate a native scramble on an isolated simulator instance and return ONLY the stripped
 * geometric state snapshot (no move history exported).
 *
 * Supports:
 *  - mode 'nonbacktracking' (default): picks uniformly among distinct physical slice turns,
 *    avoiding consecutive turns of the exact same moving slice so every scramble step advances.
 *  - mode 'raw': picks uniformly from raw sim.legalMoves(), matching preview-app.mjs.
 */
export function generateNativeScrambledState(rawSpec, length, seed = 1, mode = 'nonbacktracking') {
  const spec = rawSpec.spec ?? rawSpec;
  const sim = createDynamicSimulator(spec);
  const rng = stdMulberry32(seed);
  let lastSliceKey = null;
  let actualSteps = 0;

  for (let i = 0; i < length; i++) {
    const rawLegal = sim.legalMoves();
    if (!rawLegal.length) break;

    if (mode === 'raw') {
      const pick = rawLegal[Math.floor(rng() * rawLegal.length)];
      sim.turn(pick, 1);
      actualSteps++;
      continue;
    }

    // Deduplicate physical moves by (axisNo, movingLayers mask, quarter-turn mod 4 in {1,2,3})
    const byKey = new Map();
    for (const m of rawLegal) {
      const q = ((Math.round(m.angle / (Math.PI / 2)) % 4) + 4) % 4;
      if (q === 0) continue;
      // Prefer minimal canonical angle in {-PI/2, +PI/2, +PI}
      const canonAngle = q === 1 ? Math.PI / 2 : q === 2 ? Math.PI : -Math.PI / 2;
      if (Math.abs(m.angle - canonAngle) > 1e-5) continue;
      const maskKey = `${m.axisNo}:${m.movingLayers.map(Number).join('')}`;
      const fullKey = `${maskKey}:${q}`;
      if (!byKey.has(fullKey)) byKey.set(fullKey, { move: m, maskKey });
    }
    const allChoices = [...byKey.values()];
    const nonRepeat = allChoices.filter(c => c.maskKey !== lastSliceKey);
    const pool = nonRepeat.length > 0 ? nonRepeat : allChoices;
    const chosen = pool[Math.floor(rng() * pool.length)];
    sim.turn(chosen.move, 1);
    lastSliceKey = chosen.maskKey;
    actualSteps++;
  }

  return {
    snapshot: stripToStateOnlySnapshot(sim),
    scrambleSteps: actualSteps,
    alreadySolved: sim.isSolved(),
  };
}

/**
 * Independently verify a candidate move sequence by replaying every turn legally on a
 * brand-new clean dynamic simulator initialized solely from the stripped pose snapshot.
 */
export function verifySolutionOnCleanSimulator(rawSpec, stateOnlySnapshot, solutionMoves) {
  const spec = rawSpec.spec ?? rawSpec;
  if (!Array.isArray(solutionMoves)) {
    return { valid: false, reason: 'solutionMoves is not an array', moveCount: -1 };
  }
  const stripped = stripToStateOnlySnapshot(stateOnlySnapshot);
  const cleanSim = createDynamicSimulator(spec);
  cleanSim.restore({
    state: cleanSim.home.slice(),
    framePose: stripped.framePose.slice(),
    partPoses: stripped.partPoses.map(p => p.slice()),
    layerAngles: cleanSim.axes.map(ax => new Float64Array(ax.layers.length)),
  });

  for (let step = 0; step < solutionMoves.length; step++) {
    const m = solutionMoves[step];
    if (!m || typeof m !== 'object') {
      return { valid: false, reason: `Invalid move object at step ${step}`, moveCount: solutionMoves.length };
    }
    const legals = cleanSim.legalMoves();
    const match = legals.find(l =>
      l.axisNo === m.axisNo &&
      l.layer === m.layer &&
      Math.abs(l.angle - m.angle) < 1e-5
    );
    if (!match) {
      return {
        valid: false,
        reason: `Illegal move at step ${step}: axis=${m.axisNo} layer=${m.layer} angle=${m.angle}`,
        moveCount: solutionMoves.length,
      };
    }
    cleanSim.turn(match, 1);
  }

  const solved = cleanSim.isSolved();
  return {
    valid: solved,
    reason: solved ? 'OK' : 'Final state is not solved',
    moveCount: solutionMoves.length,
    isJumbled: cleanSim.isJumbled(),
  };
}
