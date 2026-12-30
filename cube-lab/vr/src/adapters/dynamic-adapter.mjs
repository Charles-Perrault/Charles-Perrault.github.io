import { createDynamicSimulator } from '/cube-lab/dynamic-ports/src/dynamic-simulator.mjs';
import { bandagePorts } from '/cube-lab/dynamic-ports/src/bandage-ports.mjs';
import { canSolveBandage } from '/cube-lab/dynamic-ports/src/bandaged-solver-scope.mjs';
import { V3_VERIFIED_FINITE_POSE_IDS, V4_HOME_BLOCKED_COSET_IDS } from '/cube-lab/dynamic-ports/src/v4-solver-scope.mjs';
import { rcCatalogBySection } from '/cube-lab/dynamic-ports/src/rc-catalog-data.mjs';
import { includeAuditedRoute } from '/cube-lab/rc54-catalog-policy.mjs';
import { rc58Admitted } from '/cube-lab/rc58-novel-policy.mjs';
import { GUNNER_PORTS } from '/cube-lab/dynamic-ports/src/gunner-ports.mjs';
import { trajberPort } from '/cube-lab/dynamic-ports/src/trajber-port.mjs';
import { comboctahedronPort } from '/cube-lab/dynamic-ports/src/comboctahedron-port.mjs';
import { hexagramOctahedronPort } from '/cube-lab/dynamic-ports/src/hexagram-octahedron-port.mjs';
import { kCubePort } from '/cube-lab/dynamic-ports/src/k-cube-port.mjs';
import { lighthouseCubePort } from '/cube-lab/dynamic-ports/src/lighthouse-cube-port.mjs';
import { meltyDPort } from '/cube-lab/dynamic-ports/src/melty-d-port.mjs';
import { mystruncatedCubePort } from '/cube-lab/dynamic-ports/src/mystruncated-cube-port.mjs';
import { stickeredTripodPort } from '/cube-lab/dynamic-ports/src/stickered-tripod-port.mjs';
import { triamondPort } from '/cube-lab/dynamic-ports/src/triamond-port.mjs';
import { pyraminxWithHexagonsPort } from '/cube-lab/dynamic-ports/src/pyraminx-with-hexagons-port.mjs';
import { spikyDinoPort } from '/cube-lab/dynamic-ports/src/spiky-dino-port.mjs';
import { quadstarPort } from '/cube-lab/dynamic-ports/src/quadstar-port.mjs';
import { tetragramPort } from '/cube-lab/dynamic-ports/src/tetragram-port.mjs';
import { octicPort } from '/cube-lab/dynamic-ports/src/octic-port.mjs';
import { rotocrystalPort } from '/cube-lab/dynamic-ports/src/rotocrystal-port.mjs';
import { pebbleZockPort } from '/cube-lab/dynamic-ports/src/pebble-zock-port.mjs';
import { pentanglePort } from '/cube-lab/dynamic-ports/src/pentangle-port.mjs';
import { ufoFtoPort } from '/cube-lab/dynamic-ports/src/ufo-fto-port.mjs';
import { tetrasectPort } from '/cube-lab/dynamic-ports/src/tetrasect-port.mjs';
import { voidPentagonalPrismPort } from '/cube-lab/dynamic-ports/src/void-pentagonal-prism-port.mjs';
import { triaxePort } from '/cube-lab/dynamic-ports/src/triaxe-port.mjs';
import { qboidPort } from '/cube-lab/dynamic-ports/src/qboid-1x2x3-port.mjs';
import { tetragonPort } from '/cube-lab/dynamic-ports/src/tetragon-port.mjs';
import { mysticPuzzle5Port } from '/cube-lab/dynamic-ports/src/mystic-puzzle-5-port.mjs';
import { voidCuboctahedronPort } from '/cube-lab/dynamic-ports/src/void-cuboctahedron-port.mjs';
import { voidMastermorphixPort } from '/cube-lab/dynamic-ports/src/void-mastermorphix-port.mjs';
import { sloppyCubePort } from '/cube-lab/dynamic-ports/src/sloppy-cube-port.mjs';
import { scaliumPort } from '/cube-lab/dynamic-ports/src/scalium-port.mjs';
import { octoloid1Port } from '/cube-lab/dynamic-ports/src/octoloid-1-port.mjs';
import { octoloidVariants } from '/cube-lab/dynamic-ports/src/octoloid-variants.mjs';
import { RC58_NEW_PORTS } from '/cube-lab/dynamic-ports/src/rc58-new-ports.mjs';
import { RC67_OVERLAY_PORTS } from '/cube-lab/dynamic-ports/src/rc67-overlay-ports.mjs';
import { RC68_STAGE21_STAGE3_OVERLAY_PORTS } from '/cube-lab/dynamic-ports/src/rc68-stage21-stage3-overlay-ports.mjs';
import { RC69_V8_VERIFIED_OVERLAY_PORTS } from '/cube-lab/dynamic-ports/src/rc69-v8-verified-overlay-ports.mjs';
import { RC70_V8_B0C_OVERLAY_PORTS } from '/cube-lab/dynamic-ports/src/rc70-v8-b0c-overlay-ports.mjs';
import { wrapPi, transformPointMat4, transformDirMat4, unit3 } from '/cube-lab/dynamic-ports/src/math3d.mjs';
import { vCross, vDot, vNorm, vScale, vSub, hexToRgb } from '../math3d.mjs';

