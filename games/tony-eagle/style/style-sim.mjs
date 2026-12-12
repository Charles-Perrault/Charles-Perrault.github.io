import { carveSample, hillCarveSample, ledgeJump, ledgeMount, rampLaunch, resetCarve, trickPayout, updateLoopMeter, loopMultiplier } from './line.mjs';
export const DT=.025, INPUTS=27, HIDDEN=24, OUTPUTS=6, WEIGHTS=(INPUTS+1)*HIDDEN+(HIDDEN+1)*OUTPUTS;
const PI=Math.PI, TAU=2*PI, clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)), id=(x,z)=>Math.floor(x/7)+','+Math.floor(z/7);

// Real game starting cove is the primary start; PLAZA_START preserves historic [30,30] archive runs.
export const GAME_START=[-17.452358,41.061287,-PI/2,5.6];
export const PLAZA_START=[30,30,-PI/2];
export const NORMAL_START=GAME_START;

// High central platforms in the middle of the skatepark (central sky-bridge 397 + central tabletop 349/465/482).
export const HIGH_CENTRAL_IDS = new Set(['397', '349', '465', '482']);

export function isClassicChampion(c) {
  return !c || (!c.physics && (!c.version || c.version < 2)) || c.physics === 'classic';
}

export function orderChampions(list) {
  const modern = [], classic = [];
  for (const c of list) {
    (isClassicChampion(c) ? classic : modern).push(c);
  }
  classic.sort((a, b) => (a.generation - b.generation) || (a.run - b.run) || String(a.name || '').localeCompare(String(b.name || '')));
  if (!modern.length) return classic;
  let maxVer = 2;
  for (const c of modern) if ((c.version || 2) > maxVer) maxVer = c.version || 2;
  let maxGen = -Infinity;
  for (const c of modern) if ((c.version || 2) === maxVer && c.generation > maxGen) maxGen = c.generation;
  let topWinner = null;
  for (const c of modern) {
    if ((c.version || 2) === maxVer && c.generation === maxGen) {
      const fit = c.fitness ?? c.score ?? -Infinity;
      const bestFit = topWinner ? (topWinner.fitness ?? topWinner.score ?? -Infinity) : -Infinity;
      if (!topWinner || fit > bestFit || (fit === bestFit && c.run < topWinner.run)) topWinner = c;
    }
  }
  const restModern = modern.filter(c => c !== topWinner).sort(
    (a, b) => ((b.version || 2) - (a.version || 2)) || (a.generation - b.generation) || ((b.fitness ?? b.score ?? 0) - (a.fitness ?? a.score ?? 0)) || (a.run - b.run)
  );
  return [topWinner, ...restModern, ...classic];
}

export function defaultChampionIndex(list) {
  if (!list.length) return 0;
  if (!isClassicChampion(list[0])) return 0;
  const idx = list.findIndex(c => c.run === 74 && c.generation === 20);
  return idx >= 0 ? idx : 0;
}

export function formatChampionLabel(c, isDefault = false) {
  const tag = c.latestWinner ? 'Latest Winner · ' : '';
  const track = c.physics === 'carve' ? ' [Carve]' : c.physics === 'footbrake' ? ' [Foot-Brake]' : '';
  return tag + 'Gen ' + c.generation + ' · Run ' + c.run + (c.name ? ' · ' + c.name : '') + track + (isDefault ? ' (Default)' : '');
}

// Two-controller co-op combiner: human + bot axes sum directly so opposing left/right or up/down cancel out.
export function blendActions(botAction, humanAction, botEnabled = true, out = new Float64Array(OUTPUTS)) {
  if (!botEnabled) {
    for (let i = 0; i < OUTPUTS; i++) out[i] = clamp(humanAction?.[i] ?? 0, -1, 1);
    return out;
  }
  if (!humanAction) {
    for (let i = 0; i < OUTPUTS; i++) out[i] = clamp(botAction[i] ?? 0, -1, 1);
    return out;
  }
  out[0] = clamp((botAction[0] ?? 0) + (humanAction[0] ?? 0), -1, 1);
  out[1] = clamp((botAction[1] ?? 0) + (humanAction[1] ?? 0), -1, 1);
  out[2] = clamp((botAction[2] ?? 0) + (humanAction[2] ?? 0), -1, 1);
  for (let i = 3; i < OUTPUTS; i++) {
    out[i] = Math.abs(humanAction[i] ?? 0) > 0.05 ? clamp((botAction[i] ?? 0) + humanAction[i], -1, 1) : clamp(botAction[i] ?? 0, -1, 1);
  }
  return out;
}

function snapPrev(s) {
  const p = s.prev || (s.prev = {});
  p.x = s.x; p.y = s.y; p.z = s.z;
  p.yaw = s.yaw; p.pitch = s.pitch; p.roll = s.roll;
  p.stanceYaw = s.stanceYaw || 0;
  p.gx = s.ground.gx || 0; p.gz = s.ground.gz || 0;
  p.grounded = s.grounded; p.charge = s.charge || 0;
  p.braking = s.braking || 0; p.pivoting = s.pivoting || 0;
  p.steer = s.steer || 0; p.v = s.v || 0;
}

export const CLASSIC_NAMES = ['Ollie', 'Frontside 180', 'Backside 180', 'Frontside 360', 'Backside 360', 'Front flip', 'Backflip', 'Corkscrew', 'Backflip 180'];
export const CLASSIC_VALUES = [15, 90, 90, 145, 145, 145, 145, 225, 235];

