import { Cube } from './cube.mjs?v=14';
import { maxPackedSize, PackedTurns, unpackTurns } from './packed-turns.mjs';
import { brobdicubeInput } from './brobdicube-input.mjs';
import { solveEdges } from './edge-solver.mjs?v=15';
import { orientWhitePlanningCube, solveAllCenters, solveWhiteBlocks, solveWhiteCenter, solveYellowCenter } from './solver.mjs?v=15';

const solvers = {
  fast: async (cube, report, candidates, emit) => (await import('./full-solver.mjs?v=15')).solveCubeFast(cube, report, candidates, emit),
  full: async (cube, report, candidates, emit) => (await import('./full-solver.mjs?v=15')).solveCube(cube, report, candidates, emit),
  edges: solveEdges,
  all: solveAllCenters,
  yellow: solveYellowCenter,
  blocks: solveWhiteBlocks,
  white: solveWhiteCenter,
};

async function shortCubePlan(cube, center, report, publishBest) {
  const { size } = cube;
  if (cube.isSolved()) return { moves: [] };
  if (size <= 3) {
    const { solveSmallCube } = await import('./small-cube-solver.mjs?v=19');
    return { moves: await solveSmallCube(cube, report), backend: size === 2 ? 'optimal search' : '3×3 search' };
  }

  const { findDirectSolution } = await import('./direct-cube-search.mjs?v=18');
  const { compactSmallTurns } = await import('./compact-small-turns.mjs?v=18');
  const verified = (moves, backend) => {
    const compact = compactSmallTurns(moves, size);
    const selected = compact.length < moves.length ? compact : moves;
    const replay = cube.clone();
    for (const move of selected) replay.apply(move);
    return replay.isSolved() ? { moves: selected, backend } : null;
  };
  report('direct-search', null);
  // In 4×4 and larger cubes this search counts a single slice, including a half turn, as one move.
  const direct = findDirectSolution(cube);
  if (direct) {
    const result = verified(direct, 'direct slice search');
    if (result) return result;
  }

  try {
    const fast = center === 'fast';
    let moves, backend;
    if (size === 4) {
      const { solveFour } = await import('./four-solver.mjs?v=18');
      moves = await solveFour(cube, report, { thorough: !fast });
      backend = '4×4 search';
    } else {
      const { solveMediumCube } = await import('./medium-cube-search.mjs?v=20');
      moves = await solveMediumCube(cube, report, {
        compact: compactSmallTurns,
        onBest: publishBest,
      });
      backend = 'Gullicube';
    }
    const result = verified(moves, backend);
    if (result) return result;
  } catch (error) {
    console.warn(`Specialized ${size}×${size} solver unavailable`, error);
  }
  report('fallback', 0);
}

async function searchCuda(cube) {
  try {
    const response = await fetch('/_cuda/white-blocks', {
      method: 'POST',
      headers: { 'X-Cube-Size': String(cube.size) },
      body: new Blob([cube.orientations, ...cube.faces]),
      signal: AbortSignal.timeout(30000),
    });
    if (response.ok) return await response.json();
  } catch {
    // The browser solver can run independently of the optional CUDA service.
  }
}

async function verifyStream(response, cube, report, publish) {
  const replay = cube.clone();
  let pending = new Uint8Array(0);
  let started = false;
  let checked = 0;
  const reader = response.body.getReader();
  report('verify', null);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const bytes = new Uint8Array(pending.length + value.length);
      bytes.set(pending);
      bytes.set(value, pending.length);
      let start = 0;
      if (!started) {
        if (bytes.length < 4) {
          pending = bytes;
          continue;
        }
        if (new DataView(bytes.buffer).getUint32(0, true) !== 0x31504c43) return false;
        started = true;
        start = 4;
      }
      // Keep the raw count and the completion marker out of the move queue.
      const end = Math.max(start, bytes.length - bytes.length % 4 - 8);
      pending = bytes.slice(end);
      if (end === start) continue;
      const batch = new Uint32Array(bytes.buffer, start, (end - start) / 4);
      for (const move of unpackTurns(batch)) replay.apply(move);
      checked += batch.length;
      publish(batch);
    }
    if (!started || pending.length !== 8) return false;
    const footer = new DataView(pending.buffer);
    return footer.getUint32(4, true) === 0x31444e45 && footer.getUint32(0, true) >= checked && replay.isSolved();
  } finally {
    await reader.cancel();
  }
}