const DEFAULT_COLORS = [
  '#e94549', '#f08e39', '#4882d8', '#42ad68',
  '#e9d24c', '#f5f1e7', '#9058ce', '#ed85b7',
  '#3ec5c0', '#b5d64a', '#e8788a', '#7c8ba1',
];
const BODY_COLOR = [0.1, 0.11, 0.14];

// Bounded LRU cache for lazy-loaded RC1..RC53 wave bundles
const MAX_CACHED_WAVES = 2;
const waveCache = new Map();
async function loadRcWave(waveName) {
  if (waveCache.has(waveName)) {
    const hit = waveCache.get(waveName);
    waveCache.delete(waveName);
    waveCache.set(waveName, hit);
    return hit;
  }
  const m = /^RC-(\d+)$/.exec(waveName);
  if (!m) throw new Error(`Unknown RC wave: ${waveName}`);
  const num = m[1];
  const mod = await import(`/cube-lab/dynamic-ports/src/rc${num}-ports.mjs`);
  const list = mod[`RC${num}_PORTS`];
  if (!Array.isArray(list)) throw new Error(`RC wave ${waveName} did not export an array.`);
  while (waveCache.size >= MAX_CACHED_WAVES) {
    const oldestKey = waveCache.keys().next().value;
    waveCache.delete(oldestKey);
  }
  waveCache.set(waveName, list);
  return list;
}

let _fullDynamicRouteIndex = null;
let _fullDynamicRouteMap = null;

