// Deterministic Clean-Room Mini Motorways Replay Player & Route Availability Analyzer (/neats/mm_replay_player.js)
import {
  MiniMotorwaysSim,
  LOS_ANGELES_EMPIRICAL_LEVEL,
  LOS_ANGELES_LEVEL,
  MM_ORIGINAL_CITIES,
  MM_DAY_NAMES,
  cityScenarioToLevel,
  ORTHOGONAL_DELTAS,
  tileKey,
} from './mm_sim_bundle.js';

export const LEVEL_BY_ID = new Map([
  ['los_angeles_empirical', LOS_ANGELES_EMPIRICAL_LEVEL],
  ['los_angeles', LOS_ANGELES_LEVEL],
  ...MM_ORIGINAL_CITIES.map((c) => [c.id, cityScenarioToLevel(c)]),
]);

const COLOR_INDEX_TO_NAME = ['red', 'yellow', 'blue', 'teal', 'purple'];
const RAW_COLOR_BY_CODE = {
  0: 'red',
  1: 'yellow',
  2: 'blue',
  3: 'teal',
  4: 'purple',
  5: 'red',
  6: 'yellow',
  7: 'teal',
};

export const RAW_CITY_TO_LEVEL_ID = {
  'Lisbon': 'lisbon_tagus',
  'Hong Kong': 'hong_kong_harbor',
  'Zurich': 'zurich_rail',
  'Istanbul': 'istanbul_bosphorus',
  'Los Angeles': 'los_angeles_empirical',
  'Rio de Janeiro': 'rio_guanabara',
  'Vancouver': 'vancouver_inlet',
  'Copenhagen': 'copenhagen_sound',
  'London': 'london_thames',
  'Wellington': 'wellington_harbor',
  'New York': 'new_york_harbor',
  'Tokyo': 'tokyo_metropolis',
  'Mumbai': 'mumbai_island',
};

export function computeRouteAvailability(obs, isDiagonalFn) {
  const tileMap = new Map();
  for (const t of obs.tiles) tileMap.set(tileKey(t.pos), t);

  const adj = new Map();
  const addUndirected = (ka, kb) => {
    if (!adj.has(ka)) adj.set(ka, new Set());
    if (!adj.has(kb)) adj.set(kb, new Set());
    adj.get(ka).add(kb);
    adj.get(kb).add(ka);
  };

  const dirs8 = [
    ...ORTHOGONAL_DELTAS,
    { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 },
  ];

  for (const t of obs.tiles) {
    if (!t.hasRoad || t.pendingDelete) continue;
    const ka = tileKey(t.pos);
    if (!adj.has(ka)) adj.set(ka, new Set());
    for (const d of dirs8) {
      const np = { x: t.pos.x + d.x, y: t.pos.y + d.y };
      const nt = tileMap.get(tileKey(np));
      if (!nt || !nt.hasRoad || nt.pendingDelete) continue;
      if (Math.abs(d.x) === 1 && Math.abs(d.y) === 1) {
        if (isDiagonalFn && !isDiagonalFn(t.pos, np)) continue;
      }
      addUndirected(ka, tileKey(np));
    }
  }

  for (const mw of obs.motorways || []) {
    addUndirected(tileKey(mw.from), tileKey(mw.to));
  }

  const compByKey = new Map();
  let compSeq = 0;
  for (const startKey of adj.keys()) {
    if (compByKey.has(startKey)) continue;
    const cid = ++compSeq;
    const q = [startKey];
    compByKey.set(startKey, cid);
    for (let qi = 0; qi < q.length; qi++) {
      const cur = q[qi];
      for (const nxt of adj.get(cur) || []) {
        if (!compByKey.has(nxt)) {
          compByKey.set(nxt, cid);
          q.push(nxt);
        }
      }
    }
  }

  const buildingComps = (pos, explicitDir) => {
    const comps = new Set();
    const cardMap = { N: { x: 0, y: -1 }, E: { x: 1, y: 0 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 } };
    const checkDelta = (d) => {
      const np = { x: pos.x + d.x, y: pos.y + d.y };
      const c = compByKey.get(tileKey(np));
      if (c) comps.add(c);
    };
    if (explicitDir && cardMap[explicitDir]) {
      checkDelta(cardMap[explicitDir]);
    }
    if (comps.size === 0) {
      for (const d of dirs8) {
        if (Math.abs(d.x) === 1 && Math.abs(d.y) === 1 && isDiagonalFn && !isDiagonalFn(pos, { x: pos.x + d.x, y: pos.y + d.y })) {
          continue;
        }
        checkDelta(d);
      }
    }
    return comps;
  };

  const houseComps = new Map();
  for (const h of obs.houses) houseComps.set(h.id, buildingComps(h.pos, h.drivewayDir));
  const destComps = new Map();
  for (const d of obs.destinations) destComps.set(d.id, buildingComps(d.pos, d.drivewayDir));

  const destConnectedMap = new Map();
  const byColor = [];
  const sampleLinks = [];
  const limit = Math.max(1, obs.overcrowdingLimitTicks || 80);

  for (const color of COLOR_INDEX_TO_NAME) {
    const hs = obs.houses.filter((h) => h.color === color);
    const ds = obs.destinations.filter((d) => d.color === color);
    if (hs.length === 0 && ds.length === 0) continue;

    let connectedDests = 0;
    let reachablePairs = 0;
    for (const d of ds) {
      const dc = destComps.get(d.id) || new Set();
      let linkedHouse = null;
      let countForDest = 0;
      for (const h of hs) {
        const hc = houseComps.get(h.id) || new Set();
        let shared = false;
        for (const c of dc) {
          if (hc.has(c)) { shared = true; break; }
        }
        if (shared) {
          countForDest++;
          if (!linkedHouse) linkedHouse = h;
        }
      }
      const isConn = countForDest > 0;
      destConnectedMap.set(d.id, isConn);
      if (isConn) connectedDests++;
      reachablePairs += countForDest;
      if (linkedHouse) {
        sampleLinks.push({ color, from: linkedHouse.pos, to: d.pos, connected: true });
      } else if (hs[0]) {
        sampleLinks.push({ color, from: hs[0].pos, to: d.pos, connected: false });
      }
    }

    const parkedCars = hs.reduce((s, h) => s + (h.availableCars ?? 0), 0);
    const activeCars = (obs.cars || []).filter((c) => c.color === color).length;
    const maxOverPct = ds.reduce((m, d) => Math.max(m, Math.min(100, Math.round(((d.overcrowdingTicks || 0) / limit) * 100))), 0);

    byColor.push({
      color,
      houses: hs.length,
      destinations: ds.length,
      connectedDests,
      totalPairs: hs.length * ds.length,
      reachablePairs,
      parkedCars,
      activeCars,
      maxOverPct,
    });
  }

  return { byColor, destConnectedMap, sampleLinks };
}

