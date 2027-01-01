// Progressive, lazily-loaded RC72 dynamic puzzle adapter.
// Zero heavy static imports at module evaluation time — indexes & wave specs load on demand.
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

const DIRECT_PORT_MODULES = [
  ['/cube-lab/dynamic-ports/src/trajber-port.mjs', 'trajberPort'],
  ['/cube-lab/dynamic-ports/src/comboctahedron-port.mjs', 'comboctahedronPort'],
  ['/cube-lab/dynamic-ports/src/hexagram-octahedron-port.mjs', 'hexagramOctahedronPort'],
  ['/cube-lab/dynamic-ports/src/k-cube-port.mjs', 'kCubePort'],
  ['/cube-lab/dynamic-ports/src/lighthouse-cube-port.mjs', 'lighthouseCubePort'],
  ['/cube-lab/dynamic-ports/src/melty-d-port.mjs', 'meltyDPort'],
  ['/cube-lab/dynamic-ports/src/mystruncated-cube-port.mjs', 'mystruncatedCubePort'],
  ['/cube-lab/dynamic-ports/src/stickered-tripod-port.mjs', 'stickeredTripodPort'],
  ['/cube-lab/dynamic-ports/src/triamond-port.mjs', 'triamondPort'],
  ['/cube-lab/dynamic-ports/src/pyraminx-with-hexagons-port.mjs', 'pyraminxWithHexagonsPort'],
  ['/cube-lab/dynamic-ports/src/spiky-dino-port.mjs', 'spikyDinoPort'],
  ['/cube-lab/dynamic-ports/src/quadstar-port.mjs', 'quadstarPort'],
  ['/cube-lab/dynamic-ports/src/tetragram-port.mjs', 'tetragramPort'],
  ['/cube-lab/dynamic-ports/src/octic-port.mjs', 'octicPort'],
  ['/cube-lab/dynamic-ports/src/rotocrystal-port.mjs', 'rotocrystalPort'],
  ['/cube-lab/dynamic-ports/src/pebble-zock-port.mjs', 'pebbleZockPort'],
  ['/cube-lab/dynamic-ports/src/pentangle-port.mjs', 'pentanglePort'],
  ['/cube-lab/dynamic-ports/src/ufo-fto-port.mjs', 'ufoFtoPort'],
  ['/cube-lab/dynamic-ports/src/tetrasect-port.mjs', 'tetrasectPort'],
  ['/cube-lab/dynamic-ports/src/void-pentagonal-prism-port.mjs', 'voidPentagonalPrismPort'],
  ['/cube-lab/dynamic-ports/src/triaxe-port.mjs', 'triaxePort'],
  ['/cube-lab/dynamic-ports/src/qboid-1x2x3-port.mjs', 'qboidPort'],
  ['/cube-lab/dynamic-ports/src/tetragon-port.mjs', 'tetragonPort'],
  ['/cube-lab/dynamic-ports/src/mystic-puzzle-5-port.mjs', 'mysticPuzzle5Port'],
  ['/cube-lab/dynamic-ports/src/void-cuboctahedron-port.mjs', 'voidCuboctahedronPort'],
  ['/cube-lab/dynamic-ports/src/void-mastermorphix-port.mjs', 'voidMastermorphixPort'],
  ['/cube-lab/dynamic-ports/src/sloppy-cube-port.mjs', 'sloppyCubePort'],
  ['/cube-lab/dynamic-ports/src/scalium-port.mjs', 'scaliumPort'],
  ['/cube-lab/dynamic-ports/src/octoloid-1-port.mjs', 'octoloid1Port'],
];

const OVERLAY_PORT_MODULES = [
  ['/cube-lab/dynamic-ports/src/rc67-overlay-ports.mjs', 'RC67_OVERLAY_PORTS'],
  ['/cube-lab/dynamic-ports/src/rc68-stage21-stage3-overlay-ports.mjs', 'RC68_STAGE21_STAGE3_OVERLAY_PORTS'],
  ['/cube-lab/dynamic-ports/src/rc69-v8-verified-overlay-ports.mjs', 'RC69_V8_VERIFIED_OVERLAY_PORTS'],
  ['/cube-lab/dynamic-ports/src/rc70-v8-b0c-overlay-ports.mjs', 'RC70_V8_B0C_OVERLAY_PORTS'],
];

let _fullDynamicRouteIndex = null;
let _fullDynamicRouteMap = null;
let _overlaySpecCache = null;
let _rc58SpecCache = null;

async function loadOverlaySpecs() {
  if (_overlaySpecCache) return _overlaySpecCache;
  const mods = await Promise.all(OVERLAY_PORT_MODULES.map(([u]) => import(u)));
  const map = new Map();
  mods.forEach((m, i) => {
    for (const e of (m[OVERLAY_PORT_MODULES[i][1]] || [])) {
      if (e?.id) map.set(e.id, e);
    }
  });
  _overlaySpecCache = map;
  return map;
}

async function loadRc58Specs() {
  if (_rc58SpecCache) return _rc58SpecCache;
  const mod = await import('/cube-lab/dynamic-ports/src/rc58-new-ports.mjs');
  const map = new Map();
  for (const e of (mod.RC58_NEW_PORTS || [])) {
    if (e?.id) map.set(e.id, e);
  }
  _rc58SpecCache = map;
  return map;
}