async function nativePlan(cube, history, report, publish) {
  if (!history?.length || cube.size < 4 || cube.size > 2048) return;
  const input = brobdicubeInput(history, cube.size);
  if (!input) return;
  try {
    report('brobdicube', 0);
    const request = {
      method: 'POST',
      headers: { 'X-Cube-Size': String(cube.size) },
      body: input,
      signal: AbortSignal.timeout(305000),
    };
    let response = await fetch('/_brobdicube/solve', {
      ...request,
      headers: { ...request.headers, 'X-CubeLab-Stream': '1' },
    });
    if (response.status === 409) response = await fetch('/_brobdicube/solve', request);
    if (!response.ok) return;
    if (response.headers.get('Content-Type') === 'application/x-cubelab-turns') {
      return await verifyStream(response, cube, report, publish);
    }
    const packed = new Uint32Array(await response.arrayBuffer());
    report('verify', 0);
    const replay = cube.clone();
    let checked = 0;
    for (const move of unpackTurns(packed)) {
      replay.apply(move);
      if (++checked % 16384 === 0) report('verify', checked / packed.length);
    }
    if (replay.isSolved()) return packed;
  } catch {
    // The exact browser solver is available when the local backend cannot finish.
  }
}

self.onmessage = async ({ data: { size, faces, orientations, center, cuda, brobdicube, history, picture, efficient } }) => {
  const picturedGoalReached = Symbol();
  try {
    const cube = new Cube(size, faces, orientations);
    if (center === 'ccm') {
      if (picture || size < 4 || size > maxPackedSize) throw new RangeError('Combined center moves needs a color cube with at least four layers and packed-move support.');
      let lastPhase, lastTime = -Infinity;
      const report = (phase, fraction) => {
        const now = performance.now();
        if (phase === lastPhase && now - lastTime < 250 && fraction !== 1) return;
        lastPhase = phase; lastTime = now;
        self.postMessage({ progress: { phase, fraction } });
      };
      let packed, backend = 'Combined center moves (CCM)';
      try {
        const { solveCubeCombinedCenters } = await import('./ccm-solver.mjs?v=ccm-1');
        packed = solveCubeCombinedCenters(cube.clone(), report).view();
        if (!(packed instanceof Uint32Array)) throw new Error('Invalid CCM solution buffer.');
      } catch {
        backend = 'Weighted centers (CCM fallback)';
        report('ccm-fallback', null);
        try {
          const { solveCubeWeighted } = await import('./full-solver.mjs?v=weighted-1');
          const { compactWeightedPlan } = await import('./weighted-turns.mjs');
          const sequence = compactWeightedPlan(solveCubeWeighted(cube), size, new PackedTurns());
          const replay = cube.clone();
          for (const move of sequence) replay.apply(move);
          if (!replay.isSolved() || new Set(replay.faces.map(face => face[0])).size !== 6)
            throw new Error('Weighted replay did not solve the cube.');
          packed = sequence.view();
        } catch {
          throw new Error('Could not verify a combined center moves solution. Try Solve Cube.');
        }
      }
      self.postMessage({ packed, backend }, [packed.buffer]);
      return;
    }
    // Keep this message kind for old open tabs; only CCM is shown in the new UI.
    if (center === 'weighted') {
      if (picture || size < 4 || size > maxPackedSize) throw new RangeError('Weighted centers needs a color cube with at least four layers and packed-move support.');
      const { solveCubeWeighted, solveCubeFast } = await import('./full-solver.mjs?v=weighted-1');
      const { compactWeightedPlan } = await import('./weighted-turns.mjs');
      let lastPhase, lastTime = -Infinity;
      const report = (phase, fraction) => {
        const now = performance.now();
        if (phase === lastPhase && now - lastTime < 250) return;
        lastPhase = phase; lastTime = now;
        self.postMessage({ progress: { phase, fraction } });
      };
      const verify = moves => {
        const sequence = compactWeightedPlan(moves, size, new PackedTurns());
        const replay = cube.clone();
        for (const move of sequence) replay.apply(move);
        if (!replay.isSolved() || new Set(replay.faces.map(face => face[0])).size !== 6)
          throw new Error('Weighted center replay did not solve the cube.');
        return sequence;
      };
      let sequence, backend = 'Weighted centers';
      try {
        const moves = solveCubeWeighted(cube, report);
        report('weighted-verify', null);
        sequence = verify(moves);
      } catch {
        backend = 'standard browser solver (weighted fallback)';
        report('weighted-fallback', null);
        sequence = verify(solveCubeFast(cube));
      }
      const packed = sequence.view();
      self.postMessage({ packed, backend }, [packed.buffer]);
      return;
    }
    let imageState, pictureSolved;
    if (picture) {
      const { PictureState } = await import('./cube-display.mjs?v=2');
      imageState = new PictureState(size, picture);
      const { isPictureSolved } = await import('./picture-equivalence.mjs');
      pictureSolved = () => isPictureSolved(imageState, picture.groups);
      if (pictureSolved()) { self.postMessage({ moves: [] }); return; }
    }
    const solve = solvers[center];
    const sendsArrayStages = center === 'blind' && size <= 32 && !efficient;
    const compact = size <= maxPackedSize && !sendsArrayStages;
    let pending = compact ? new PackedTurns() : [];
    let streamedMoves = false;
    const flush = () => {
      if (!pending.length) return;
      if (compact) {
        const batch = pending.view();
        self.postMessage({ batch, backend: '' }, [batch.buffer]);
      } else self.postMessage({ movesBatch: pending });
      streamedMoves = true;
      pending = compact ? new PackedTurns() : [];
    };
    const batchSize = center === 'blind' && size > 32 ? 2048 : 128;
    const emitRaw = move => {
      pending.push(move);
      if (pending.length >= batchSize) flush();
    };
    const fastVisualGoal = imageState && size <= 12 && (center === 'full' || center === 'fast') &&
      picture.groups && new Set(picture.groups).size < 6;
    const emit = move => {
      imageState?.apply(move);
      emitRaw(move);
      // A canonical color solution can pass through an earlier pictured
      // solution. Do not undo a valid visual goal merely to repair hidden IDs.
      if (fastVisualGoal && pictureSolved()) {
        flush();
        self.postMessage({ streamEnd: true });
        throw picturedGoalReached;
      }
    };
    let lastPhase;
    let lastReport = -Infinity;
    const report = (phase, fraction) => {
      const now = performance.now();
      if (phase === lastPhase && now - lastReport < 250) return;
      flush();
      lastPhase = phase;
      lastReport = now;
      self.postMessage({ progress: { phase, fraction } });
    };
    const finish = async () => {
      if (imageState && !pictureSolved()) {
        report('picture', null);
        const { finishPicture } = await import('./picture-solver.mjs?v=2');
        finishPicture(imageState, emitRaw, picture.groups);
      }
      flush();
      self.postMessage(streamedMoves ? { streamEnd: true } : { moves: [] });
    };
    if (fastVisualGoal && size >= 4) {
      const { planPictureCenterFinish } = await import('./picture-center-finish.mjs');
      const centerPlan = planPictureCenterFinish(imageState, picture.groups);
      if (centerPlan) {
        for (const move of centerPlan) emitRaw(move);
        flush();
        self.postMessage(streamedMoves ? { streamEnd: true } : { moves: [] });
        return;
      }
    }
    if (efficient && !imageState && size >= 4 && size <= maxPackedSize) {
      const { planByOrbit } = await import('./orbit-planner.mjs?v=turbo-1');
      const batchWords = 2 * 8192;
      let words = new Uint32Array(batchWords), used = 0, count = 0;
      let templates = [];
      const sent = new Uint8Array(5 * 576);
      const sendShots = () => {
        if (!used) return;
        const batch = words.subarray(0, used);
        self.postMessage({ orbitBatch: { words: batch, templates } }, [batch.buffer]);
        streamedMoves = true;
        words = new Uint32Array(batchWords);
        used = 0;
        count = 0;
        templates = [];
      };
      const writeShot = (kind, row, col, a, b, template, addresses) => {
        const id = kind * 576 + a * 24 + b;
        if (!sent[id]) {
          sent[id] = 1;
          templates.push([id, template, addresses]);
        }
        words[used++] = row | (col << 16);
        count += template.length;
        words[used++] = id | (count << 12);
        if (used === words.length) sendShots();
      };
      const centerShot = (kind, row, col, a, b, template, slots) =>
        writeShot(kind, row, col, a, b, template, sent[kind * 576 + a * 24 + b] ? undefined : [slots[0], slots[a], slots[b]]);
      planByOrbit(cube, emitRaw, centerShot, (phase, fraction) => {
        // Start playback on the first nonempty set of moves.
        if (!streamedMoves || performance.now() - lastReport >= 250) sendShots();
        report(phase, fraction);
      }, writeShot);
      sendShots();
      await finish();
      return;
    }
    if (center === 'blind') {
      const { solveBlind } = await import('./blind-solver.mjs?v=26');
      let nextMemo = -Infinity;
      solveBlind(cube, ({ name, memo, moves }) => {
        if (sendsArrayStages) {
          if (imageState) for (const move of moves) imageState.apply(move);
          self.postMessage({ blindStage: name, memo, movesBatch: moves });
          streamedMoves = true;
          return;
        }
        for (const move of moves) emit(move);
        const now = performance.now();
        if (!efficient && now >= nextMemo) {
          flush();
          self.postMessage({ blindStage: name, memo });
          nextMemo = now + 250;
        }
      }, { collect: false });
      await finish();
      return;
    }
    if ((center === 'full' || center === 'fast') && size <= 7) {
      const result = await shortCubePlan(cube, center, report,
        imageState ? undefined : moves => self.postMessage({ bestSearch: moves }));
      if (result) {
        if (imageState) {
          for (const move of result.moves) emit(move);
          await finish();
        } else self.postMessage(result);
        return;
      }
    }
    if (center === 'fast' && brobdicube && !cube.isSolved()) {
      let streamed = false;
      const packed = await nativePlan(cube, history, report, (batch) => {
        streamed = true;
        if (imageState) for (const move of unpackTurns(batch)) imageState.apply(move);
        self.postMessage({ batch }, [batch.buffer]);
      });
      if (streamed) {
        if (packed === true) {
          streamedMoves = true;
          await finish();
        } else self.postMessage({ error: 'The solve stream ended early. Run Solve Cube to continue.' });
        return;
      }
      if (packed instanceof Uint32Array) {
        if (imageState) {
          for (const move of unpackTurns(packed)) imageState.apply(move);
          self.postMessage({ batch: packed, backend: 'Brobdicube' }, [packed.buffer]);
          streamedMoves = true;
          await finish();
        } else self.postMessage({ packed, backend: 'Brobdicube' }, [packed.buffer]);
        return;
      }
      report('fallback', 0);
    }
    if (cuda && center !== 'blocks' && center !== 'fast' && size >= 32 && size <= 2048) {
      const oriented = cube.clone();
      const orientation = orientWhitePlanningCube(oriented);
      if (!oriented.hasSolvedCenters([3])) {
        report('cuda', 0);
        const candidates = await searchCuda(oriented);
        if (Array.isArray(candidates)) {
          for (const move of orientation) emit(move);
          await solve(oriented, report, candidates, emit);
          await finish();
          return;
        }
      }
    }
    const moves = await solve(cube, report, undefined, emit);
    if (imageState) {
      await finish();
      return;
    }
    flush();
    if (streamedMoves) self.postMessage({ streamEnd: true });
    else if (moves instanceof PackedTurns) {
      const packed = moves.view();
      self.postMessage({ packed }, [packed.buffer]);
    } else self.postMessage({ moves });
  } catch (error) {
    if (error !== picturedGoalReached) self.postMessage({ error: error.message });
  }
};