export class MmDeterministicReplayPlayer {
  constructor(entry) {
    this.entry = entry;
    this.level = LEVEL_BY_ID.get(entry.mapId);
    if (!this.level) throw new Error(`Unknown Mini Motorways levelId: ${entry.mapId}`);
    this.actions = entry.actions || [];
    this.maxTick = entry.ticksSurvived || 0;
    this.resetSim();
  }

  resetSim() {
    this.sim = new MiniMotorwaysSim({
      seed: this.entry.seed,
      level: this.level,
      gameMode: this.entry.gameMode || 'classic',
      ...(this.entry.challengeModifiers ? { challengeModifiers: this.entry.challengeModifiers } : {}),
    });
    this.cursor = 0;
    this.applyActionsAtCurrentTick();
  }

  applyActionsAtCurrentTick() {
    while (this.cursor < this.actions.length && this.actions[this.cursor].tick === this.sim.tick) {
      const actEntry = this.actions[this.cursor++];
      this.sim.applyBotAction(actEntry.action);
    }
  }

  stepOneTick() {
    if (this.sim.isGameOver || this.sim.tick >= this.maxTick) return false;
    this.applyActionsAtCurrentTick();
    this.sim.stepTick(1);
    this.applyActionsAtCurrentTick();
    return true;
  }

  seekToTick(targetTick) {
    const clamped = Math.max(0, Math.min(this.maxTick, Math.round(targetTick)));
    if (clamped < this.sim.tick) {
      this.resetSim();
    }
    while (this.sim.tick < clamped && !this.sim.isGameOver) {
      this.applyActionsAtCurrentTick();
      this.sim.stepTick(1);
    }
    this.applyActionsAtCurrentTick();
    return this.sim.tick;
  }

  buildFramePackage() {
    const obs = this.sim.getObservation();
    const isDiagonalFn = (a, b) => this.sim.isDiagonalRoad(a, b);
    const roadDirsFn = (p) => this.sim.roadDirections(p);
    const routeSummary = computeRouteAvailability(obs, isDiagonalFn);
    return {
      mode: 'deterministic_sim',
      obs,
      isDiagonalFn,
      roadDirsFn,
      routeSummary,
      carTraceAvailable: true,
      honestyNotice: null,
      stateHash: this.sim.computeStateHash(),
    };
  }