export async function ensureDynamicRoutes(onProgress = () => {}) {
  if (_fullDynamicRouteIndex) return _fullDynamicRouteIndex;

  onProgress('Loading RC72 catalog & solver scopes…');
  const [
    { bandagePorts },
    { canSolveBandage },
    { getV3SolverScopeMode },
    { rcCatalogBySection },
    { includeAuditedRoute },
    { rc58Admitted, rc58Catalog },
    { GUNNER_PORTS },
    { octoloidVariants },
    ...directMods
  ] = await Promise.all([
    import('/cube-lab/dynamic-ports/src/bandage-ports.mjs'),
    import('/cube-lab/dynamic-ports/src/bandaged-solver-scope.mjs'),
    import('/cube-lab/dynamic-ports/src/v3-state-solver-scope.mjs?v=rc74-batch2-1347'),
    import('/cube-lab/dynamic-ports/src/rc-catalog-data.mjs'),
    import('/cube-lab/rc54-catalog-policy.mjs'),
    import('/cube-lab/rc58-novel-policy.mjs'),
    import('/cube-lab/dynamic-ports/src/gunner-ports.mjs'),
    import('/cube-lab/dynamic-ports/src/octoloid-variants.mjs'),
    ...DIRECT_PORT_MODULES.map(([u]) => import(u)),
  ]);

  onProgress('Indexing 9,031 RC72 dynamic routes…');
  const directEntries = directMods.map((m, i) => m[DIRECT_PORT_MODULES[i][1]]).filter(Boolean);
  const allBandage = bandagePorts();
  const legacySolveIds = new Set(allBandage.filter(canSolveBandage).map((e) => e.id));

  const solverScopeOf = (id) => {
    if (legacySolveIds.has(id)) return 'legacy-bandaged3';
    return getV3SolverScopeMode(id) || 'simulator-only';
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

  // Use lightweight rc58Catalog metadata (avoids decompressing rc60..65 .mjs.gz until a puzzle is chosen)
  const rc58StubEntries = (rc58Catalog || []).map((item) => {
    const id = item.href?.split('?puzzle=')[1] || item.id;
    return {
      id,
      name: item.name,
      title: item.name,
      section: 'pCubes Source',
      family: 'pCubes source',
      isRc58Lazy: true,
      spec: null,
    };
  });

  const rawAll = [
    ...GUNNER_PORTS,
    ...directEntries,
    ...octoloidVariants,
    ...allBandage,
    ...rcStubEntries,
    ...rc58StubEntries,
  ];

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
      isRc58Lazy: Boolean(e.isRc58Lazy),
      entry: e.spec || e.url ? e : null,
    });
  }

  _fullDynamicRouteMap = byId;
  _fullDynamicRouteIndex = Array.from(byId.values());
  return _fullDynamicRouteIndex;
}

async function resolveRawSpec(routeMeta) {
  if (routeMeta.entry?.spec) return routeMeta.entry.spec;
  // Check verified RC67-70 overlays first when wave is missing or overridden
  if (routeMeta.isRc58Lazy) {
    const rc58 = await loadRc58Specs();
    const hit = rc58.get(routeMeta.id);
    if (hit?.spec) return hit.spec;
  }
  if (routeMeta.wave) {
    const waveList = await loadRcWave(routeMeta.wave);
    const found = waveList.find((e) => e.id === routeMeta.id || e.slug === routeMeta.id);
    if (found?.spec) return found.spec;
  }
  const overlays = await loadOverlaySpecs();
  const ov = overlays.get(routeMeta.id);
  if (ov?.spec) return ov.spec;
  if (routeMeta.entry?.url) {
    const res = await fetch(routeMeta.entry.url);
    if (res.ok) return await res.json();
  }
  throw new Error(`Could not lazily resolve rawSpec for dynamic route '${routeMeta.id}'.`);
}

let sharedVrSolveWorker = null;
function getSharedVrSolveWorker() {
  if (!sharedVrSolveWorker) {
    sharedVrSolveWorker = new Worker('/cube-lab/dynamic-ports/src/bandaged-solve-worker.mjs?v=rc74-batch2-1347', { type: 'module' });
  }
  return sharedVrSolveWorker;
}
function resetSharedVrSolveWorker() {
  if (sharedVrSolveWorker) {
    sharedVrSolveWorker.terminate();
    sharedVrSolveWorker = null;
  }
}
function requestUnifiedV4WorkerSolve(id, snapshot, rawSpec, onProgress = null) {
  return new Promise((resolve, reject) => {
    const worker = getSharedVrSolveWorker();
    const cleanup = () => {
      clearTimeout(timer);
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
    };
    const fail = (err) => {
      cleanup();
      resetSharedVrSolveWorker();
      reject(err);
    };
    const timer = setTimeout(() => fail(new Error('State-only solver budget (30s) exhausted')), 30000);
    worker.onmessage = (ev) => {
      if (ev?.data?.type === 'progress') {
        if (onProgress) onProgress(ev.data);
        return;
      }
      cleanup();
      resolve(ev.data);
    };
    worker.onerror = (err) => fail(new Error(err?.message || 'Worker error'));
    worker.onmessageerror = () => fail(new Error('Worker message deserialization error'));
    const payload = rawSpec !== undefined ? { id, snapshot, rawSpec } : { id, snapshot };
    worker.postMessage(payload);
  });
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
  await ensureDynamicRoutes();
  const meta = _fullDynamicRouteMap.get(routeId);
  if (!meta) throw new Error(`Dynamic route '${routeId}' was not found in the RC72 selectable catalog.`);

  const [{ createDynamicSimulator }, { wrapPi, transformPointMat4, transformDirMat4, unit3 }, rawSpec] = await Promise.all([
    import('/cube-lab/dynamic-ports/src/dynamic-simulator.mjs'),
    import('/cube-lab/dynamic-ports/src/math3d.mjs'),
    resolveRawSpec(meta),
  ]);

  const resolveLegalReplayMove = (sim, move) => {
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
  };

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
      ? `Verified RC74 State-Only Worker (${meta.scopeMode}, 1,347 staged routes)`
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