export function getAllDynamicRoutes() {
  if (_fullDynamicRouteIndex) return _fullDynamicRouteIndex;

  const allBandage = bandagePorts();
  const legacySolveIds = new Set(allBandage.filter(canSolveBandage).map((e) => e.id));

  const solverScopeOf = (id) => {
    if (legacySolveIds.has(id)) return 'legacy-bandaged3';
    if (V3_VERIFIED_FINITE_POSE_IDS.has(id)) return 'v3-finite-pose';
    if (V4_HOME_BLOCKED_COSET_IDS.has(id)) return 'v4-home-blocked-coset';
    return 'simulator-only';
  };

  const isVisible = (e) =>
    e.family === 'pCubes source'
      ? rc58Admitted.has(e.id)
      : includeAuditedRoute('dynamic-ports/?puzzle=' + e.id);

  const rcStubEntries = [];
  const rcSectionById = new Map();
  for (const [section, items] of Object.entries(rcCatalogBySection)) {
    for (const [id, name, desc, _aliases, _shard, _zipPath, wave] of items) {
      rcSectionById.set(id, section);
      rcStubEntries.push({
        id,
        name,
        title: name,
        section,
        family: desc.match(/piece (.+?) twisty puzzle\./)?.[1] || section,
        rcWave: wave,
        spec: null,
      });
    }
  }

  const overlayEntries = [
    ...RC67_OVERLAY_PORTS,
    ...RC68_STAGE21_STAGE3_OVERLAY_PORTS,
    ...RC69_V8_VERIFIED_OVERLAY_PORTS,
    ...RC70_V8_B0C_OVERLAY_PORTS,
  ];
  const overlayIds = new Set(overlayEntries.map((e) => e.id));

  const rawAll = [
    ...GUNNER_PORTS,
    trajberPort, comboctahedronPort, hexagramOctahedronPort, kCubePort, lighthouseCubePort,
    meltyDPort, mystruncatedCubePort, stickeredTripodPort, triamondPort, pyraminxWithHexagonsPort,
    spikyDinoPort, quadstarPort, tetragramPort, octicPort, rotocrystalPort, pebbleZockPort,
    pentanglePort, ufoFtoPort, tetrasectPort, voidPentagonalPrismPort, triaxePort, qboidPort,
    tetragonPort, mysticPuzzle5Port, voidCuboctahedronPort, voidMastermorphixPort, sloppyCubePort,
    scaliumPort, octoloid1Port, ...octoloidVariants, ...allBandage,
    ...rcStubEntries,
    ...RC58_NEW_PORTS,
  ]
    .filter((e) => e?.id && !overlayIds.has(e.id))
    .concat(overlayEntries);

  const byId = new Map();
  for (const e of rawAll) {
    if (!e?.id || !isVisible(e)) continue;
    if (byId.has(e.id)) continue;
    const scopeMode = solverScopeOf(e.id);
    const sec = e.section || rcSectionById.get(e.id) || (legacySolveIds.has(e.id) ? 'Bandaged' : (e.family === 'pCubes source' ? 'pCubes Source' : 'Featured & Overlays'));
    byId.set(e.id, {
      id: e.id,
      title: e.title || e.name || e.id,
      section: sec,
      family: `Dynamic · ${sec}`,
      scopeMode,
      solverSupported: scopeMode !== 'simulator-only',
      wave: e.rcWave || null,
      entry: e.spec || e.url ? e : null,
    });
  }

  _fullDynamicRouteMap = byId;
  _fullDynamicRouteIndex = Array.from(byId.values());
  return _fullDynamicRouteIndex;
}

export function getLiveDynamicSolverRoutes() {
  return getAllDynamicRoutes().filter((r) => r.solverSupported);
}

async function resolveRawSpec(routeMeta) {
  if (routeMeta.entry?.spec) return routeMeta.entry.spec;
  if (routeMeta.wave) {
    const waveList = await loadRcWave(routeMeta.wave);
    const found = waveList.find((e) => e.id === routeMeta.id || e.slug === routeMeta.id);
    if (found?.spec) return found.spec;
  }
  if (routeMeta.entry?.url) {
    const res = await fetch(routeMeta.entry.url);
    if (res.ok) return await res.json();
  }
  throw new Error(`Could not lazily resolve rawSpec for dynamic route '${routeMeta.id}'.`);
}

function requestUnifiedV4WorkerSolve(id, snapshot, rawSpec) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('/cube-lab/dynamic-ports/src/bandaged-solve-worker.mjs?v=rc72-unified-v4', { type: 'module' });
    const finish = (cb) => (val) => {
      clearTimeout(timer);
      worker.terminate();
      cb(val);
    };
    const fail = finish(reject);
    const timer = setTimeout(() => fail(new Error('State-only solver budget (30s) exhausted')), 30000);
    worker.onmessage = finish((ev) => resolve(ev.data));
    worker.onerror = (err) => fail(new Error(err?.message || 'Worker error'));
    worker.onmessageerror = () => fail(new Error('Worker message deserialization error'));
    const payload = rawSpec !== undefined ? { id, snapshot, rawSpec } : { id, snapshot };
    worker.postMessage(payload);
  });
}