// Authentic OG GloveGames Tony Eagle full-body trick roster (from PlayerMove.cs CheckTricks), zero kickflips or shuvits.
export const HYBRID_TRICKS = [
  { name: 'Ollie', val: 15, yaw: 0, pitch: 0, roll: 0, rate: 4.5, minAir: 8, setup: false, switchFlip: false, double: false },
  { name: 'RIGHT SWITCH', val: 85, yaw: PI, pitch: 0, roll: 0, rate: 4.4, minAir: 11, setup: true, switchFlip: true, double: false },
  { name: 'BACKHAND 180', val: 85, yaw: -PI, pitch: 0, roll: 0, rate: 4.4, minAir: 11, setup: true, switchFlip: true, double: false },
  { name: 'LEFTSIDE AGDG', val: 165, yaw: TAU, pitch: 0, roll: 0, rate: 3.3, minAir: 18, setup: false, switchFlip: false, double: false },
  { name: 'RIGHT LUDUM DARE', val: 165, yaw: -TAU, pitch: 0, roll: 0, rate: 3.3, minAir: 18, setup: false, switchFlip: false, double: false },
  { name: 'FRONTSIDE FLIPPER', val: 185, yaw: PI, pitch: TAU, roll: 0, rate: 2.9, minAir: 21, setup: false, switchFlip: true, double: false },
  { name: 'BACKWARD FLIPPER', val: 185, yaw: -PI, pitch: -TAU, roll: 0, rate: 2.9, minAir: 21, setup: false, switchFlip: true, double: false },
  { name: 'NECK SNAPPER', val: 235, yaw: 0, pitch: TAU, roll: 0, rate: 2.9, minAir: 21, setup: false, switchFlip: false, double: false },
  { name: 'BALLS OF STEEL', val: 235, yaw: 0, pitch: -TAU, roll: 0, rate: 2.9, minAir: 21, setup: false, switchFlip: false, double: false },
  { name: 'LEFTSIDE TORNADO', val: 255, yaw: PI, pitch: -TAU, roll: 0.26, rate: 2.7, minAir: 24, setup: false, switchFlip: true, double: false },
  { name: 'LEFTSIDE DOLPHIN', val: 255, yaw: -PI, pitch: TAU, roll: -0.26, rate: 2.7, minAir: 24, setup: false, switchFlip: true, double: false },
  { name: 'DOUBLE NECK SNAPPER', val: 480, yaw: 0, pitch: 2 * TAU, roll: 0, rate: 0.62, minAir: 54, setup: false, switchFlip: false, double: true },
  { name: 'DOUBLE BALLS OF STEEL', val: 480, yaw: 0, pitch: -2 * TAU, roll: 0, rate: 0.62, minAir: 54, setup: false, switchFlip: false, double: true }
];

export function newRun(map, seed = 29, at = NORMAL_START, collect = false, physics = 'classic', version = 5) {
  const x = at[0] + ((seed * 17) % 9 - 4) * .25, z = at[1] + ((seed * 13) % 9 - 4) * .25;
  const ground = {}; map.floor(x, z, at[3] ?? 5.6, ground);
  const yaw = at[2] + ((seed * 7) % 19 - 9) * .021;
  const s = {
    x, z, y: ground.y, yaw,
    x0: x, y0: ground.y, z0: z, yaw0: yaw, type0: ground.type, id0: ground.id, slope0: 0, uphill0: 0, deckDist0: 8, v0: 0,
    kind: 0, drop: 0, rise: 0, airAngle: 0, angle0: 0, ollie: false, airHitWall: false,
    pitch: 0, roll: 0, steer: 0,
    switchStance: false, takeoffSwitch: false, stanceYaw: 0, stanceYaw0: 0,
    braking: 0, pivoting: 0, straightTicks: 0, takeoffStraight: 0, setupTimer: 0, loopYaw: 0,
    wallBounceTimer: 0, wallBounceCd: 0, wallPenaltyCd: 0, wasStopped: false,
    surfaceId: ground.id, surfaceDist: 8, hillDistance: 0, visitedHills: false, returnedToPark: false, minZ: z,
    v: 0, vy: 0, vx: 0, vz: 0, air: 0, cool: 0, score: 0, frame: 0, slope: 0, grounded: true,
    ground, airSurface: {}, modelIn: new Float64Array(INPUTS), action: new Float64Array(OUTPUTS),
    seen: new Set(), repeat: new Map(), spotRepeat: new Map(), obstacleRepeat: new Set(),
    events: collect ? [] : null, notableEvents: [], lastEvent: null,
    streak: 0, streakRegion: null, streakTime: 0, lastLedge: -10000, lastCarve: -10000, lastTrickFrame: -10000,
    counts: {
      tricks: 0, ledges: 0, stepUps: 0, highPlatforms: 0, carves: 0, uphillCarves: 0, downhillCarves: 0,
      parkReturns: 0, bails: 0, circuits: 0, gaps: 0, ramps: 0, doubles: 0, setups: 0, switches: 0,
      wallBumps: 0, lowWallTicks: 0, wallBounces: 0, overtricks: 0, stops: 0, distance: 0
    },
    safe: [x, z, ground.y], hillBand: 0, lastHill: 0, carveLine: {}, seed, at, physics, version: physics === 'classic' ? 1 : version, origin: id(x, z), prev: null
  };
  snapPrev(s);
  return s;
}

function fresh(map, k, penalty = 1) {
  const n = map.get(k) || 0; map.set(k, n + 1);
  return 1 / (1 + penalty * n * n);
}

function reward(s, tag, pts) {
  s.score += pts;
  s.lastEvent = { tag, pts, frame: s.frame, x: s.x, z: s.z };
  if (tag !== 'New spot') s.notableEvents.push(s.lastEvent);
  if (s.events) s.events.push(s.lastEvent);
}

function bail(s) {
  s.counts.bails++; s.cool = 43; s.grounded = false;
  resetCarve(s.carveLine); s.lastLedge = -10000; s.streak = 0; s.setupTimer = 0; s.braking = 0; s.pivoting = 0; s.steer = 0;
  s.wallBounceTimer = 0; s.airHitWall = false;
  reward(s, 'Bail', s.physics === 'classic' ? -55 : -240);
}

function penalizeLowWallBump(s, pts = -42, tickWeight = 2) {
  s.counts.lowWallTicks += tickWeight;
  s.wallBounceTimer = 0;
  if (s.wallPenaltyCd <= 0) {
    s.counts.wallBumps++;
    s.wallPenaltyCd = 18;
    reward(s, 'Wall bump', pts);
  }
}

function selectOgTrick(s, hop, styleA, styleB, styleC, uphillBoost) {
  if (s.version >= 5) {
    const a = styleA > .32 ? 1 : styleA < -.32 ? -1 : 0;
    const b = styleB > .34 ? 1 : styleB < -.34 ? -1 : 0;
    if (styleC > .60 && b) {
      return b > 0 ? 11 : 12; // DOUBLE NECK SNAPPER or DOUBLE BALLS OF STEEL
    }
    const bigSend = uphillBoost > 0.72 || s.ground.y > 3.6;
    if (!bigSend && styleC < .28 && Math.abs(styleB) < .52) {
      if (a > 0) return 1; // RIGHT SWITCH
      if (a < 0) return 2; // BACKHAND 180
      return 0;            // Clean Ollie for smooth platform hops and medium airs
    }
    if (a && b) {
      if (styleC > .24) return a > 0 ? 9 : 10; // LEFTSIDE TORNADO or LEFTSIDE DOLPHIN
      return b > 0 ? 5 : 6;                    // FRONTSIDE FLIPPER or BACKWARD FLIPPER
    }
    if (b) return b > 0 ? 7 : 8;               // NECK SNAPPER or BALLS OF STEEL
    if (a) return styleC > .16 ? (a > 0 ? 3 : 4) : (a > 0 ? 1 : 2);
    return 0;
  }
  const a = styleA > .28 ? 1 : styleA < -.28 ? -1 : 0;
  const b = styleB > .25 ? 1 : styleB < -.25 ? -1 : 0;
  if (styleC > .58 && b) {
    return b > 0 ? 11 : 12;
  }
  const onFeature = uphillBoost > 0.55 || s.ground.y > 2.5;
  if (!onFeature && styleC < .15) {
    if (a > 0) return 1;
    if (a < 0) return 2;
    return b ? (b > 0 ? 1 : 2) : 0;
  }
  if (a && b) {
    if (styleC > .18) return a > 0 ? 9 : 10;
    return b > 0 ? 5 : 6;
  }
  if (b) return b > 0 ? 7 : 8;
  if (a) return styleC > .08 ? (a > 0 ? 3 : 4) : (a > 0 ? 1 : 2);
  return hop > .72 ? 7 : 0;
}