  getHonestFrameState() {
    const pkg = this.buildFramePackage();
    const obs = pkg.obs;
    const rawCarsMap = this.sim.cars instanceof Map ? this.sim.cars : new Map();
    const cars = obs.cars.map((c) => {
      const raw = rawCarsMap.get(c.id);
      const route = raw && Array.isArray(raw.route) ? raw.route.map((p) => ({ x: p.x, y: p.y })) : [c.from, c.to];
      const routeIndex = raw && typeof raw.routeIndex === 'number' ? raw.routeIndex : 0;
      const routeCell = route[Math.min(routeIndex, Math.max(0, route.length - 1))] || { x: c.from.x, y: c.from.y };
      return {
        id: c.id,
        color: c.color,
        phase: c.phase,
        pos: { x: routeCell.x, y: routeCell.y },
        routePos: { x: routeCell.x, y: routeCell.y },
        route,
        routeIndex,
        from: { x: c.from.x, y: c.from.y },
        to: { x: c.to.x, y: c.to.y },
        progress: c.progress,
      };
    });
    return {
      replayId: this.entry.id,
      namespace: this.entry.namespace,
      mapId: obs.levelId,
      tick: obs.tick,
      week: obs.week,
      day: obs.dayIndex + 1,
      dayName: obs.dayName,
      score: obs.score,
      inventory: { ...obs.inventory },
      carTraceAvailable: true,
      houses: obs.houses.map((h) => ({
        id: h.id,
        color: h.color,
        pos: { x: h.pos.x, y: h.pos.y },
        drivewayDir: h.drivewayDir,
        availableCars: h.availableCars,
      })),
      destinations: obs.destinations.map((d) => ({
        id: d.id,
        color: d.color,
        pos: { x: d.pos.x, y: d.pos.y },
        shape: d.shape,
        pendingPins: d.pendingPins,
        assignedPins: d.assignedPins,
        overcrowdingTicks: d.overcrowdingTicks,
        routeAvailable: pkg.routeSummary.destConnectedMap.get(d.id) !== false,
      })),
      cars,
      stateHash: pkg.stateHash,
    };
  }
}