function resolveLegalReplayMove(sim, move) {
  const wantW = wrapPi(move.angle);
  const bm = sim.moves.find((m) => m.axisNo === move.axisNo && m.layer === move.layer);
  if (bm) {
    const opt = sim.options(bm).find((c) => Math.abs(wrapPi(c.angle - wantW)) < 1e-4);
    if (opt) return opt;
  }
  return (
    sim.legalMoves().find(
      (m) => m.axisNo === move.axisNo && m.layer === move.layer && Math.abs(wrapPi(m.angle - wantW)) < 1e-4,
    ) ?? null
  );
}

function computeBoundingRadius(sim) {
  let maxR = 0.1;
  for (const part of sim.parts) {
    if (!part.visible) continue;
    for (const v of part.vertices || []) {
      const r = Math.hypot(v[0], v[1], v[2]);
      if (r > maxR) maxR = r;
    }
  }
  return maxR;
}

export async function createDynamicAdapter(routeId) {
  getAllDynamicRoutes();
  const meta = _fullDynamicRouteMap.get(routeId);
  if (!meta) throw new Error(`Dynamic route '${routeId}' was not found in the RC72 selectable catalog.`);

  const rawSpec = await resolveRawSpec(meta);
  const sim = createDynamicSimulator(rawSpec);
  const radius = computeBoundingRadius(sim);
  const scaleToUnit = 1 / radius;
  let moveCount = 0;

  const colorOf = (idx) => {
    const c = sim.palette?.[idx] ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
    return hexToRgb(c);
  };

  const formatMove = (move) => {
    const deg = Math.round(((move.angle ?? 0) * 180) / Math.PI);
    return `A${move.axisNo + 1}·L${move.layer + 1} (${deg > 0 ? '+' : ''}${deg}°)`;
  };

  return {
    id: meta.id,
    title: meta.title,
    family: meta.family,
    engineName: 'dynamic-simulator.mjs',
    solverSupported: meta.solverSupported,
    solverContract: meta.solverSupported
      ? `Verified RC72 State-Only Worker (${meta.scopeMode}, 81 live routes)`
      : 'Simulator only — no verified solver (honest status, zero fake solvers)',
    scopeMode: meta.scopeMode,
    radius,
    isSolved: () => sim.isSolved(),
    getMoveCount: () => moveCount,
    getAvailableMoves() {
      return sim.legalMoves().slice(0, 64).map((m) => ({
        label: `${m.name || `Axis ${m.axisNo + 1} L${m.layer + 1}`} (${Math.round((m.angle * 180) / Math.PI)}°)`,
        move: { axisNo: m.axisNo, layer: m.layer, layers: m.layers, angle: m.angle, name: m.name },
      }));
    },
    reset() {
      sim.reset();
      moveCount = 0;
    },
    applyMove(move) {
      const legal = resolveLegalReplayMove(sim, move) || move;
      sim.turn(legal, 1);
      moveCount++;
    },
    invertMove(move) {
      return { ...move, angle: -move.angle };
    },
    formatMove,
    getDefaultDemoMove() {
      const legal = sim.legalMoves();
      return legal[0] || null;
    },
    scramble(count = 12) {
      const saved = sim.snapshot();
      const moves = [];
      let lastAxis = -1;
      for (let i = 0; i < count; i++) {
        const legal = sim.legalMoves();
        if (!legal.length) break;
        const pool = legal.filter((m) => m.axisNo !== lastAxis);
        const pickFrom = pool.length ? pool : legal;
        const chosen = pickFrom[Math.floor(Math.random() * pickFrom.length)];
        sim.turn(chosen, 1);
        moves.push({ axisNo: chosen.axisNo, layer: chosen.layer, layers: chosen.layers, angle: chosen.angle, name: chosen.name });
        lastAxis = chosen.axisNo;
      }
      sim.restore(saved);
      return moves;
    },
    matchDrag(stickerId, _hitPos, hitNormal, dragDir) {
      const st = sim.stickers[stickerId];
      if (!st) return null;
      const n = vNorm(hitNormal);
      const tangent = vNorm(vSub(dragDir, vScale(n, vDot(dragDir, n))));
      if (Math.hypot(...tangent) < 1e-4) return null;
      const rotDir = vCross(n, tangent);
      let bestMove = null;
      let bestScore = 0;
      for (const mv of sim.legalMoves()) {
        const prep = sim.prepare(mv, 1);
        if (!prep || !prep.capture.has(st.part)) continue;
        const worldN = prep.normal;
        const align = vDot(rotDir, worldN) * (prep.angle >= 0 ? 1 : -1);
        if (align > bestScore) {
          bestScore = align;
          bestMove = { axisNo: prep.axisNo, layer: prep.layer, layers: prep.movingLayers, angle: prep.angle, name: mv.name };
        }
      }
      return bestScore > 0.2 ? bestMove : null;
    },
    getRenderData(activeTurn) {
      const faces = [];
      let activeCapture = null;
      let activeTurnRotation = null;

      if (activeTurn) {
        const legal = resolveLegalReplayMove(sim, activeTurn.move);
        if (legal) {
          activeCapture = legal.capture;
          activeTurnRotation = {
            axis: legal.normal,
            base: legal.base,
            angle: legal.angle * activeTurn.progress,
          };
        }
      }

      for (let pIdx = 0; pIdx < sim.parts.length; pIdx++) {
        const part = sim.parts[pIdx];
        if (!part.visible) continue;
        const pose = sim.poseFor({ part: pIdx });
        const inActive = Boolean(activeCapture && activeCapture.has(pIdx));

        for (const f of part.faces) {
          if (f.color >= 0) continue;
          const poly = f.polygon.map((pt) => transformPointMat4(pose, pt));
          const normal = unit3(transformDirMat4(pose, f.normal || [0, 1, 0]));
          faces.push({
            polygon: poly,
            normal,
            color: BODY_COLOR,
            isSticker: false,
            stickerId: -1,
            inActiveTurn: inActive,
          });
        }
      }

      for (const st of sim.stickers) {
        const pose = sim.poseFor(st);
        const poly = st.polygon.map((pt) => transformPointMat4(pose, pt));
        const normal = unit3(transformDirMat4(pose, st.normal));
        const inActive = Boolean(activeCapture && activeCapture.has(st.part));
        faces.push({
          polygon: poly,
          normal,
          color: colorOf(sim.state[st.id]),
          isSticker: true,
          stickerId: st.id,
          inActiveTurn: inActive,
        });
      }

      return { faces, activeTurnRotation, scaleToUnit };
    },
    async solve() {
      if (!meta.solverSupported) {
        throw new Error(`Solver unsupported for simulator-only route '${meta.id}'.`);
      }
      if (sim.isSolved()) return { moves: [], backend: 'already-solved' };
      const snapshot = {
        framePose: Array.from(sim.getFramePose()),
        partPoses: sim.getPartPoses().map((p) => Array.from(p)),
      };
      const isLegacy = meta.scopeMode === 'legacy-bandaged3';
      const solData = await requestUnifiedV4WorkerSolve(meta.id, snapshot, isLegacy ? undefined : rawSpec);
      if (!solData || solData.ok === false || solData.error) {
        throw new Error(solData?.error || 'Unified V4 state-only solver worker returned an error.');
      }
      const moves = solData.moves || [];
      if (!moves.length) {
        throw new Error('No verified state-only solution returned for this state.');
      }
      return {
        moves,
        backend: `bandaged-solve-worker.mjs (${solData.mode || meta.scopeMode})`,
      };
    },
  };
}