function launch(s, f, vertical, kind, uphillSlope = 0) {
  resetCarve(s.carveLine);
  s.grounded = false; s.air = 0; s.airHitWall = false;
  s.x0 = s.x; s.y0 = s.y; s.z0 = s.z; s.yaw0 = s.yaw;
  s.type0 = s.ground.type; s.id0 = s.ground.id;
  s.slope0 = Math.hypot(s.ground.gx, s.ground.gz);
  s.uphill0 = uphillSlope;
  s.deckDist0 = s.surfaceDist;
  s.v0 = s.v; s.vy = vertical; s.vx = f[0] * s.v; s.vz = f[1] * s.v;
  s.kind = kind; s.drop = 0; s.rise = 0; s.airAngle = 0; s.angle0 = 0;
  s.pitch = 0; s.roll = 0; s.steer = 0;
  s.takeoffSwitch = s.switchStance; s.stanceYaw0 = s.stanceYaw;
  s.takeoffStraight = s.straightTicks; s.braking = 0; s.pivoting = 0;
  s.ollie = vertical > 0;
}

function orientation(s, phase) {
  const ease = phase * phase * (3 - 2 * phase);
  if (s.physics === 'classic') {
    s.yaw = s.yaw0 + ([0, PI, -PI, TAU, -TAU, 0, 0, TAU, -PI][s.kind] || 0) * ease;
    s.pitch = ([0, 0, 0, 0, 0, TAU, -TAU, TAU, -TAU][s.kind] || 0) * ease - .16 * Math.sin(PI * phase);
    s.roll = s.kind === 7 ? .28 * Math.sin(TAU * phase) : 0;
    return;
  }
  const t = HYBRID_TRICKS[s.kind] || HYBRID_TRICKS[0];
  s.yaw = s.yaw0;
  s.stanceYaw = wrap(s.stanceYaw0 + t.yaw * ease);
  s.pitch = t.pitch * ease - .14 * Math.sin(PI * phase);
  s.roll = t.roll ? t.roll * Math.sin(TAU * phase) : 0;
}

function landedClassic(s) {
  const d = Math.hypot(s.x - s.x0, s.z - s.z0), drop = s.y0 - s.y, key = id(s.x0, s.z0);
  if (s.air < 8 || d < 3 || s.v0 < 5) return;
  const ledge = ledgeJump({ ollie: s.ollie, air: s.air, distance: d, rise: s.rise, drop, takeoffType: s.type0, takeoffId: s.id0, landingId: s.ground.id, speed: s.v0 });
  const gap = d > 10 && (s.rise > 1.2 || drop > .9) && s.id0 !== s.ground.id;
  if (!s.kind && !ledge && !gap) return;
  const context = ledge ? 'ledge' : gap ? 'gap' : 'flat';
  const distinct = trickPayout(s.repeat, context, CLASSIC_NAMES[s.kind]), spot = fresh(s.spotRepeat, key + '|' + context, 1.65);
  const region = id(s.x, s.z), prev = s.streakRegion;
  if (s.frame - s.streakTime > 280) s.streak = 0;
  if (prev !== region) s.streak = Math.min(4, s.streak + 1);
  s.streakTime = s.frame; s.streakRegion = region;
  const factor = (ledge ? 2.45 : gap ? 1.45 : 1) * (1 + Math.max(0, s.streak - 1) * .12);
  if (ledge) { s.counts.ledges++; s.lastLedge = s.frame; }
  if (gap) s.counts.gaps++;
  s.counts.tricks++;
  reward(s, (ledge ? 'Ledge jump · ' : gap ? 'Gap · ' : '') + CLASSIC_NAMES[s.kind], (CLASSIC_VALUES[s.kind] + (ledge ? 95 : 0)) * factor * distinct * spot);
}