export function buildRawSnapshotFramePackage(rawReplay, frameIdx) {
  const resolvedMapId = rawReplay.mapId || RAW_CITY_TO_LEVEL_ID[rawReplay.cityId] || 'lisbon_tagus';
  const level = LEVEL_BY_ID.get(resolvedMapId) || LEVEL_BY_ID.get('lisbon_tagus');
  const w = rawReplay.width || rawReplay.gridW || level.width;
  const h = rawReplay.height || rawReplay.gridH || level.height;
  const frames = rawReplay.frames || [];
  const f = frames[Math.max(0, Math.min(frames.length - 1, frameIdx))] || {
    t: 0, week: 1, day: 1, trips: 0, roads: [], houses: [], destinations: [], cars: [], motorways: [],
  };

  const baseSim = new MiniMotorwaysSim({ seed: rawReplay.seed || 101, level, gameMode: 'classic' });
  const baseObs = baseSim.getObservation();
  const roadLookup = new Map();
  const diagEdgeSet = new Set();
  for (const r of f.roads || []) {
    if (r.length >= 4) {
      const k1 = `${r[0]},${r[1]}`;
      const k2 = `${r[2]},${r[3]}`;
      const br = Boolean(r[4]);
      roadLookup.set(k1, { hasRoad: true, isBridge: br || roadLookup.get(k1)?.isBridge });
      roadLookup.set(k2, { hasRoad: true, isBridge: br || roadLookup.get(k2)?.isBridge });
      if (Math.abs(r[2] - r[0]) === 1 && Math.abs(r[3] - r[1]) === 1) {
        diagEdgeSet.add(`${k1}->${k2}`);
        diagEdgeSet.add(`${k2}->${k1}`);
      }
    } else {
      const k = `${r[0]},${r[1]}`;
      roadLookup.set(k, { hasRoad: true, isBridge: Boolean(r[2]) });
    }
  }

  const tiles = baseObs.tiles.map((t) => {
    const k = `${t.pos.x},${t.pos.y}`;
    const info = roadLookup.get(k);
    const hasRoad = Boolean(info?.hasRoad);
    return {
      ...t,
      hasRoad,
      hasRoundabout: false,
      hasTrafficLight: false,
      hasBridge: hasRoad && (Boolean(info?.isBridge) || t.terrain === 'river' || t.terrain === 'coast'),
      hasTunnel: hasRoad && t.terrain === 'hill',
      buildingId: null,
      pendingDelete: false,
      congestion: 0,
    };
  });

  const houses = (f.houses || []).map((tup, idx) => ({
    id: `raw_h_${idx}`,
    color: RAW_COLOR_BY_CODE[tup[2]] || 'red',
    pos: { x: tup[0], y: tup[1] },
    availableCars: 1,
  }));
  const rawDests = f.destinations || f.dests || [];
  const destinations = rawDests.map((tup, idx) => ({
    id: `raw_d_${idx}`,
    color: RAW_COLOR_BY_CODE[tup[2]] || 'red',
    pos: { x: tup[0], y: tup[1] },
    shape: tup[5] === 1 ? 'circle' : 'square',
    pendingPins: tup[3] || 0,
    assignedPins: 0,
    servedCount: 0,
    overcrowdingTicks: tup[4] || 0,
  }));
  const tileByKey = new Map(tiles.map((t) => [tileKey(t.pos), t]));
  for (const b of [...houses, ...destinations]) {
    const bt = tileByKey.get(tileKey(b.pos));
    if (bt) bt.buildingId = b.id;
  }

  const replayHasCarCoords = frames.some((fr) => (fr.cars || []).some((c) => c[0] !== 0 || c[1] !== 0));
  const rawCars = f.cars || [];
  const hasValidCarCoords = replayHasCarCoords && (rawCars.length === 0 || rawCars.some((c) => c[0] !== 0 || c[1] !== 0));
  const cars = hasValidCarCoords
    ? rawCars.map((c, idx) => ({
        id: `raw_c_${idx}`,
        houseId: 'raw_h_0',
        destinationId: 'raw_d_0',
        color: RAW_COLOR_BY_CODE[c[2]] || 'red',
        phase: 'outbound',
        from: { x: c[0], y: c[1] },
        to: { x: c[0], y: c[1] },
        progress: 0,
      }))
    : [];

  const day1Indexed = Math.max(1, Math.min(7, Number(f.day) >= 1 ? Number(f.day) : Number(f.day || 0) + 1));
  const obs = {
    levelId: level.id,
    tick: f.t ?? f.tick ?? 0,
    week: f.week || 1,
    dayIndex: day1Indexed - 1,
    dayName: MM_DAY_NAMES[day1Indexed - 1] || 'Mon',
    score: f.trips ?? f.score ?? 0,
    width: w,
    height: h,
    overcrowdingLimitTicks: level.overcrowdingLimitTicks || 80,
    inventory: { roadTiles: 0, bridges: 0, tunnels: 0, motorways: (f.motorways || []).length, roundabouts: 0, trafficLights: 0 },
    tiles,
    houses,
    destinations,
    motorways: (f.motorways || []).map((m, idx) => ({
      id: `mw_${idx + 1}`,
      number: idx + 1,
      from: { x: m[0], y: m[1] },
      to: { x: m[2], y: m[3] },
    })),
    cars,
    pendingUpgradeChoices: null,
    gameMode: 'classic',
    transitLines: baseObs.transitLines,
    activeTransits: [],
    gameOver: Boolean(rawReplay.gameOver && frameIdx === frames.length - 1),
    failedDestinationId: null,
  };

  const isDiagonalFn = (a, b) => {
    if (diagEdgeSet.size > 0) return diagEdgeSet.has(`${a.x},${a.y}->${b.x},${b.y}`);
    const ta = tileByKey.get(tileKey(a));
    const tb = tileByKey.get(tileKey(b));
    if (!ta?.hasRoad || !tb?.hasRoad) return false;
    const orthA = tileByKey.get(`${a.x},${b.y}`);
    const orthB = tileByKey.get(`${b.x},${a.y}`);
    return !(orthA?.hasRoad && orthB?.hasRoad);
  };
  const routeSummary = computeRouteAvailability(obs, isDiagonalFn);
  return {
    mode: 'raw_snapshot',
    obs,
    isDiagonalFn,
    roadDirsFn: null,
    routeSummary,
    carTraceAvailable: hasValidCarCoords,
    rawCarCountInFile: rawCars.length,
    honestyNotice: !hasValidCarCoords
      ? `Honest Raw Snapshot Mode: ${rawReplay.id} pre-QA-NEAT-13 snapshot has ${rawCars.length} placeholder [0,0] car entries — rendering 0 phantom cars (switch to Classic Verified Action Replay for exact deterministic vehicle routes).`
      : null,
    stateHash: rawReplay.stateHash || '-',
  };
}