function landedOgModern(s) {
  const t = HYBRID_TRICKS[s.kind] || HYBRID_TRICKS[0];
  const d = Math.hypot(s.x - s.x0, s.z - s.z0), drop = s.y0 - s.y, stepUp = s.y - s.y0;
  const minDist = s.version >= 5 ? 2.2 : 2.6;
  const minSpeed = s.version >= 5 ? 4.2 : 4.5;
  if (s.air < t.minAir || d < minDist || s.v0 < minSpeed) return;

  const landingSlope = Math.hypot(s.ground.gx, s.ground.gz);
  const mount = s.version >= 5 && !s.airHitWall && ledgeMount({
    ollie: s.ollie, air: s.air, distance: d, rise: s.rise, stepUp,
    landingType: s.ground.type, takeoffId: s.id0, landingId: s.ground.id, landingSlope, speed: s.v0
  });
  const ramp = !mount && rampLaunch({ ollie: s.ollie, air: s.air, distance: d, rise: s.rise, drop, uphillSlope: s.uphill0, takeoffSlope: s.slope0, takeoffType: s.type0, speed: s.v0 });
  const ledge = !mount && !ramp && ledgeJump({ ollie: s.ollie, air: s.air, distance: d, rise: s.rise, drop, takeoffType: s.type0, takeoffId: s.id0, landingId: s.ground.id, speed: s.v0 });
  const gap = !mount && !ramp && !ledge && d > 9.5 && (s.rise > 1.15 || drop > .85) && s.id0 !== s.ground.id;
  const onFeature = mount || ramp || ledge || gap;
  const loopMult = loopMultiplier(s.loopYaw);

  if (!onFeature) {
    if (!t.setup) {
      if (s.version >= 5 && s.air >= 10) {
        s.counts.overtricks++;
        s.lastTrickFrame = s.frame;
      }
      return;
    }
    if (s.version >= 5) {
      const since = s.frame - s.lastTrickFrame;
      if (since < 120 || s.counts.setups >= 1) {
        s.counts.overtricks++;
        s.lastTrickFrame = s.frame;
        return;
      }
    }
    const flatRepeat = trickPayout(s.repeat, 'flat', t.name);
    const spot = fresh(s.spotRepeat, id(s.x0, s.z0) + '|setup', 2.2);
    const pts = 22 * flatRepeat * spot * loopMult;
    s.setupTimer = 140;
    s.counts.setups++;
    s.counts.tricks++;
    s.lastTrickFrame = s.frame;
    if (pts >= 8) reward(s, t.name, pts);
    return;
  }

  const highCentralLand = mount && HIGH_CENTRAL_IDS.has(s.ground.id);
  const highCentralDrop = !mount && HIGH_CENTRAL_IDS.has(s.id0) && !HIGH_CENTRAL_IDS.has(s.ground.id) && drop >= 1.2;
  const context = mount ? 'stepup' : ramp ? 'ramp' : ledge ? 'ledge' : 'gap';
  const obsKey = (s.id0 || id(s.x0, s.z0)) + '->' + (mount || ledge || gap ? s.ground.id : context);
  const obsFresh = fresh(s.spotRepeat, obsKey, 1.55);
  const trickLabel = (s.version >= 5 && s.kind === 0) ? (mount ? 'CLEAN HOP' : 'CLEAN AIR') : t.name;
  const distinct = trickPayout(s.repeat, context, trickLabel);
  const firstObstacleBonus = s.id0 && !s.obstacleRepeat.has(s.id0) ? 1.24 : 1.0;
  if (s.id0) s.obstacleRepeat.add(s.id0);
  let highPieceBonus = 1.0;
  if (highCentralLand) {
    const hiKey = 'hi:' + s.ground.id;
    highPieceBonus = s.obstacleRepeat.has(hiKey) ? 1.22 : 1.52;
    s.obstacleRepeat.add(hiKey);
  } else if (highCentralDrop) {
    highPieceBonus = 1.28;
  }

  const isParkReturnSend = s.version >= 4 && s.visitedHills && s.z > 2 && (s.type0 === 1 || mount);
  const returnMult = isParkReturnSend ? 1.35 : 1.0;
  const deckRideFactor = ledge && s.version !== 2 ? clamp((s.deckDist0 - 1.5) / 5.5, 0.28, 1.18) : 1.0;
  const rampLipBonus = ramp ? (1.15 + 0.35 * clamp(s.uphill0 / 0.55, 0, 1)) : 1.0;
  const speedMult = s.version >= 5
    ? (mount ? (0.94 + 0.36 * clamp((s.v0 - 6.5) / 9.5, 0, 1)) : (0.76 + 0.68 * clamp((s.v0 - 8.5) / 10.5, 0, 1)))
    : (0.78 + 0.62 * clamp((s.v0 - 8) / 11, 0, 1));
  const runupMult = s.version >= 5 ? 1.0 : (1 + 0.18 * clamp(s.takeoffStraight / 44, 0, 1));
  const setupMult = s.setupTimer > 0 ? 1.15 : 1.0;
  const switchMult = s.takeoffSwitch ? 1.10 : 1.0;

  let pacingMult = 1.0;
  if (s.version >= 5) {
    const sinceTrick = s.frame - s.lastTrickFrame;
    if (sinceTrick < 68 && !highCentralLand && !highCentralDrop) {
      pacingMult = 0.48 + 0.52 * clamp(sinceTrick / 68, 0, 1);
      if (sinceTrick < 46) s.counts.overtricks++;
    } else if (sinceTrick >= 85) {
      pacingMult = 1.10;
    }
  }

  let bounceMult = 1.0;
  const usedWallBounce = s.version >= 5 && s.wallBounceTimer > 0 && s.v0 >= 10.5 && !s.airHitWall;
  if (usedWallBounce) {
    bounceMult = 1 + 0.16 * fresh(s.repeat, 'wallbounce', 0.85);
    s.counts.wallBounces++;
    s.wallBounceTimer = 0;
  }

  const airBonus = s.version >= 5
    ? clamp((s.air - 14) / 34, 0, 1.35) * 75
    : clamp((s.air - 18) / 36, 0, 1) * 55;
  s.setupTimer = 0;

  const effectiveVal = (s.version >= 5 && s.kind === 0)
    ? (mount ? 145 : s.air >= 22 ? 150 : 75)
    : t.val;
  const stepHeightBonus = mount ? (80 + Math.min(145, stepUp * 38) + Math.min(85, Math.max(0, s.y - 2) * 16)) : 0;
  const contextMult = highCentralLand ? 2.85 : mount ? 2.30 : ramp ? 2.35 : ledge ? 1.85 : 1.65;
  const base = effectiveVal + (mount ? stepHeightBonus : ramp ? 115 : ledge ? 70 : 50) + airBonus;
  const pts = base * contextMult * deckRideFactor * rampLipBonus * returnMult * highPieceBonus * distinct * obsFresh * firstObstacleBonus * speedMult * runupMult * setupMult * switchMult * pacingMult * bounceMult * loopMult;

  if (mount) {
    s.counts.stepUps++;
    s.counts.ledges++;
    if (highCentralLand) s.counts.highPlatforms++;
    s.lastLedge = s.frame;
  } else if (ledge) {
    s.counts.ledges++;
    s.lastLedge = s.frame;
  }
  if (gap) s.counts.gaps++;
  if (ramp) { s.counts.ramps++; s.lastLedge = s.frame; }
  if (isParkReturnSend) s.counts.parkReturns++;
  if (t.double) s.counts.doubles++;
  if (s.takeoffSwitch) s.counts.switches++;
  s.counts.tricks++;
  s.lastTrickFrame = s.frame;

  let prefix;
  if (highCentralLand) prefix = isParkReturnSend ? 'Return high platform · ' : 'High platform · ';
  else if (mount) prefix = isParkReturnSend ? 'Return step-up · ' : 'Step-up · ';
  else if (highCentralDrop) prefix = 'High drop · ';
  else if (isParkReturnSend) prefix = ramp ? 'Return ramp · ' : ledge ? 'Return ledge · ' : 'Return gap · ';
  else if (usedWallBounce) prefix = 'Wall bounce · ';
  else prefix = ramp ? 'Ramp launch · ' : ledge ? 'Ledge · ' : 'Gap · ';
  reward(s, prefix + trickLabel, pts);
}

export function move(s, map, action) {
  snapPrev(s);
  s.frame++;
  const classic = s.physics === 'classic';
  const v5 = !classic && s.version >= 5;
  const { floor } = map, blocked = map.blocked ?? (() => false), ceiling = map.ceiling ?? (() => Infinity);
  const [power, turn, hop, styleA, styleB, styleC] = action;
  s.steer = turn;
  if (s.setupTimer > 0) s.setupTimer--;
  if (s.wallBounceTimer > 0) s.wallBounceTimer--;
  if (s.wallBounceCd > 0) s.wallBounceCd--;
  if (s.wallPenaltyCd > 0) s.wallPenaltyCd--;

  if (s.cool > 0) {
    s.cool--; s.pitch += .18; s.roll += .13; s.steer = 0;
    if (!s.cool) {
      [s.x, s.z, s.y] = s.safe;
      s.yaw = wrap(s.yaw0 ?? s.yaw) + .58;
      s.v = 0; s.pitch = s.roll = 0;
      s.stanceYaw = s.switchStance ? PI : 0;
      s.grounded = true;
      floor(s.x, s.z, s.y + .9, s.ground); s.y = s.ground.y;
      s.surfaceId = s.ground.id; s.surfaceDist = 0;
      snapPrev(s);
    }
    return;
  }

  if (s.grounded) {
    let yawDelta;
    if (classic) {
      yawDelta = turn * DT * (1.1 + Math.min(s.v, 12) * .16);
      s.yaw = wrap(s.yaw + yawDelta);
      const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
      s.v = clamp(s.v + (power * 12 - 1.2 - .33 * s.v - (s.ground.gx * fx + s.ground.gz * fz) * 9) * DT, 0, 20);
      s.braking = 0; s.pivoting = 0;
    } else {
      const lowSpeedFactor = Math.max(0, 1 - s.v / 2.4);
      const pivotRate = lowSpeedFactor * (s.physics === 'carve' ? 2.7 : 2.3);
      const carveRate = Math.min(s.v, 13) * (s.physics === 'carve' ? .21 : .16);
      yawDelta = turn * DT * (1.1 + pivotRate + carveRate);
      s.yaw = wrap(s.yaw + yawDelta);
      s.pivoting = Math.abs(turn) * lowSpeedFactor;
      s.loopYaw = updateLoopMeter(s.loopYaw, yawDelta, s.v);
      if (Math.abs(turn) < .20 && s.v > 6) s.straightTicks = Math.min(80, s.straightTicks + 1);
      else s.straightTicks = Math.max(0, s.straightTicks - 2);

      const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
      const slopePush = -(s.ground.gx * fx + s.ground.gz * fz) * 9.5;
      if (power < -.18 && s.v > .05) {
        const brakeIntensity = clamp((-power - .18) / .82, 0, 1);
        const slideExtra = s.physics === 'carve' && Math.abs(turn) > .55 ? 8.5 : 0;
        s.braking = brakeIntensity;
        s.v = Math.max(0, s.v - (1.4 + (25.5 + slideExtra) * brakeIntensity + .35 * s.v - Math.min(0, slopePush * .4)) * DT);
      } else {
        s.braking = 0;
        const push = Math.max(0, power) * 12.6;
        s.v = clamp(s.v + (push - 1.05 - .31 * s.v + slopePush) * DT, 0, 20.5);
      }
      if (v5 && s.frame > 24) {
        if (s.v < 1.2 && !s.wasStopped) { s.wasStopped = true; s.counts.stops++; }
        else if (s.v > 4.5) s.wasStopped = false;
      }
    }

    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    if (s.chargeLock > 0) s.chargeLock--;
    const wants = hop > .24;
    const prevCharge = s.charge || 0;
    const releasedJump = !classic && prevCharge >= 2 && !wants;
    s.charge = wants ? Math.min(10, prevCharge + 1) : 0;
    const shouldJump = classic
      ? (s.charge >= 5 && !s.chargeLock && s.v > 4.2)
      : (!s.chargeLock && s.v > 3.5 && (releasedJump || s.charge >= 8));

    if (shouldJump) {
      if (classic) {
        const a = styleA > .24 ? 1 : styleA < -.24 ? -1 : 0, b = styleB > .21 ? 1 : styleB < -.21 ? -1 : 0;
        const k = a && b ? (b > 0 ? 7 : 8) : b ? (b > 0 ? 5 : 6) : a ? (styleC > .04 ? (a > 0 ? 3 : 4) : (a > 0 ? 1 : 2)) : 0;
        launch(s, [fx, fz], 8.6 + 3.1 * clamp(hop, 0, 1), k, 0);
      } else {
        const usedCharge = releasedJump ? prevCharge : s.charge;
        const slopeScale = s.version === 2 ? .64 : .66;
        const slopeCap = s.version === 2 ? 6.6 : 6.8;
        const uphillSlope = Math.max(0, s.ground.gx * fx + s.ground.gz * fz);
        const uphillBoost = clamp(uphillSlope * s.v * slopeScale, 0, slopeCap);
        const chargeFrac = clamp(usedCharge / 8, .30, 1);
        const vy = 7.2 + 2.2 * chargeFrac + uphillBoost;
        const k = selectOgTrick(s, chargeFrac, styleA, styleB, styleC, uphillBoost);
        launch(s, [fx, fz], vy, k, uphillSlope);
      }
      s.chargeLock = classic ? 42 : 34;
      s.charge = 0;
    } else {
      const dx = fx * s.v * DT, dz = fz * s.v * DT, step = Math.hypot(dx, dz);
      let x = s.x + dx, z = s.z + dz;
      const hitWall = (tx, tz) => (step > .35 && blocked((s.x + tx) * .5, (s.z + tz) * .5, s.y, s.x, s.z)) || blocked(tx, tz, s.y, s.x, s.z);
      if (hitWall(x, z)) {
        const clearX = Math.abs(dx) > .01 && !hitWall(x, s.z);
        const clearZ = !clearX && Math.abs(dz) > .01 && !hitWall(s.x, z);
        if (clearX || clearZ) {
          if (clearX) z = s.z; else x = s.x;
          if (v5) {
            if (s.v >= 11.2 && s.wallBounceCd === 0) {
              // High-speed glancing wall bounce: redirect smoothly away from wall and preserve energy.
              const rvx = clearX ? fx : -fx * .52;
              const rvz = clearZ ? fz : -fz * .52;
              s.yaw = Math.atan2(-rvx, -rvz);
              s.v *= .91;
              s.wallBounceTimer = 90;
              s.wallBounceCd = 45;
            } else {
              s.v *= .82;
              if (s.v < 11.2 || s.wallBounceCd > 20) penalizeLowWallBump(s, -40, 1);
            }
          } else {
            s.v *= .92;
          }
        } else {
          if (s.v > 14.5) bail(s);
          else if (v5) penalizeLowWallBump(s, -55, 3);
          s.v *= .37; resetCarve(s.carveLine); return;
        }
      }
      const moved = Math.hypot(x - s.x, z - s.z), maxClimb = .48 + moved * 2.2;
      const old = s.y, near = floor(x, z, s.y + maxClimb, s.airSurface);
      if (near.y > s.y + maxClimb || blocked(x, z, near.y, x, z, .02, 1.35)) {
        if (s.v > 11.7) bail(s);
        else if (v5) penalizeLowWallBump(s, -55, 3);
        s.v *= .37; resetCarve(s.carveLine); return;
      }
      if (near.y < old - .46) {
        launch(s, [fx, fz], Math.max(0, (s.ground.gx * fx + s.ground.gz * fz) * s.v * .20), 0, 0);
      } else {
        s.x = x; s.z = z; s.y = near.y; [s.ground, s.airSurface] = [s.airSurface, s.ground];
        if (z < s.minZ) s.minZ = z;
        s.counts.distance += moved;
        if (s.ground.id === s.surfaceId) s.surfaceDist += moved;
        else { s.surfaceId = s.ground.id; s.surfaceDist = moved; }
        if (s.ground.type === 0 && s.v > 4.5) s.hillDistance += moved;
        const slope = Math.hypot(s.ground.gx, s.ground.gz), cell = id(x, z);
        s.slope = slope;
        if (s.version >= 4 && s.visitedHills && !s.returnedToPark && s.ground.type === 1 && z > 4 && s.v > 4) {
          s.returnedToPark = true;
          reward(s, 'Back to the park!', 320 * loopMultiplier(s.loopYaw));
        }
        if (s.v > 4.5 && !s.seen.has(cell)) {
          s.seen.add(cell);
          const speedSpotMult = v5 ? (0.85 + 0.35 * clamp((s.v - 8) / 10, 0, 1)) : 1.0;
          const hillBonus = !classic && s.ground.type === 0 && slope > .10 ? 6.5 : (classic ? 2.5 : 2.0);
          reward(s, 'New spot', hillBonus * speedSpotMult * (classic ? 1 : loopMultiplier(s.loopYaw)));
          if (s.seen.size > 8 && s.frame % 3 === 0) s.safe = [x, z, s.y];
        }
        if (classic) {
          if (carveSample(s.carveLine, { steer: turn, yawDelta, distance: moved, slope, type: s.ground.type, speed: s.v, y: s.y })) {
            const linked = s.frame - s.lastLedge <= 300;
            const pts = (linked ? 1600 : 350) * fresh(s.spotRepeat, cell + '|s-carve', 1.4) * fresh(s.repeat, 'carve', .075);
            if (linked) { s.counts.circuits++; s.lastLedge = -10000; }
            s.lastCarve = s.frame; s.counts.carves++;
            reward(s, linked ? 'Ledge jump → S-carve' : 'Downhill S-carve', pts);
          }
        } else {
          const carveDir = hillCarveSample(s.carveLine, { steer: turn, yawDelta, distance: moved, slope, type: s.ground.type, speed: s.v, y: s.y, deep: s.version >= 4 });
          if (carveDir) {
            const linked = s.frame - s.lastLedge <= 340;
            const mult = loopMultiplier(s.loopYaw);
            const carveSpeedMult = v5 ? (0.85 + 0.35 * clamp((s.v - 8.5) / 10, 0, 1)) : 1.0;
            const pts = (linked ? 920 : 540) * fresh(s.spotRepeat, cell + '|' + carveDir, 1.15) * fresh(s.repeat, 'carve', .05) * carveSpeedMult * mult;
            if (linked) { s.counts.circuits++; s.lastLedge = -10000; }
            if (carveDir === 'uphill') s.counts.uphillCarves++;
            else s.counts.downhillCarves++;
            s.lastCarve = s.frame; s.counts.carves++;
            if (z < -14) s.visitedHills = true;
            reward(s, linked ? ('Park → ' + (carveDir === 'uphill' ? 'Hill climb carve' : 'Hill S-carve')) : (carveDir === 'uphill' ? 'Hill climb carve' : 'Downhill S-carve'), pts);
          }
        }
        return;
      }
    }
  }

  const prior = s.y; s.air++; s.vy -= 14.5 * DT;
  let nx = s.x + s.vx * DT, nz = s.z + s.vz * DT, ny = s.y + s.vy * DT;
  if (s.vy > 0) {
    const ceilY = ceiling(nx, nz, prior + 1.0, ny + 1.45);
    if (ceilY < Infinity && ny + 1.35 > ceilY) { ny = Math.min(ny, ceilY - 1.35); s.vy = 0; }
  }
  const airBlocked = (tx, tz, ty) => {
    if (!blocked(tx, tz, ty, tx, tz, .01, 1.35)) return false;
    if (s.vy <= 0) {
      const fh = floor(tx, tz, prior + .08, s.airSurface);
      if (fh.y >= ty && fh.y <= prior + .08 && !blocked(tx, tz, fh.y, tx, tz, .01, 1.35)) return false;
    }
    return true;
  };
  if (airBlocked(nx, nz, ny)) {
    const airHoriz = Math.hypot(s.vx, s.vz);
    if (s.vy > 0 && !airBlocked(nx, nz, prior)) { ny = prior; s.vy = 0; }
    else if (!airBlocked(nx, s.z, ny)) {
      nz = s.z;
      if (v5 && airHoriz >= 11.5 && s.wallBounceCd === 0) { s.vz *= -.68; s.wallBounceTimer = 90; s.wallBounceCd = 45; }
      else { s.vz *= -.3; if (v5) { s.airHitWall = true; penalizeLowWallBump(s, -35, 2); } }
    } else if (!airBlocked(s.x, nz, ny)) {
      nx = s.x;
      if (v5 && airHoriz >= 11.5 && s.wallBounceCd === 0) { s.vx *= -.68; s.wallBounceTimer = 90; s.wallBounceCd = 45; }
      else { s.vx *= -.3; if (v5) { s.airHitWall = true; penalizeLowWallBump(s, -35, 2); } }
    } else {
      if (airHoriz > 17) { bail(s); return; }
      nx = s.x; nz = s.z; s.vx *= -.3; s.vz *= -.3;
      if (v5) { s.airHitWall = true; penalizeLowWallBump(s, -45, 3); }
    }
  }
  s.counts.distance += Math.hypot(nx - s.x, nz - s.z);
  s.x = nx; s.z = nz; s.y = ny;
  if (nz < s.minZ) s.minZ = nz;

  const floorHere = floor(s.x, s.z, prior + .08, s.airSurface);
  const floorProjected = floor(s.x + s.vx * .12, s.z + s.vz * .12, prior + .25).y;
  const above = s.y - Math.max(floorHere.y, floorProjected);
  const estimate = (s.vy + Math.sqrt(s.vy * s.vy + 29 * Math.max(0, above))) / 14.5;
  if (classic) {
    const target = s.air * DT / (s.air * DT + Math.max(0, estimate) * 1.04);
    const capacity = ([0, 4.3, 4.3, 6.7, 6.7, 6.4, 6.4, 7.8, 7.8][s.kind] || 1) * DT;
    s.airAngle = Math.min(s.airAngle + capacity, Math.max(s.airAngle, target));
  } else {
    const t = HYBRID_TRICKS[s.kind] || HYBRID_TRICKS[0];
    const target = t.double
      ? Math.min(1, (s.air * DT) * t.rate)
      : s.air * DT / (s.air * DT + Math.max(0, estimate) * 1.04);
    const capacity = (t.double ? t.rate : t.rate * 2.2) * DT;
    s.airAngle = Math.min(1, Math.min(s.airAngle + capacity, Math.max(s.airAngle, target)));
  }
  orientation(s, clamp(s.airAngle, 0, 1));
  s.rise = Math.max(s.rise, s.y - s.y0);
  if (s.y < -15 || s.air > 180) { bail(s); return; }

  if (s.vy <= 0 && floorHere.y >= s.y && floorHere.y <= prior + .08 && !blocked(s.x, s.z, floorHere.y, s.x, s.z, .01, 1.35)) {
    s.y = floorHere.y; [s.ground, s.airSurface] = [s.airSurface, s.ground];
    if (classic) {
      const mainError = Math.max(Math.abs(wrap(s.pitch)), Math.abs(wrap(s.yaw - s.yaw0)) > PI * .5 ? Math.abs(PI - Math.abs(wrap(s.yaw - s.yaw0))) : Math.abs(wrap(s.yaw - s.yaw0)));
      if ((s.kind && s.airAngle < .79 && mainError > .65) || Math.hypot(s.ground.gx, s.ground.gz) > 1.55) { bail(s); return; }
      if (s.kind && s.airAngle < .78) s.kind = 0;
      landedClassic(s);
      s.yaw = wrap(s.yaw0);
    } else {
      const t = HYBRID_TRICKS[s.kind] || HYBRID_TRICKS[0];
      const minComplete = t.double ? .86 : .79;
      if ((s.kind && s.airAngle < minComplete) || Math.hypot(s.ground.gx, s.ground.gz) > 1.55) { bail(s); return; }
      landedOgModern(s);
      if (t.switchFlip) s.switchStance = !s.switchStance;
      s.stanceYaw = s.switchStance ? PI : 0;
      s.yaw = Math.hypot(s.vx, s.vz) > .5 ? Math.atan2(-s.vx, -s.vz) : wrap(s.yaw0);
    }
    s.surfaceId = s.ground.id;
    s.surfaceDist = 0;
    if (v5) {
      const horiz = Math.hypot(s.vx, s.vz);
      s.v = clamp((s.airHitWall ? Math.min(s.v0, horiz) : s.v0) * .96, 0, 20.5);
      s.airHitWall = false;
    } else {
      s.v = clamp(s.v0 * .95, 0, 20.5);
    }
    s.pitch = s.roll = 0; s.grounded = true; s.vy = 0;
    if (s.v > 5 && s.counts.tricks > 0) s.safe = [s.x, s.z, s.y];
  }
}

export function decide(s, map, w, mirror = false) {
  const o = s.modelIn, a = s.action;
  const sgn = mirror ? -1 : 1;
  const fX = -Math.sin(s.yaw), fZ = -Math.cos(s.yaw), rX = -fZ * sgn, rZ = fX * sgn;
  const classic = s.physics === 'classic';
  const probeTop = (!classic && s.version >= 5) ? 6.8 : 5.5;
  const features = (d, t) => map.floor(s.x + d * fX + t * rX, s.z + d * fZ + t * rZ, s.y + probeTop).y;
  o[0] = s.v / 16;
  o[1] = clamp((s.x * sgn) / 65, -2, 2);
  o[2] = clamp(s.z / 65, -2, 2);
  o[3] = clamp(s.y / 12, -2, 2);
  o[4] = fX * sgn;
  o[5] = fZ;
  o[6] = s.grounded ? 1 : -1;
  o[7] = s.ground.type;
  o[8] = clamp((s.ground.gx * rX + s.ground.gz * rZ), -1, 1);
  o[9] = clamp((s.ground.gx * fX + s.ground.gz * fZ), -1, 1);
  if (classic) {
    o[1] = clamp(s.x / 65, -2, 2); o[4] = fX;
    o[8] = clamp(s.ground.gx, -1, 1); o[9] = clamp(s.ground.gz, -1, 1);
  }
  const f2 = features(2, 0), f6 = features(6, 0), f9 = features(9, 0);
  o[10] = clamp((f2 - s.y) / 2, -2, 2);
  o[11] = clamp((features(4, -3) - s.y) / 3, -2, 2);
  o[12] = clamp((features(4, 3) - s.y) / 3, -2, 2);
  o[13] = clamp((f9 - s.y) / 4, -2, 2);
  o[14] = clamp((features(9, 4) - s.y) / 4, -2, 2);
  o[15] = clamp((features(9, -4) - s.y) / 4, -2, 2);
  if (classic) {
    o[16] = Math.sin(s.frame * .054 + s.seed * .11);
    o[17] = Math.cos(s.frame * .039 + s.seed * .13);
    o[18] = Math.sin(s.frame * .014);
    o[19] = Math.cos(s.frame * .011);
    o[20] = s.frame - s.lastLedge < 210 ? 1 : 0;
    o[21] = clamp((s.frame - s.lastCarve) / 150, 0, 1);
  } else if (s.version === 2) {
    o[16] = s.switchStance ? 1 : -1;
    o[17] = clamp((s.loopYaw * sgn) / PI, -2, 2);
    o[18] = clamp(s.straightTicks / 45, 0, 1.5);
    o[19] = (map.blocked?.(s.x + 3.5 * fX, s.z + 3.5 * fZ, s.y, s.x, s.z) ? -1 : 1);
    o[20] = s.setupTimer > 0 ? 1 : 0;
    o[21] = clamp((s.frame - s.lastCarve) / 150, 0, 1);
  } else if (s.version === 3) {
    o[16] = s.switchStance ? 1 : -1;
    o[17] = clamp((s.loopYaw * sgn) / PI, -2, 2);
    o[18] = s.ground.type === 0
      ? clamp(((s.carveLine.dir || 0) * sgn) * Math.min(1.5, (s.carveLine.arcYaw || 0) / .28), -1.5, 1.5)
      : clamp(s.surfaceDist / 8, 0, 1.5);
    o[19] = (map.blocked?.(s.x + 3.5 * fX, s.z + 3.5 * fZ, s.y, s.x, s.z) ? -1 : 1);
    o[20] = clamp((f6 - f2) / 2.2, -1.5, 1.5);
    const hx = 60 - s.x, hz = -35 - s.z, hd = Math.hypot(hx, hz) || 1;
    o[21] = s.counts.carves < 2 ? clamp(((hx * rX + hz * rZ) / hd) * 1.35, -1.5, 1.5) : clamp((s.frame - s.lastCarve) / 180, 0, 1);
  } else if (s.version === 4) {
    const hillDone = s.counts.carves >= 3 && s.counts.uphillCarves >= 1 && (s.counts.downhillCarves || 0) >= 1;
    const wantReturn = s.frame >= 1420 || hillDone;
    const wantHills = !wantReturn && (s.frame >= 380 || s.counts.ramps >= 1);
    const tx = wantReturn ? 58 : wantHills ? 78 : 56;
    const tz = wantReturn ? 28 : wantHills ? -68 : 32;
    const bx = tx - s.x, bz = tz - s.z, bd = Math.hypot(bx, bz) || 1;
    o[16] = s.switchStance ? 1 : -1;
    o[17] = clamp((s.loopYaw * sgn) / PI, -2, 2);
    if (s.ground.type === 0 && !wantReturn) {
      const curDir = s.carveLine.dir || -(s.carveLine.lastDir || 1);
      const arcProg = Math.min((s.carveLine.arcYaw || 0) / .48, (s.carveLine.arcDist || 0) / 2.35);
      const wantTurn = arcProg < 1.0 ? curDir : -curDir;
      o[18] = wantTurn * sgn * 1.25;
    } else {
      o[18] = 0;
    }
    o[19] = (map.blocked?.(s.x + 3.5 * fX, s.z + 3.5 * fZ, s.y, s.x, s.z) ? -1 : 1);
    o[20] = clamp((f6 - f2) / 2.2, -1.5, 1.5);
    o[21] = clamp(-((bx * rX + bz * rZ) / bd) * 1.45, -1.5, 1.5);
  } else {
    // Version 5: High Central Platform Step-Up (411 -> 397 / 349) -> Deep Green Hill S-Carves -> High-Speed Park Return
    const hillDone = s.counts.carves >= 3 && s.counts.uphillCarves >= 1 && (s.counts.downhillCarves || 0) >= 1;
    const wantReturn = s.frame >= 1440 || hillDone;
    const onCentralBridge = s.ground.id === '397';
    const centralDone = s.counts.highPlatforms >= 1 || s.frame >= 540;
    const wantHills = !wantReturn && centralDone && !onCentralBridge;
    let tx, tz;
    if (wantReturn) {
      if (s.z < 18) { tx = 58; tz = 28; }
      else if (!s.obstacleRepeat.has('hi:349') && s.z < 34 && s.x >= 40 && s.x <= 55) { tx = 37.5; tz = 38; }
      else { tx = 66; tz = 48; }
    } else if (onCentralBridge) {
      tx = 55; tz = -22;
    } else if (wantHills) {
      tx = 76; tz = -68;
    } else if (s.z > 35 && s.x < 43) {
      // Route cleanly around the 4.5m west wall of central platform 349 into ramp 411
      tx = 47; tz = 47;
    } else if (s.z > 20 && s.x >= 41 && s.x <= 54) {
      // Line up straight south up ramp 411 onto central high sky-bridge 397
      tx = 47.5; tz = 8;
    } else {
      tx = 47; tz = 43;
    }
    const bx = tx - s.x, bz = tz - s.z, bd = Math.hypot(bx, bz) || 1;
    const wallAhead = map.blocked?.(s.x + 4.2 * fX, s.z + 4.2 * fZ, s.y, s.x, s.z) ? -1 : 1;
    const stepRise = clamp((Math.max(f6, f9) - f2) / 2.4, -1.5, 1.5);
    o[16] = s.switchStance ? 1 : -1;
    o[17] = clamp((s.loopYaw * sgn) / PI, -2, 2);
    if (s.ground.type === 0 && !wantReturn) {
      const curDir = s.carveLine.dir || -(s.carveLine.lastDir || 1);
      const arcProg = Math.min((s.carveLine.arcYaw || 0) / .48, (s.carveLine.arcDist || 0) / 2.35);
      const wantTurn = arcProg < 1.0 ? curDir : -curDir;
      o[18] = wantTurn * sgn * 1.25;
    } else if (Math.abs(stepRise) < 0.25 && wallAhead > 0 && !onCentralBridge) {
      // Gentle surfy skater weave on open flat runs; fades to 0 when lining up a jump or platform
      o[18] = 0.42 * Math.sin(s.frame * 0.11 + s.seed * 0.7) * sgn;
    } else {
      o[18] = 0;
    }
    o[19] = wallAhead;
    o[20] = stepRise;
    o[21] = clamp(-((bx * rX + bz * rZ) / bd) * 1.45, -1.5, 1.5);
  }
  o[22] = s.seen.has(id(s.x + 9 * fX, s.z + 9 * fZ)) ? 0 : 1;
  o[23] = s.seen.has(id(s.x + 8 * fX + 6 * rX, s.z + 8 * fZ + 6 * rZ)) ? 0 : 1;
  o[24] = s.seen.has(id(s.x + 8 * fX - 6 * rX, s.z + 8 * fZ - 6 * rZ)) ? 0 : 1;
  o[25] = clamp(s.vy / 14, -1, 1);
  o[26] = s.chargeLock > 0 ? 1 : 0;

  const hidden = (w.length - OUTPUTS) / (INPUTS + OUTPUTS + 1), off = hidden * (INPUTS + 1);
  for (let k = 0; k < OUTPUTS; k++) a[k] = w[off + k * (hidden + 1) + hidden];
  for (let h = 0, i = 0; h < hidden; h++, i += INPUTS + 1) {
    let y = w[i + INPUTS];
    for (let j = 0; j < INPUTS; j++) y += w[i + j] * o[j];
    y /= 1 + Math.abs(y);
    for (let k = 0; k < OUTPUTS; k++) a[k] += w[off + k * (hidden + 1) + h] * y;
  }
  for (let k = 0; k < OUTPUTS; k++) a[k] = clamp(a[k], -1, 1);
  if (mirror) {
    a[1] = -a[1];
    a[3] = -a[3];
  }
  return a;
}

export function policyStep(s, map, w, humanAction = null, botEnabled = true, mirror = false) {
  if (botEnabled && s.frame % 4 === 0 && !s.cool && s.grounded) decide(s, map, w, mirror);
  const act = humanAction || !botEnabled ? blendActions(s.action, humanAction, botEnabled, new Float64Array(OUTPUTS)) : s.action;
  move(s, map, act);
}
