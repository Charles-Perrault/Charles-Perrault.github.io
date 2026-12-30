import { carveSample, hillCarveSample, ledgeJump, ledgeMount, rampLaunch, resetCarve, trickPayout, updateLoopMeter, loopMultiplier } from './line.mjs';
export const DT = .025, UNITY_DT = .01, INPUTS = 27, HIDDEN = 24, OUTPUTS = 6, WEIGHTS = (INPUTS + 1) * HIDDEN + (HIDDEN + 1) * OUTPUTS;
export const LEGACY_ROUND_TICKS = 2200, UNITY_ROUND_TICKS = 5500;
const PI = Math.PI, TAU = 2 * PI, DEG2RAD = PI / 180, RAD2DEG = 180 / PI;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = x => Math.atan2(Math.sin(x), Math.cos(x)), id = (x, z) => Math.floor(x / 7) + ',' + Math.floor(z / 7);

// Exact Player.transform.position start in Map.unity: [-17.452358, 7.062370, -41.061287] -> Three.js [-17.452358, z=+41.061287], floor=4.5, yFeet=5.94
export const GAME_START = [-17.452358, 41.061287, -PI / 2, 5.6];
export const PLAZA_START = [30, 30, -PI / 2];
export const NORMAL_START = GAME_START;
export const HIGH_CENTRAL_IDS = new Set(['397', '349', '465', '482']);

export function stepDuration(s) {
  return s?.physics === 'unity' ? UNITY_DT : DT;
}

export function roundLimitTicks(s) {
  return s?.physics === 'unity' ? UNITY_ROUND_TICKS : LEGACY_ROUND_TICKS;
}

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
  const track = c.physics === 'unity' ? ' [Unity 1:1]' : c.physics === 'carve' ? ' [Carve]' : c.physics === 'footbrake' ? ' [Foot-Brake]' : '';
  return tag + 'Gen ' + c.generation + ' · Run ' + c.run + (c.name ? ' · ' + c.name : '') + track + (isDefault ? ' (Default)' : '');
}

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

function qMulInvA(out, a, b) {
  // Conjugate(unit a) * b
  const ax = -a[0], ay = -a[1], az = -a[2], aw = a[3];
  const bx = b[0], by = b[1], bz = b[2], bw = b[3];
  out[0] = aw * bx + ax * bw + ay * bz - az * by;
  out[1] = aw * by - ax * bz + ay * bw + az * bx;
  out[2] = aw * bz + ax * by - ay * bx + az * bw;
  out[3] = aw * bw - ax * bx - ay * by - az * bz;
  return out;
}
function qNormalize(q) {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l;
  return q;
}
function qMul(out, a, b) {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3];
  const bx = b[0], by = b[1], bz = b[2], bw = b[3];
  out[0] = aw * bx + ax * bw + ay * bz - az * by;
  out[1] = aw * by - ax * bz + ay * bw + az * bx;
  out[2] = aw * bz + ax * by - ay * bx + az * bw;
  out[3] = aw * bw - ax * bx - ay * by - az * bz;
  return out;
}
function qAxisAngle(out, ax, ay, az, rad) {
  const h = rad * 0.5, s = Math.sin(h);
  out[0] = ax * s; out[1] = ay * s; out[2] = az * s; out[3] = Math.cos(h);
  return out;
}
function qRotateLocalY(q, rad) {
  const h = rad * 0.5, sy = Math.sin(h), cy = Math.cos(h);
  const ax = q[0], ay = q[1], az = q[2], aw = q[3];
  q[0] = ax * cy - az * sy;
  q[1] = aw * sy + ay * cy;
  q[2] = az * cy + ax * sy;
  q[3] = aw * cy - ay * sy;
  return qNormalize(q);
}
function qRotateLocalX(q, rad) {
  const h = rad * 0.5, sx = Math.sin(h), cx = Math.cos(h);
  const ax = q[0], ay = q[1], az = q[2], aw = q[3];
  q[0] = aw * sx + ax * cx;
  q[1] = ay * cx + az * sx;
  q[2] = az * cx - ay * sx;
  q[3] = aw * cx - ax * sx;
  return qNormalize(q);
}
function qForwardU(q, out) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  out[0] = 2 * (x * z + w * y);
  out[1] = 2 * (y * z - w * x);
  out[2] = 1 - 2 * (x * x + y * y);
  return out;
}
function qUpU(q, out) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  out[0] = 2 * (x * y - w * z);
  out[1] = 1 - 2 * (x * x + z * z);
  out[2] = 2 * (y * z + w * x);
  return out;
}
function qFromUpToNormalU(out, nx, ny, nz) {
  // Quaternion.FromToRotation(Vector3.up=(0,1,0), n=(nx,ny,nz))
  const dot = clamp(ny, -1, 1);
  if (dot > 0.999999) { out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 1; return out; }
  if (dot < -0.999999) { out[0] = 1; out[1] = 0; out[2] = 0; out[3] = 0; return out; }
  const s = Math.sqrt((1 + dot) * 2);
  const inv = 1 / s;
  out[0] = nz * inv;
  out[1] = 0;
  out[2] = -nx * inv;
  out[3] = s * 0.5;
  return qNormalize(out);
}
function qSlerp(out, a, b, t) {
  let bx = b[0], by = b[1], bz = b[2], bw = b[3];
  let cosHalf = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (cosHalf < 0) { cosHalf = -cosHalf; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  if (cosHalf >= 0.9995) {
    out[0] = a[0] + (bx - a[0]) * t;
    out[1] = a[1] + (by - a[1]) * t;
    out[2] = a[2] + (bz - a[2]) * t;
    out[3] = a[3] + (bw - a[3]) * t;
    return qNormalize(out);
  }
  const halfTheta = Math.acos(clamp(cosHalf, -1, 1));
  const sinHalf = Math.sqrt(1 - cosHalf * cosHalf);
  const ra = Math.sin((1 - t) * halfTheta) / sinHalf;
  const rb = Math.sin(t * halfTheta) / sinHalf;
  out[0] = a[0] * ra + bx * rb;
  out[1] = a[1] * ra + by * rb;
  out[2] = a[2] * ra + bz * rb;
  out[3] = a[3] * ra + bw * rb;
  return out;
}
function qAngleDeg(a, b) {
  const d = Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]));
  return d > 0.999999 ? 0 : 2 * Math.acos(d) * RAD2DEG;
}
// Exact Unity Quaternion.Internal_ToEulerRad Y-angle extraction (YXZ intrinsic = ZXY extrinsic)
function qUnityEulerYRad(q) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const sinX = -2 * (y * z - w * x);
  if (Math.abs(sinX) < 0.9999) {
    return Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
  }
  return Math.atan2(-2 * (x * z - w * y), 1 - 2 * (y * y + z * z));
}
function syncThreeTransformFromUnityQuat(s) {
  const qU = s.qU;
  s.qx = -qU[0]; s.qy = -qU[1]; s.qz = qU[2]; s.qw = qU[3];
  s.hasQuat = true;
  const fwd = _v3a; qForwardU(qU, fwd);
  const signAcc = s.acceleration < -1e-4 ? -1 : 1;
  const fxT = fwd[0] * signAcc, fzT = -fwd[2] * signAcc;
  if (fxT * fxT + fzT * fzT > 1e-6) {
    s.yaw = Math.atan2(-fxT, -fzT);
  }
}

const _qA = new Float64Array(4), _qB = new Float64Array(4), _qC = new Float64Array(4);
const _v3a = new Float64Array(3), _v3b = new Float64Array(3);

function snapPrev(s) {
  const p = s.prev || (s.prev = {});
  p.x = s.x; p.y = s.y; p.z = s.z;
  p.yaw = s.yaw; p.pitch = s.pitch; p.roll = s.roll;
  p.stanceYaw = s.stanceYaw || 0;
  p.gx = s.ground.gx || 0; p.gz = s.ground.gz || 0;
  p.grounded = s.grounded; p.charge = s.charge || 0;
  p.braking = s.braking || 0; p.pivoting = s.pivoting || 0;
  p.steer = s.steer || 0; p.v = s.v || 0;
  p.hasQuat = !!s.hasQuat;
  p.qx = s.qx || 0; p.qy = s.qy || 0; p.qz = s.qz || 0; p.qw = s.qw ?? 1;
  p.torsoY = s.torsoY ?? 0.9;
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

// Exact Unity CheckTricks base values (PlayerMove.cs)
export const UNITY_TRICK_VALUES = {
  'RIGHT SWITCH': 100,
  'BACKHAND 180': 100,
  'LEFTSIDE AGDG': 200,
  'RIGHT LUDUM DARE': 200,
  'NECK SNAPPER': 600,
  'BALLS OF STEEL': 600,
  'FRONTSIDE FLIPPER': 140,
  'BACKWARD FLIPPER': 140,
  'LEFTSIDE TORNADO': 140,
  'LEFTSIDE DOLPHIN': 140,
  'WEATHER CHECKIN': 120,
  'HEADBANG': 120,
  'NOPE WRONG WAY': 100,
  'NOT THIS WAY EITHER': 100,
  'FORWARD IS TOO MAINSTREAM': 50,
  'SMOOTH LANDING': 50
};

export function newRun(map, seed = 29, at = NORMAL_START, collect = false, physics = 'classic', version) {
  const defaultVer = physics === 'classic' ? 1 : (physics === 'unity' ? 7 : 5);
  const effVer = version ?? defaultVer;
  const useUnity = physics === 'unity' || (effVer >= 6 && physics !== 'classic');
  const effPhysics = physics === 'classic' ? 'classic' : (useUnity ? 'unity' : physics);
  const jitter = useUnity && seed === 0 ? 0 : 1;
  const x = at[0] + jitter * ((seed * 17) % 9 - 4) * .25, z = at[1] + jitter * ((seed * 13) % 9 - 4) * .25;
  const ground = {}; map.floor(x, z, at[3] ?? 5.6, ground);
  const yaw = at[2] + jitter * ((seed * 7) % 19 - 9) * .021;
  const startY = ground.y > -900 ? ground.y : (at[3] ?? 4.5);

  const qU = new Float64Array(4);
  qAxisAngle(qU, 0, 1, 0, -yaw); // Unity yaw = -Three.js yaw
  const prevTrickQ = new Float64Array(qU);
  const trickSphereQ = new Float64Array(qU);
  const surfaceRotU = new Float64Array([0, 0, 0, 1]);

  const s = {
    x, z, y: startY, yaw,
    x0: x, y0: startY, z0: z, yaw0: yaw, type0: ground.type, id0: ground.id, slope0: 0, uphill0: 0, deckDist0: 8, v0: 0,
    kind: 0, drop: 0, rise: 0, airAngle: 0, angle0: 0, ollie: false, airHitWall: false,
    pitch: 0, roll: 0, steer: 0,
    switchStance: false, takeoffSwitch: false, stanceYaw: 0, stanceYaw0: 0,
    braking: 0, pivoting: 0, pushing: 0, straightTicks: 0, takeoffStraight: 0, setupTimer: 0, loopYaw: 0,
    wallBounceTimer: 0, wallBounceCd: 0, wallPenaltyCd: 0, wasStopped: false,
    surfaceId: ground.id, surfaceDist: 8, hillDistance: 0, visitedHills: false, returnedToPark: false, minZ: z,
    v: 0, vy: 0, vx: 0, vz: 0, air: 0, cool: 0, score: 0, frame: 0, slope: 0, grounded: true,
    // Exact Unity PlayerMove state:
    hasQuat: useUnity, qU, prevTrickQ, trickSphereQ, surfaceRotU,
    qx: -qU[0], qy: -qU[1], qz: qU[2], qw: qU[3], torsoY: 0.9,
    hAxis: 0, vAxis: 0, prevJumpHeld: false, jumpChargeTicks: 0, jumpHeight: 0, jumping: false,
    acceleration: 0, currentSpeed: 0, currentTurnSpeed: 20, angleDifference: 0,
    velUx: 0, velUy: 0, velUz: 0, airVelUx: 0, airVelUy: 0, airVelUz: 0, ctrlVx: 0, ctrlVy: 0, ctrlVz: 0,
    trackingTricks: false, trickBlocks: [], combo: 0, lastComboFrame: -10000, staleTricks: new Set(), wallHitLock: 0,
    ground, airSurface: {}, modelIn: new Float64Array(INPUTS), action: new Float64Array(OUTPUTS),
    seen: new Set(), repeat: new Map(), spotRepeat: new Map(), obstacleRepeat: new Set(),
    events: collect ? [] : null, notableEvents: [], lastEvent: null,
    streak: 0, streakRegion: null, streakTime: 0, lastLedge: -10000, lastLedgeId: '', lastCarve: -10000, lastTrickFrame: -10000,
    circuitLedges: new Set(), usedAerialTricks: new Set(), globalTrickRepeat: new Map(), styledLedges: new Set(), styledLedgeTricks: new Set(), pendingStyledLedges: new Set(), pendingStyledTricks: new Set(), featureTrickPairs: new Set(), routeZones: new Set(), visitedEastSky: false, flipDir: -1, spinDir: 1, unstuckTicks: 0, stalledTicks: 0,
    counts: {
      tricks: 0, ledges: 0, stepUps: 0, highPlatforms: 0, carves: 0, uphillCarves: 0, downhillCarves: 0,
      parkReturns: 0, bails: 0, circuits: 0, distinctLedgeCircuits: 0, dualLedgeStyleCarves: 0, gaps: 0, ramps: 0, doubles: 0, setups: 0, switches: 0,
      wallBumps: 0, lowWallTicks: 0, wallBounces: 0, overtricks: 0, stops: 0, distance: 0
    },
    safe: [x, z, startY], hillBand: 0, lastHill: 0, carveLine: {}, seed, at, physics: effPhysics, version: effVer, origin: id(x, z), prev: null
  };
  if (useUnity) syncThreeTransformFromUnityQuat(s);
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
  s.counts.bails++; s.cool = s.physics === 'unity' ? 105 : 43; s.grounded = false;
  resetCarve(s.carveLine); s.lastLedge = -10000; s.lastLedgeId = ''; s.streak = 0; s.setupTimer = 0; s.braking = 0; s.pivoting = 0; s.steer = 0; s.pushing = 0;
  s.wallBounceTimer = 0; s.airHitWall = false;
  if (s.physics === 'unity') {
    if ((s.unstuckTicks || 0) > 0) s.unstuckTicks--;
    if (s.grounded && s.currentSpeed < 0.45 && (s.unstuckTicks || 0) <= 0) {
      s.stalledTicks = (s.stalledTicks || 0) + 1;
    } else {
      s.stalledTicks = 0;
    }
    s.jumping = false; s.jumpHeight = 0; s.jumpChargeTicks = 0; s.trackingTricks = false;
    s.trickBlocks.length = 0; s.combo = 0; s.staleTricks.clear();
    s.acceleration = 0; s.velUx = s.velUy = s.velUz = 0; s.airVelUx = s.airVelUy = s.airVelUz = 0;
  }
  reward(s, 'Bail', s.physics === 'classic' ? -55 : -120);
}

function penalizeLowWallBump(s, pts = -42, tickWeight = 2) {
  s.counts.lowWallTicks += tickWeight;
  s.wallBounceTimer = 0;
  if (s.wallPenaltyCd <= 0) {
    s.counts.wallBumps++;
    s.wallPenaltyCd = s.physics === 'unity' ? 45 : 18;
    reward(s, 'Wall bump', pts);
  }
}

// --- Exact PlayerMove.SpinChecker + CheckTricks against the 26 TrickSphere OBBs ---
export function spinCheckerUnity(s, trickSphere, force = false) {
  if (!trickSphere || !trickSphere.length) return;
  const angleDeg = qAngleDeg(s.qU, s.prevTrickQ);
  if (!force && angleDeg < 3.5) return;
  const steps = Math.max(1, Math.ceil(angleDeg / 5));
  const blocks = s.trickBlocks;
  const startStep = s.trackingTricks ? 1 : 0;
  for (let step = startStep; step <= steps; step++) {
    qSlerp(_qA, s.prevTrickQ, s.qU, step / steps);
    // Transform world ray into TrickSphere local space (TrickSphere.rotation = trickSphereQ at takeoff)
    qMulInvA(_qB, s.trickSphereQ, _qA);
    qForwardU(_qB, _v3a);
    const dx = _v3a[0], dy = _v3a[1], dz = _v3a[2];
    let bestName = null, bestDot = -1;
    for (let i = 0; i < trickSphere.length; i++) {
      const b = trickSphere[i], m = b.inv;
      const rdx = m[0] * dx + m[4] * dy + m[8] * dz;
      const rdy = m[1] * dx + m[5] * dy + m[9] * dz;
      const rdz = m[2] * dx + m[6] * dy + m[10] * dz;
      let tMin = 0, tMax = 1e9;
      if (Math.abs(rdx) < 1e-8) { if (Math.abs(b.ox) > b.hx) continue; }
      else { const inv = 1 / rdx; let t1 = (-b.hx - b.ox) * inv, t2 = (b.hx - b.ox) * inv; if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; } if (t1 > tMin) tMin = t1; if (t2 < tMax) tMax = t2; if (tMin > tMax) continue; }
      if (Math.abs(rdy) < 1e-8) { if (Math.abs(b.oy) > b.hy) continue; }
      else { const inv = 1 / rdy; let t1 = (-b.hy - b.oy) * inv, t2 = (b.hy - b.oy) * inv; if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; } if (t1 > tMin) tMin = t1; if (t2 < tMax) tMax = t2; if (tMin > tMax) continue; }
      if (Math.abs(rdz) < 1e-8) { if (Math.abs(b.oz) > b.hz) continue; }
      else { const inv = 1 / rdz; let t1 = (-b.hz - b.oz) * inv, t2 = (b.hz - b.oz) * inv; if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; } if (t1 > tMin) tMin = t1; if (t2 < tMax) tMax = t2; if (tMin > tMax) continue; }
      const dot = dx * b.dirX + dy * b.dirY + dz * b.dirZ;
      if (dot > bestDot) { bestDot = dot; bestName = b.name; }
    }
    if (bestName !== null && !blocks.includes(bestName)) {
      blocks.push(bestName);
    }
  }
  s.trackingTricks = true;
  s.prevTrickQ[0] = s.qU[0]; s.prevTrickQ[1] = s.qU[1]; s.prevTrickQ[2] = s.qU[2]; s.prevTrickQ[3] = s.qU[3];
}

export function detectTrickNamesUnity(blocks) {
  const has = z => blocks.includes(z);
  const idx = z => blocks.indexOf(z);
  const detected = [];
  if (has('Front') && has('FrontRight') && has('Right') && (has('BackRight') || has('BackLeft')) && has('Back')) detected.push('RIGHT SWITCH');
  if (has('Front') && has('FrontLeft') && has('Left') && has('BackLeft') && has('Back')) detected.push('BACKHAND 180');
  if (has('Front') && has('FrontLeft') && has('Left') && has('BackLeft') && has('Back') && has('BackRight') && has('Right') && has('FrontRight')) {
    detected.push(idx('FrontLeft') < idx('BackLeft') ? 'LEFTSIDE AGDG' : 'RIGHT LUDUM DARE');
  }
  if (has('Front') && has('TopFront') && has('Top') && has('TopBack') && has('Back') && has('DownBack') && has('Down') && has('FrontDown')) {
    detected.push(idx('TopFront') < idx('TopBack') ? 'NECK SNAPPER' : 'BALLS OF STEEL');
  }
  if (has('Front') && has('FrontDownRight') && has('DownRight') && has('DownBackRight') && has('Back') && has('BackLeft') && has('FrontLeft')) {
    detected.push(idx('FrontDownRight') < idx('BackLeft') ? 'FRONTSIDE FLIPPER' : 'BACKWARD FLIPPER');
  }
  if (has('Front') && has('FrontDownLeft') && has('DownBottomLeft') && has('DownBackLeft') && has('Back') && has('FrontRight')) {
    detected.push(idx('FrontDownLeft') < idx('FrontRight') ? 'LEFTSIDE TORNADO' : 'LEFTSIDE DOLPHIN');
  }
  if (has('Front') && has('TopFront') && has('Top') && !has('TopBack') && !has('Back') && !has('DownBack') && !has('Down') && !has('FrontDown')) {
    detected.push('WEATHER CHECKIN');
  }
  if (has('Front') && !has('TopFront') && !has('Top') && !has('TopBack') && !has('Back') && !has('DownBack') && has('Down') && has('FrontDown')) {
    detected.push('HEADBANG');
  }
  if (has('Front') && has('FrontRight') && has('Right') && !has('BackLeft') && !has('Back')) detected.push('NOPE WRONG WAY');
  if (has('Front') && has('FrontLeft') && has('Left') && !has('BackLeft') && !has('Back')) detected.push('NOT THIS WAY EITHER');
  return detected;
}

const FULL_TRICK_PRIORITY = [
  'NECK SNAPPER', 'BALLS OF STEEL',
  'LEFTSIDE TORNADO', 'LEFTSIDE DOLPHIN',
  'FRONTSIDE FLIPPER', 'BACKWARD FLIPPER',
  'LEFTSIDE AGDG', 'RIGHT LUDUM DARE',
  'BACKHAND 180', 'RIGHT SWITCH'
];

export const TRICK_MECHANIC_FAMILIES = Object.freeze({
  'NECK SNAPPER': 'pitch_flip_360',
  'BALLS OF STEEL': 'pitch_flip_360',
  'FRONT FLIP': 'pitch_flip_360',
  'BACKFLIP': 'pitch_flip_360',
  'LEFTSIDE TORNADO': 'twist_flip_roll',
  'LEFTSIDE DOLPHIN': 'twist_flip_roll',
  'FRONTSIDE FLIPPER': 'diag_flip_180',
  'BACKWARD FLIPPER': 'diag_flip_180',
  'LEFTSIDE AGDG': 'yaw_spin_360',
  'RIGHT LUDUM DARE': 'yaw_spin_360',
  'FRONTSIDE 360': 'yaw_spin_360',
  'BACKSIDE 360': 'yaw_spin_360',
  'RIGHT SWITCH': 'yaw_spin_180',
  'BACKHAND 180': 'yaw_spin_180',
  'FRONTSIDE 180': 'yaw_spin_180',
  'BACKSIDE 180': 'yaw_spin_180',
  'WEATHER CHECKIN': 'half_pitch_check',
  'HEADBANG': 'half_pitch_check',
  'NOPE WRONG WAY': 'half_yaw_check',
  'NOT THIS WAY EITHER': 'half_yaw_check'
});

export function trickMechanicFamily(trickName) {
  if (!trickName) return null;
  const stripped = String(trickName).trim().replace(/^(?:DOUBLE|TRIPLE)\s+/i, '').toUpperCase();
  return TRICK_MECHANIC_FAMILIES[stripped] ?? stripped;
}

export function landedUnity(s, switchedOnLand, smoothSlopeLanding, primaryOverride = null) {
  const detected = detectTrickNamesUnity(s.trickBlocks);
  s.trickBlocks.length = 0;
  const airSec = s.air * UNITY_DT;
  const airLegacyEq = s.air * (UNITY_DT / DT); // normalized to 40Hz tick units for line.mjs helpers
  const d = Math.hypot(s.x - s.x0, s.z - s.z0), drop = s.y0 - s.y, stepUp = s.y - s.y0;
  if (airSec < 0.20 || d < 2.2 || s.v0 < 4.2) return;

  const isV8 = (s.version ?? 7) >= 8;
  const isV10 = (s.version ?? 7) >= 10;
  const landingSlope = Math.hypot(s.ground.gx, s.ground.gz);
  const mount = !s.airHitWall && ledgeMount({
    ollie: s.ollie, air: airLegacyEq, distance: d, rise: s.rise, stepUp,
    landingType: s.ground.type, takeoffId: s.id0, landingId: s.ground.id, landingSlope, speed: s.v0
  });
  const ledgeDropGeom = !mount && ledgeJump({ ollie: s.ollie, air: airLegacyEq, distance: d, rise: s.rise, drop, takeoffType: s.type0, takeoffId: s.id0, landingId: s.ground.id, speed: s.v0 });
  const ramp = !mount && rampLaunch({ ollie: s.ollie, air: airLegacyEq, distance: d, rise: s.rise, drop, uphillSlope: s.uphill0, takeoffSlope: s.slope0, takeoffType: s.type0, speed: s.v0 });
  const ledge = !ramp && ledgeDropGeom;
  const gap = !mount && !ramp && !ledge && d > 9.5 && (s.rise > 1.15 || drop > .85) && s.id0 !== s.ground.id;
  const onFeature = mount || ramp || ledge || gap;
  const loopMult = loopMultiplier(s.loopYaw);

  // Pick highest-tier full OG trick detected by TrickSphere (ignoring partial 90-degree wiggles on flat ground)
  let primary = primaryOverride || null;
  if (!primary) {
    for (const cand of FULL_TRICK_PRIORITY) {
      if (detected.includes(cand)) { primary = cand; break; }
    }
  }
  if (!primary && switchedOnLand) {
    primary = 'FORWARD IS TOO MAINSTREAM';
  }
  const basePrimary = primary ? primary.replace(/^(?:DOUBLE|TRIPLE)\s+/i, '') : null;
  const isDoubleFlip = /^DOUBLE\s+/i.test(primary || '') ||
    ((basePrimary === 'NECK SNAPPER' || basePrimary === 'BALLS OF STEEL') && s.totalPitchDeg >= 630);
  if (isDoubleFlip && primary && !/^DOUBLE\s+/i.test(primary)) primary = 'DOUBLE ' + primary;

  if (!onFeature) {
    if (primary === 'BACKHAND 180' || primary === 'RIGHT SWITCH' || primary === 'FORWARD IS TOO MAINSTREAM') {
      const since = s.frame - s.lastTrickFrame;
      if (since < 300 || s.counts.setups >= 1) {
        s.counts.overtricks++;
        s.lastTrickFrame = s.frame;
        return;
      }
      const flatRepeat = trickPayout(s.repeat, 'flat', isV10 ? trickMechanicFamily(primary) : primary);
      const spot = fresh(s.spotRepeat, id(s.x0, s.z0) + '|setup', 2.2);
      const pts = 25 * flatRepeat * spot * loopMult;
      s.setupTimer = 350;
      s.counts.setups++;
      s.counts.tricks++;
      if (switchedOnLand) s.counts.switches++;
      s.lastTrickFrame = s.frame;
      if (pts >= 8) reward(s, primary, pts);
    } else if (primary || detected.length > 0) {
      s.counts.overtricks++;
      s.lastTrickFrame = s.frame;
    }
    return;
  }

  const trickLabel = primary || (mount ? 'CLEAN HOP' : smoothSlopeLanding ? 'SMOOTH LANDING' : 'CLEAN AIR');
  const baseTrick = primary ? primary.replace(/^DOUBLE /, '') : null;
  const trickFamily = baseTrick ? trickMechanicFamily(baseTrick) : null;
  const highCentralLand = mount && HIGH_CENTRAL_IDS.has(s.ground.id);
  const highCentralDrop = !mount && HIGH_CENTRAL_IDS.has(s.id0) && !HIGH_CENTRAL_IDS.has(s.ground.id) && drop >= 1.2;
  const context = mount ? 'stepup' : ramp ? 'ramp' : ledge ? 'ledge' : 'gap';
  const obsKey = (s.id0 || id(s.x0, s.z0)) + '->' + ((mount || ledge || gap || (isV10 && ledgeDropGeom)) ? s.ground.id : context);
  const obsFresh = fresh(s.spotRepeat, obsKey, 1.55);
  const distinct = trickPayout(s.repeat, context, isV10 ? (trickFamily || trickLabel) : trickLabel);
  const firstObstacleBonus = s.id0 && !s.obstacleRepeat.has(s.id0) ? 1.24 : 1.0;
  if (s.id0) s.obstacleRepeat.add(s.id0);
  let highPieceBonus = 1.0;
  if (highCentralLand) {
    const hiKey = 'hi:' + s.ground.id;
    highPieceBonus = s.obstacleRepeat.has(hiKey) ? 1.22 : 1.55;
    s.obstacleRepeat.add(hiKey);
  } else if (highCentralDrop) {
    highPieceBonus = 1.28;
  }

  const isParkReturnSend = s.visitedHills && s.z > 2 && (s.type0 === 1 || mount);
  const returnMult = isParkReturnSend ? 1.35 : 1.0;
  const deckRideFactor = ledge ? clamp((s.deckDist0 - 1.5) / 5.5, 0.28, isV8 ? 1.0 : 1.18) : 1.0;
  const rampLipBonus = ramp ? (1.15 + 0.35 * clamp(s.uphill0 / 0.55, 0, 1)) : 1.0;
  const speedMult = mount
    ? (0.94 + 0.36 * clamp((s.v0 - 6.5) / 11.5, 0, 1))
    : (0.76 + 0.68 * clamp((s.v0 - 9.0) / 11.5, 0, 1));
  const setupMult = s.setupTimer > 0 ? 1.15 : 1.0;
  const switchMult = (s.takeoffSwitch || switchedOnLand) ? 1.12 : 1.0;
  const smoothMult = smoothSlopeLanding ? 1.14 : 1.0;

  let pacingMult = 1.0;
  const sinceTrick = s.frame - s.lastTrickFrame;
  if (sinceTrick < 170 && !highCentralLand && !highCentralDrop) {
    pacingMult = 0.48 + 0.52 * clamp(sinceTrick / 170, 0, 1);
    if (sinceTrick < 115) s.counts.overtricks++;
  } else if (sinceTrick >= 220 && !isV8) {
    pacingMult = 1.10;
  }

  let bounceMult = 1.0;
  const usedWallBounce = s.wallBounceTimer > 0 && s.v0 >= 11.0 && !s.airHitWall && (!isV8 || (s.counts.wallBounces || 0) < 2);
  if (usedWallBounce) {
    bounceMult = 1 + 0.16 * fresh(s.repeat, 'wallbounce', 0.85);
    s.counts.wallBounces++;
    s.wallBounceTimer = 0;
  }

  const airBonus = clamp((airSec - 0.35) / 0.95, 0, 1.45) * 85;
  s.setupTimer = 0;

  // Grounded GloveGames-scale trick scoring without compounding multiplier inflation:
  // untricked feature hops earn modest clearance credit; real flips/spins & ledge drops earn authentic base values.
  const unityVal = isDoubleFlip ? 650
    : (basePrimary === 'NECK SNAPPER' || basePrimary === 'BALLS OF STEEL') ? 420
    : (basePrimary === 'LEFTSIDE TORNADO' || basePrimary === 'LEFTSIDE DOLPHIN' || basePrimary === 'FRONTSIDE FLIPPER' || basePrimary === 'BACKWARD FLIPPER') ? 220
    : (basePrimary === 'LEFTSIDE AGDG' || basePrimary === 'RIGHT LUDUM DARE') ? 200
    : primary ? 100
    : (highCentralLand ? 55 : (mount || smoothSlopeLanding) ? 40 : 25);
  const featureAdd = (highCentralDrop ? 65 : highCentralLand ? 55 : ledge ? 45 : mount ? 35 : ramp ? 35 : 25) * (primary ? 1.0 : 0.45);
  const trickAirBonus = primary ? clamp((airSec - 0.35) / 0.95, 0, 1.0) * 40 : 0;
  const lineAccent = (highCentralDrop ? 1.18 : (ledge || highCentralLand) ? 1.12 : 1.0) *
    (isParkReturnSend ? 1.08 : 1.0) * ((s.takeoffSwitch || switchedOnLand) ? 1.08 : 1.0) * (smoothSlopeLanding ? 1.05 : 1.0);
  let globalTrickDecay = 1.0;
  const globalTrickKey = isV10 ? trickFamily : baseTrick;
  if (isV8 && globalTrickKey) {
    const prevGlobal = s.globalTrickRepeat?.get(globalTrickKey) ?? 0;
    s.globalTrickRepeat?.set(globalTrickKey, prevGlobal + 1);
    globalTrickDecay = 1 / (1 + 0.65 * prevGlobal * prevGlobal);
  }
  const ledgeSrcDecay = (isV8 && (ledge || highCentralDrop || (isV10 && ledgeDropGeom)))
    ? fresh(s.spotRepeat, 'ledgeSrc:' + (s.id0 || id(s.x0, s.z0)), 2.2)
    : 1.0;
  const pts = (unityVal + featureAdd + trickAirBonus) * lineAccent * deckRideFactor * distinct * globalTrickDecay * ledgeSrcDecay * obsFresh * pacingMult * bounceMult * loopMult;

  if (baseTrick) {
    const trackedTrick = isV10 ? trickFamily : baseTrick;
    s.usedAerialTricks?.add(trackedTrick);
    if (s.ollie && !s.airHitWall) {
      const featKey = s.id0 || (mount ? s.ground.id : id(s.x0, s.z0));
      s.featureTrickPairs?.add(`${featKey}:${trackedTrick}`);
      s.routeZones?.add(s.x0 < 28 ? 'west' : s.x0 <= 64 ? 'central' : 'east');
    }
    if ((ledge || highCentralDrop) && s.ollie) {
      const ledgeIdKey = s.id0 || id(s.x0, s.z0);
      s.styledLedges?.add(ledgeIdKey);
      s.styledLedgeTricks?.add(trackedTrick);
      s.pendingStyledLedges?.add(ledgeIdKey);
      s.pendingStyledTricks?.add(trackedTrick);
    }
  }
  if (mount) {
    s.counts.stepUps++;
    s.counts.ledges++;
    if (highCentralLand) s.counts.highPlatforms++;
  } else if (ledge) {
    s.counts.ledges++;
    if (s.ollie) { s.lastLedge = s.frame; s.lastLedgeId = s.id0 || ''; }
  }
  if (highCentralDrop && s.ollie) { s.lastLedge = s.frame; s.lastLedgeId = s.id0 || ''; }
  if (gap) s.counts.gaps++;
  if (ramp) s.counts.ramps++;
  if (isParkReturnSend) s.counts.parkReturns++;
  if (isDoubleFlip) s.counts.doubles++;
  if (s.takeoffSwitch || switchedOnLand) s.counts.switches++;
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

function recordUnityTakeoff(s, ollie) {
  resetCarve(s.carveLine);
  s.air = 0; s.airHitWall = false; s.totalPitchDeg = 0; s.totalYawDeg = 0; s.flipGoalDeg = 0; s.spinGoalDeg = 0; s.didStartSpin = false; s.didAirSpin = false;
  s.x0 = s.x; s.y0 = s.y; s.z0 = s.z; s.yaw0 = s.yaw;
  s.type0 = s.ground.type; s.id0 = s.ground.id;
  s.slope0 = Math.hypot(s.ground.gx, s.ground.gz);
  const signAcc = s.acceleration < 0 ? -1 : 1;
  qForwardU(s.qU, _v3a);
  const fxT = _v3a[0] * signAcc, fzT = -_v3a[2] * signAcc;
  s.uphill0 = Math.max(0, s.ground.gx * fxT + s.ground.gz * fzT);
  s.deckDist0 = s.surfaceDist;
  s.v0 = s.currentSpeed;
  s.drop = 0; s.rise = 0; s.ollie = ollie;
  s.takeoffSwitch = s.acceleration < 0;
}

// Exact 100 Hz (0.01s) port of Unity PlayerMove.FixedUpdate + FaceFloorNormal + OnControllerColliderHit
function moveUnity(s, map, action, botEnabled = true) {
  snapPrev(s);
  s.frame++;
  const { floor } = map;
  const blocked = map.blocked ?? (() => false);
  const strictParity = !botEnabled || (s.version ?? 7) >= 8;
  const defaultStepUp = strictParity ? 0.25 : 0.48;
  const inBounds = (tx, tz) => tx >= -25.2 && tx <= 120.2 && tz >= -159.8 && tz <= 82.6;
  const wallBlocked = (tx, tz, ty, fx, fz, stepUp = defaultStepUp) => !inBounds(tx, tz) || blocked(tx, tz, ty, fx, fz, stepUp, strictParity ? 1.50 : 1.45);
  const ceiling = map.ceiling ?? (() => Infinity);
  const [power, turn, hop] = action;
  s.steer = turn;
  if (s.setupTimer > 0) s.setupTimer--;
  if (s.wallBounceTimer > 0) s.wallBounceTimer--;
  if (s.wallBounceCd > 0) s.wallBounceCd--;
  if (s.wallPenaltyCd > 0) s.wallPenaltyCd--;
  if (s.wallHitLock > 0) s.wallHitLock--;

  if (s.cool > 0) {
    s.cool--;
    qRotateLocalX(s.qU, 0.08);
    qRotateLocalY(s.qU, 0.06);
    syncThreeTransformFromUnityQuat(s);
    if (!s.cool) {
      [s.x, s.z, s.y] = s.safe;
      floor(s.x, s.z, s.y + 1.2, s.ground);
      if (s.ground.y > -900) s.y = s.ground.y;
      s.yaw = wrap((s.yaw0 ?? s.yaw) + 0.58);
      qAxisAngle(s.qU, 0, 1, 0, -s.yaw);
      s.prevTrickQ.set(s.qU);
      s.trickSphereQ.set(s.qU);
      s.v = s.currentSpeed = 0; s.acceleration = 0; s.ctrlVx = s.ctrlVy = s.ctrlVz = 0;
      s.hAxis = 0; s.vAxis = 0; s.prevJumpHeld = false; s.jumpHeight = 0; s.jumping = false;
      s.torsoY = 0.9; s.grounded = true; s.switchStance = false;
      s.surfaceId = s.ground.id; s.surfaceDist = 0;
      syncThreeTransformFromUnityQuat(s);
      snapPrev(s);
    }
    return;
  }

  // JustInCase: killHeight = -5 on Player.position.y (yFeet < -6.06)
  if (s.y < -6.06) {
    bail(s);
    return;
  }

  // Exact Unity InputManager axis smoothing: airborne uses crisp {-1, 0, +1} keyboard targets
  // so every flip/spin runs at strictly constant angular velocity (217.8 deg/s pitch, 220 deg/s yaw).
  const hTarget = !s.grounded
    ? (Math.abs(turn) > 0.42 ? -Math.sign(turn) : 0)
    : -clamp(turn, -1, 1);
  if (Math.abs(hTarget) > 0.001) {
    if (s.hAxis * hTarget < 0) s.hAxis = 0;
    s.hAxis = hTarget > s.hAxis ? Math.min(hTarget, s.hAxis + 8 * UNITY_DT) : Math.max(hTarget, s.hAxis - 8 * UNITY_DT);
  } else {
    s.hAxis = s.hAxis > 0 ? Math.max(0, s.hAxis - 8 * UNITY_DT) : Math.min(0, s.hAxis + 8 * UNITY_DT);
  }
  const vTarget = Math.abs(power) > 0.20 ? Math.sign(power) : 0;
  if (vTarget !== 0) {
    if (s.vAxis * vTarget < 0) s.vAxis = 0;
    s.vAxis = vTarget > s.vAxis ? Math.min(vTarget, s.vAxis + 30 * UNITY_DT) : Math.max(vTarget, s.vAxis - 30 * UNITY_DT);
  } else {
    s.vAxis = s.vAxis > 0 ? Math.max(0, s.vAxis - 30 * UNITY_DT) : Math.min(0, s.vAxis + 30 * UNITY_DT);
  }

  const rawJump = hop > 0.24;
  // Strict PlayerMove.cs parity for solo human & v8+ runs; preserved 16-tick release cadence for archived v6/v7 bots.
  const jumpHeld = rawJump && !(!strictParity && s.grounded && s.jumpChargeTicks >= 16);
  const jumpReleased = !jumpHeld && s.prevJumpHeld;
  s.prevJumpHeld = jumpHeld;

  const accel = s.vAxis * 0.11 * UNITY_DT;
  s.pushing = (s.grounded && Math.abs(accel) > 1e-6) ? Math.abs(s.vAxis) : 0;
  s.braking = (s.grounded && s.acceleration * s.vAxis < -0.01) ? Math.abs(s.vAxis) : 0;
  s.currentSpeed = Math.hypot(s.ctrlVx, s.ctrlVz);
  s.v = s.currentSpeed;

  if (s.frame > 60 && s.grounded) {
    if (s.currentSpeed < 1.2 && !s.wasStopped) { s.wasStopped = true; s.counts.stops++; }
    else if (s.currentSpeed > 4.5) s.wasStopped = false;
  }

  if (s.grounded) {
    if (s.trackingTricks) {
      spinCheckerUnity(s, map.trickSphere, true);
    }
    s.trackingTricks = false;
    s.prevTrickQ.set(s.qU);
    s.trickSphereQ.set(s.qU);

    qForwardU(s.qU, _v3a);
    s.velUx = _v3a[0] * s.acceleration;
    s.velUy = _v3a[1] * s.acceleration;
    s.velUz = _v3a[2] * s.acceleration;

    const airSq = s.airVelUx * s.airVelUx + s.airVelUy * s.airVelUy + s.airVelUz * s.airVelUz;
    if (airSq > 1e-10) {
      const signAcc = s.acceleration >= 0 ? 1 : -1;
      const dirX = _v3a[0] * signAcc, dirY = _v3a[1] * signAcc, dirZ = _v3a[2] * signAcc;
      const denom = Math.sqrt(airSq * (dirX * dirX + dirY * dirY + dirZ * dirZ)) || 1;
      const cosAng = clamp((dirX * s.airVelUx + dirY * s.airVelUy + dirZ * s.airVelUz) / denom, -1, 1);
      const angDeg = Math.acos(cosAng) * RAD2DEG;
      if (angDeg > 60 && angDeg < 120 && s.currentSpeed > 15) {
        bail(s);
        return;
      }
      const switchedOnLand = angDeg > 120 && angDeg <= 180;
      if (switchedOnLand) {
        s.acceleration = -s.acceleration;
      }
      s.switchStance = s.acceleration < 0;
      const gSlopeDeg = Math.atan(Math.hypot(s.ground.gx, s.ground.gz)) * RAD2DEG;
      const smoothSlope = gSlopeDeg > 6 && s.angleDifference < 10;
      s.airVelUx = s.airVelUy = s.airVelUz = 0;
      landedUnity(s, switchedOnLand, smoothSlope);
    }
    s.acceleration = (s.acceleration + accel) * 0.995;
    s.switchStance = s.acceleration < -1e-4;
  } else {
    s.air++;
    spinCheckerUnity(s, map.trickSphere);
    if (s.airVelUx * s.airVelUx + s.airVelUy * s.airVelUy + s.airVelUz * s.airVelUz < 1e-10) {
      qForwardU(s.qU, _v3a);
      s.airVelUx = _v3a[0] * s.acceleration;
      s.airVelUy = _v3a[1] * s.acceleration;
      s.airVelUz = _v3a[2] * s.acceleration;
    }
    s.velUx = s.airVelUx;
    s.velUz = s.airVelUz;
  }

  // Exact PlayerMove turning: uses previous currentTurnSpeed, then updates currentTurnSpeed (20 * min(speed3D, 10) grounded, 220 airborne)
  const prevTurnSpeed = s.currentTurnSpeed;
  s.currentTurnSpeed = s.grounded ? 20 : 220;
  const turnDeg = UNITY_DT * s.hAxis * prevTurnSpeed;
  if (s.grounded) {
    const speed3D = Math.hypot(s.ctrlVx, s.ctrlVy, s.ctrlVz);
    s.currentTurnSpeed = s.currentTurnSpeed * Math.min(speed3D, 10);
    // Scale loop meter rate by (UNITY_DT / DT) = 0.4 so anti-circle decay matches 40Hz calibration
    s.loopYaw = updateLoopMeter(s.loopYaw, -turnDeg * DEG2RAD, s.currentSpeed);
  }
  if (turnDeg !== 0) {
    qRotateLocalY(s.qU, turnDeg * DEG2RAD);
    if (!s.grounded) s.totalYawDeg = (s.totalYawDeg || 0) + Math.abs(turnDeg);
  }

  // Gravity & downward ground-snap
  if (s.grounded) {
    s.velUy += -0.15;
  } else {
    s.velUy -= 0.25 * UNITY_DT;
  }

  // Torso scale interpolation + Jump crouch & release
  const targetTorsoY = Math.max(0.5, 0.9 + s.ctrlVy / 60);
  s.torsoY += (targetTorsoY - s.torsoY) * Math.min(1, 25 * UNITY_DT);
  if (s.grounded) {
    if (jumpHeld) {
      s.jumpHeight = Math.min(0.15, s.jumpHeight + 0.01);
      s.torsoY = 1.0 - 1.5 * s.jumpHeight;
      s.jumpChargeTicks++;
      s.charge = (s.jumpHeight / 0.15) * 8;
    } else if (jumpReleased && s.jumpHeight > 0) {
      s.jumping = true;
      s.velUy = (s.velUy < 0 ? 0 : s.velUy * 3) + s.jumpHeight;
      s.torsoY = 0.9;
      s.jumpChargeTicks = 0;
      s.charge = 0;
      recordUnityTakeoff(s, true);
    } else {
      s.jumping = false;
      s.jumpChargeTicks = 0;
      s.charge = 0;
    }
  } else {
    s.jumpHeight = 0;
    s.jumpChargeTicks = 0;
    s.charge = 0;
  }

  // CONSTANT-RATE AERIAL PITCH ROTATION (217.8 deg/s at full Vertical input, exact PlayerMove.cs line 3574!)
  if (s.jumping) {
    const pitchDeg = accel * 220 * 9;
    if (pitchDeg !== 0) {
      qRotateLocalX(s.qU, pitchDeg * DEG2RAD);
      s.totalPitchDeg = (s.totalPitchDeg || 0) + Math.abs(pitchDeg);
    }
  }

  // Exact FaceFloorNormal(): 1.5m downward raycast from Player.position (only hits surfaces at/below feet when airborne)
  const nearFloor = s.grounded ? s.ground : (s.y > 17.2 ? null : floor(s.x, s.z, s.y + 0.06, s.airSurface));
  if (nearFloor && nearFloor.y >= s.y - 0.44 && nearFloor.y > -900) {
    const nLen = Math.hypot(nearFloor.gx, 1, nearFloor.gz);
    const nxU = -nearFloor.gx / nLen, nyU = 1 / nLen, nzU = nearFloor.gz / nLen;
    qFromUpToNormalU(s.surfaceRotU, nxU, nyU, nzU);
    const eulerY = qUnityEulerYRad(s.qU);
    qAxisAngle(_qA, 0, 1, 0, eulerY);
    qMul(_qB, s.surfaceRotU, _qA);
    qSlerp(_qC, s.qU, _qB, 0.13);
    s.qU[0] = _qC[0]; s.qU[1] = _qC[1]; s.qU[2] = _qC[2]; s.qU[3] = _qC[3];
    s.angleDifference = qAngleDeg(_qB, s.qU);
    if (s.angleDifference > 55) {
      bail(s);
      return;
    }
    s.velUx += nxU * 0.05;
    s.velUz += nzU * 0.05;
  }

  // CharacterController.Move(velU): convert Unity displacement (velUx, velUy, velUz) -> Three.js (dx, dy, -velUz)
  const oldX = s.x, oldY = s.y, oldZ = s.z, wasGrounded = s.grounded;
  let dx = s.velUx, dy = s.velUy, dz = -s.velUz;
  let nx = oldX + dx, ny = oldY + dy, nz = oldZ + dz;

  if (dy > 0) {
    const ceilY = ceiling(nx, nz, oldY + 0.65, ny + 1.56);
    if (ceilY < Infinity && ny + 1.50 > ceilY) {
      ny = Math.min(ny, ceilY - 1.50);
      s.velUy = 0;
    }
  }

  const checkY = wasGrounded ? oldY : ny;
  const seamStep = strictParity ? ((wasGrounded && oldZ < -0.45 && nz >= -1.35 && nz <= -0.30) ? 0.52 : 0.25) : 0.48;
  if ((wasGrounded || ny < 17.0 || nx < -24.5 || nx > 119.5 || nz < -159.0 || nz > 82.0) && wallBlocked(nx, nz, checkY, oldX, oldZ, seamStep)) {
    // Exact PlayerMove.OnControllerColliderHit threshold: hit.point.y > Player.y + height * 0.25 (= yFeet + 1.435m)
    const tallWall = wallBlocked(nx, nz, checkY, oldX, oldZ, 1.435);
    const clearX = Math.abs(dx) > 1e-4 && !wallBlocked(nx, oldZ, checkY, oldX, oldZ, seamStep);
    const clearZ = !clearX && Math.abs(dz) > 1e-4 && !wallBlocked(oldX, nz, checkY, oldX, oldZ, seamStep);
    if (clearX) { nz = oldZ; if (!wasGrounded) s.airVelUz = 0; }
    else if (clearZ) { nx = oldX; if (!wasGrounded) s.airVelUx = 0; }
    else { nx = oldX; nz = oldZ; if (!wasGrounded) { s.airVelUx *= -0.3; s.airVelUz *= -0.3; } }

    if (tallWall) {
      if (s.currentSpeed > 17) {
        bail(s);
        return;
      }
      if (s.wallHitLock === 0) {
        s.wallHitLock = 18;
        if (clearX || clearZ) {
          if (s.currentSpeed >= 11.2 && s.wallBounceCd === 0) {
            s.wallBounceTimer = 225;
            s.wallBounceCd = 110;
          } else {
            if (!wasGrounded) s.airHitWall = true;
            if (s.currentSpeed < 11.2) penalizeLowWallBump(s, -25, 1);
          }
          s.acceleration *= 0.88;
        } else {
          // Direct head-on wall hit: exact PlayerMove.OnControllerColliderHit acceleration *= -0.7f!
          s.acceleration *= -0.7;
          if (!wasGrounded) s.airHitWall = true;
          if (s.currentSpeed < 11.2) penalizeLowWallBump(s, -35, 3);
          else if (s.wallBounceCd === 0) { s.wallBounceTimer = 225; s.wallBounceCd = 110; }
        }
      }
    }
  }

  // Ground snap & landing detection (strict m_StepOffset = 0.25m + ny - 0.004m touchdown parity for human & v8+; preserved v6/v7 archive snap)
  let nowGrounded = false;
  if ((dy <= 0 || (wasGrounded && !s.jumping)) && (wasGrounded || ny < 17.0)) {
    const movedHoriz = Math.hypot(nx - oldX, nz - oldZ);
    const prevFhY = wasGrounded ? oldY : floor(oldX, oldZ, oldY + 0.22).y;
    const airSlopeClimb = (!wasGrounded && prevFhY <= oldY + 0.10) ? (0.14 + movedHoriz * 0.95) : (strictParity ? 0.06 : 0.08);
    const maxClimb = wasGrounded ? (seamStep + movedHoriz * 2.2) : airSlopeClimb;
    const fh = floor(nx, nz, oldY + maxClimb, s.airSurface);
    const snapFloor = wasGrounded ? (strictParity ? (oldY - 0.34) : (oldY - 0.46)) : (strictParity ? (ny - 0.004) : (ny - 0.04));
    if (fh.y > -900 && fh.y >= snapFloor && fh.y <= oldY + maxClimb && (wasGrounded || !wallBlocked(nx, nz, fh.y, nx, nz, 0.02))) {
      ny = fh.y;
      [s.ground, s.airSurface] = [s.airSurface, s.ground];
      nowGrounded = true;
    }
  }
  if (wasGrounded && !nowGrounded && !s.jumping) {
    if (!strictParity && s.jumpHeight >= 0.05) {
      const baseVy = dy + 0.15;
      const popVy = (baseVy < 0 ? 0 : baseVy * 3) + s.jumpHeight;
      ny = oldY + popVy;
      s.velUy = popVy;
      s.jumping = true;
      s.torsoY = 0.9;
      s.jumpHeight = 0; s.jumpChargeTicks = 0; s.charge = 0;
      recordUnityTakeoff(s, true);
    } else {
      // Rolled off an edge without releasing Jump: remove the -0.15 ground-snap impulse so gravity integrates smoothly from 0.
      ny = oldY + (dy + 0.15);
      s.velUy += 0.15;
      s.jumpHeight = 0; s.jumpChargeTicks = 0; s.charge = 0;
      recordUnityTakeoff(s, false);
    }
  }

  const moved = Math.hypot(nx - oldX, nz - oldZ);
  s.ctrlVx = (nx - oldX) / UNITY_DT;
  s.ctrlVy = (ny - oldY) / UNITY_DT;
  s.ctrlVz = (nz - oldZ) / UNITY_DT;
  s.x = nx; s.y = ny; s.z = nz;
  s.grounded = nowGrounded;
  s.currentSpeed = Math.hypot(s.ctrlVx, s.ctrlVz);
  s.v = s.currentSpeed;
  if (nz < s.minZ) s.minZ = nz;
  s.counts.distance += moved;
  if (!nowGrounded) s.rise = Math.max(s.rise, ny - s.y0);

  const prevYaw = s.yaw;
  syncThreeTransformFromUnityQuat(s);

  if (nowGrounded) {
    if (s.ground.id === s.surfaceId) s.surfaceDist += moved;
    else { s.surfaceId = s.ground.id; s.surfaceDist = moved; }
    if (s.ground.type === 0 && s.v > 4.5) {
      s.hillDistance += moved;
      if (nz < -18 && s.hillDistance >= 18) s.visitedHills = true;
    }
    const slope = Math.hypot(s.ground.gx, s.ground.gz), cell = id(nx, nz);
    s.slope = slope;
    if (s.visitedHills && !s.returnedToPark && s.ground.type === 1 && nz > 4 && s.v > 4) {
      s.returnedToPark = true;
      reward(s, 'Back to the park!', 90 * loopMultiplier(s.loopYaw));
    }
    if (s.v > 4.5 && !s.seen.has(cell)) {
      s.seen.add(cell);
      const v8Spot = (s.version ?? 7) >= 8;
      if (!v8Spot || s.seen.size <= 45) {
        const hillBonus = v8Spot ? (s.ground.type === 0 && slope > .10 ? 1.2 : 0.5) : (s.ground.type === 0 && slope > .10 ? 2.0 : 0.8);
        reward(s, 'New spot', hillBonus * loopMultiplier(s.loopYaw));
      }
      if (s.seen.size > 8 && s.frame % 8 === 0) s.safe = [nx, nz, ny];
    }
    const yawDelta = wrap(s.yaw - prevYaw);
    scoreGroundedCarveSample(s, {
      steer: -s.hAxis, yawDelta, distance: moved, slope, type: s.ground.type, speed: s.v, y: ny, z: nz, cell
    });
  }
}

export function scoreGroundedCarveSample(s, { steer, yawDelta, distance, slope, type, speed, y, z, cell }) {
  const isV8 = (s.version ?? 7) >= 8;
  const isV11 = (s.version ?? 7) >= 11;
  const resolvedCell = cell ?? id(s.x, z ?? s.z);
  const carveDir = hillCarveSample(s.carveLine, {
    steer, yawDelta, distance, slope, type, speed, y, deep: true, maxGap: 30, monotone: isV11
  });
  if (!carveDir) return null;
  const linked = carveDir === 'downhill' && (s.frame - s.lastLedge <= 950);
  const ledgeKey = s.lastLedgeId || 'unknown';
  const isNewCircuitLedge = linked && !s.circuitLedges?.has(ledgeKey);
  const prevDistinctCircuits = s.counts.distinctLedgeCircuits || 0;
  const repeatCircuitMult = isV8 && linked
    ? (isNewCircuitLedge ? (1 / (1 + 0.30 * prevDistinctCircuits)) : 0.25)
    : 1.0;
  const hasDualStyledLedges = isV8 && carveDir === 'downhill' && (s.pendingStyledLedges?.size || 0) >= 2 && (s.pendingStyledTricks?.size || 0) >= 2;
  if (hasDualStyledLedges) {
    s.counts.dualLedgeStyleCarves = (s.counts.dualLedgeStyleCarves || 0) + 1;
    s.pendingStyledLedges.clear();
    s.pendingStyledTricks.clear();
  }
  const mult = loopMultiplier(s.loopYaw);
  const carveSpeedMult = 0.90 + 0.20 * clamp((speed - 8.5) / 11, 0, 1);
  const carveDrop = Math.abs(s.carveLine.lastCompletedDy ?? 0.62);
  const carveDepthMult = isV11 && carveDir === 'downhill'
    ? (1.0 + 0.20 * clamp((carveDrop - 0.62) / 2.88, 0, 1))
    : 1.0;
  const carveBase = isV11
    ? (140 + (isNewCircuitLedge ? 120 / (1 + 0.30 * prevDistinctCircuits) : 0))
    : ((linked ? 260 : 140) * repeatCircuitMult);
  const carveRepeatKey = isV11 ? ('carve:' + carveDir) : 'carve';
  const pts = carveBase * carveDepthMult * fresh(s.spotRepeat, resolvedCell + '|' + carveDir, 1.15) * fresh(s.repeat, carveRepeatKey, isV8 ? .12 : .05) * carveSpeedMult * mult;
  if (linked) {
    if (!isV11 || isNewCircuitLedge) s.counts.circuits++;
    if (isNewCircuitLedge) {
      s.circuitLedges?.add(ledgeKey);
      s.counts.distinctLedgeCircuits = (s.counts.distinctLedgeCircuits || 0) + 1;
    }
    s.lastLedge = -10000;
    s.lastLedgeId = '';
  }
  if (carveDir === 'uphill') s.counts.uphillCarves++;
  else s.counts.downhillCarves++;
  s.lastCarve = s.frame; s.counts.carves++;
  if ((z ?? s.z) < -14) s.visitedHills = true;
  const tagLinked = isV11 ? isNewCircuitLedge : linked;
  reward(s, tagLinked ? 'Ledge jump → Downhill S-carve' : (carveDir === 'uphill' ? 'Hill climb carve' : 'Downhill S-carve'), pts);
  return s.lastEvent;
}

// --- Legacy v1-v5 simulation preserved intact for all 196 archived bots ---
function selectOgTrick(s, hop, styleA, styleB, styleC, uphillBoost) {
  if (s.version >= 5) {
    const a = styleA > .32 ? 1 : styleA < -.32 ? -1 : 0;
    const b = styleB > .34 ? 1 : styleB < -.34 ? -1 : 0;
    if (styleC > .60 && b) return b > 0 ? 11 : 12;
    const bigSend = uphillBoost > 0.72 || s.ground.y > 3.6;
    if (!bigSend && styleC < .28 && Math.abs(styleB) < .52) {
      if (a > 0) return 1;
      if (a < 0) return 2;
      return 0;
    }
    if (a && b) {
      if (styleC > .24) return a > 0 ? 9 : 10;
      return b > 0 ? 5 : 6;
    }
    if (b) return b > 0 ? 7 : 8;
    if (a) return styleC > .16 ? (a > 0 ? 3 : 4) : (a > 0 ? 1 : 2);
    return 0;
  }
  const a = styleA > .28 ? 1 : styleA < -.28 ? -1 : 0;
  const b = styleB > .25 ? 1 : styleB < -.25 ? -1 : 0;
  if (styleC > .58 && b) return b > 0 ? 11 : 12;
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

export function move(s, map, action, botEnabled = true) {
  if (s.physics === 'unity') return moveUnity(s, map, action, botEnabled);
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
  const unity = s.physics === 'unity';
  const probeTop = (!classic && s.version >= 5) ? 6.8 : 5.5;
  const features = (d, t) => map.floor(s.x + d * fX + t * rX, s.z + d * fZ + t * rZ, s.y + probeTop).y;

  o[0] = unity ? clamp((Math.abs(s.acceleration) * 100) / 18, 0, 1.5) : s.v / 16;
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

  if (unity && !s.grounded) {
    // Airborne closed-loop orientation + ceiling/wall-aware parabolic touchdown scan (floors checked only when descending)
    const vyMs = s.velUy * 100;
    const ceilFn = map.ceiling ?? (() => Infinity);
    let tLand = 0;
    let curX = s.x, curY = s.y, curZ = s.z, curVy = vyMs;
    const dtStep = 0.06;
    for (let step = 1; step <= 28; step++) {
      const nx = curX + s.ctrlVx * dtStep, nz = curZ + s.ctrlVz * dtStep;
      let ny = curY + curVy * dtStep - 0.5 * 25 * dtStep * dtStep;
      let nVy = curVy - 25 * dtStep;
      if (curVy > 0) {
        const cy = ceilFn(nx, nz, curY + 1.0, ny + 1.56);
        if (cy < Infinity && ny + 1.50 > cy) {
          ny = Math.min(ny, cy - 1.50);
          nVy = 0;
        }
      }
      if (nx < -24.5 || nx > 119.5 || nz < -159.0 || nz > 82.0 || map.blocked?.(nx, nz, ny, curX, curZ, 0.48, 1.45)) {
        tLand = (step - 1) * dtStep;
        break;
      }
      if (nVy <= 0) {
        const fh = map.floor(nx, nz, curY + 0.25).y;
        const lipClearing = s.version >= 9 && step <= 22 && s.ollie && Math.abs(fh - s.y0) <= 0.28 &&
          map.floor(nx + 2.4 * fX, nz + 2.4 * fZ, curY + 0.25).y < fh - 1.15;
        if (!lipClearing && fh > -900 && ny <= fh && fh <= curY + 0.25) {
          const denom = (curY - ny) || 1;
          tLand = (step - 1) * dtStep + dtStep * clamp((curY - fh) / denom, 0, 1);
          break;
        }
      }
      curX = nx; curY = ny; curZ = nz; curVy = nVy;
      if (step === 28) {
        const fh = map.floor(nx, nz, curY + 0.5).y;
        const fallbackY = fh > -900 ? fh : 0;
        const rem = nVy * nVy + 50 * Math.max(0, curY - fallbackY);
        tLand = 28 * dtStep + (rem > 0 ? Math.max(0, (nVy + Math.sqrt(rem)) / 25) : 0);
      }
    }
    const pitchSoFar = s.totalPitchDeg || 0;
    const yawSoFar = s.totalYawDeg || 0;
    if (s.version >= 8) {
      if (s.jumping && !s.flipGoalDeg && !s.spinGoalDeg && pitchSoFar < 20 && yawSoFar < 20) {
        const styleA = s.action[3] || 0, styleB = s.action[4] || 0, styleC = s.action[5] || 0;
        const used = s.usedAerialTricks;
        const hasBothFlips = used?.has('NECK SNAPPER') && used?.has('BALLS OF STEEL');
        const hasBothSpins = used?.has('LEFTSIDE AGDG') && used?.has('RIGHT LUDUM DARE');
        const hasAnySpin360 = used?.has('LEFTSIDE AGDG') || used?.has('RIGHT LUDUM DARE');
        const landAhead = map.floor(s.x + 13.5 * fX, s.z + 13.5 * fZ, s.y0 + 1.5);
        const highFlatLedgeDrop = s.type0 === 1 && s.z0 > 20 && s.y0 >= 3.8 && landAhead.type === 1 && landAhead.y <= 0.15 && s.v0 <= 13.5 && tLand * 220 >= 295;
        const eastSteepSpin = s.id0 === '385' && used?.has('BALLS OF STEEL') && tLand * 220 >= 312;
        const wantSpin360 = highFlatLedgeDrop || eastSteepSpin || (tLand * 220 >= 312 && ((!hasAnySpin360 && Math.abs(styleA) > Math.abs(styleB) + 0.08 && tLand * 217.8 < 675) || (hasBothFlips && !hasBothSpins)));
        if (wantSpin360) {
          let sd = styleA >= 0 ? 1 : -1;
          const cand = sd > 0 ? 'LEFTSIDE AGDG' : 'RIGHT LUDUM DARE';
          const alt = sd > 0 ? 'RIGHT LUDUM DARE' : 'LEFTSIDE AGDG';
          if (used?.has(cand) && !used?.has(alt)) sd = -sd;
          s.spinGoalDeg = 352;
          s.spinDir = sd;
        } else if (tLand * 217.8 >= 675 && styleC > 0.35) {
          s.flipGoalDeg = 710;
          s.flipDir = styleB >= 0 ? 1 : -1;
        } else if (tLand * 217.8 >= 314) {
          let fd = s.id0 === '385' ? 1 : (styleB >= 0 ? 1 : -1);
          const cand = fd > 0 ? 'BALLS OF STEEL' : 'NECK SNAPPER';
          const alt = fd > 0 ? 'NECK SNAPPER' : 'BALLS OF STEEL';
          if (s.id0 !== '385' && used?.has(cand) && !used?.has(alt)) fd = -fd;
          s.flipGoalDeg = 354;
          s.flipDir = fd;
        } else if (hasBothFlips && s.type0 === 1 && s.y0 >= 1.4 && tLand * 220 >= 240) {
          let sd = styleA >= 0 ? 1 : -1;
          const cand = sd > 0 ? 'BACKHAND 180' : 'RIGHT SWITCH';
          const alt = sd > 0 ? 'RIGHT SWITCH' : 'BACKHAND 180';
          if (used?.has(cand) && !used?.has(alt)) sd = -sd;
          s.spinGoalDeg = 188;
          s.spinDir = sd;
        }
      }
      const canFinishFlip = s.jumping && s.flipGoalDeg > 0 && pitchSoFar < s.flipGoalDeg && tLand > 0.04;
      const canFinishSpin = s.spinGoalDeg > 0 && yawSoFar < s.spinGoalDeg && tLand > 0.04;
      qUpU(s.qU, _v3a);
      qForwardU(s.qU, _v3b);
      const ah = Math.hypot(s.airVelUx, s.airVelUz) || 1;
      const signAcc = s.acceleration < 0 ? -1 : 1;
      const dfx = _v3b[0] * signAcc, dfz = _v3b[2] * signAcc;
      const cosYaw = clamp((dfx * s.airVelUx + dfz * s.airVelUz) / ah, -1, 1);
      const sinYaw = clamp((dfx * s.airVelUz - dfz * s.airVelUx) / ah, -1, 1);
      o[7] = canFinishFlip ? ((s.flipDir || -1) * 1.35) : 0;
      o[8] = clamp(_v3b[1], -1, 1);
      o[9] = clamp(_v3a[1], -1, 1);
      o[10] = canFinishSpin ? ((s.spinDir || 1) * sgn * 1.35) : 0;
      const alignSin = (s.spinGoalDeg > 0 && s.spinGoalDeg < 270 && cosYaw < 0) ? -sinYaw : sinYaw;
      o[11] = (s.flipGoalDeg > 0 || canFinishSpin) ? 0 : clamp(alignSin * sgn * 1.6, -1, 1);
      o[12] = clamp(cosYaw, -1, 1);
    } else if (s.version >= 7) {
      if (s.jumping && !s.flipGoalDeg && !s.spinGoalDeg && pitchSoFar < 20 && yawSoFar < 20) {
        if (tLand * 217.8 >= 675) s.flipGoalDeg = 710;
        else if (s.counts.tricks % 4 === 2 && tLand * 220 >= 362) s.spinGoalDeg = 352;
        else if (tLand * 217.8 >= 314) s.flipGoalDeg = 354;
      }
      const canFinishFlip = s.jumping && s.flipGoalDeg > 0 && pitchSoFar < s.flipGoalDeg && tLand > 0.04;
      const canFinishSpin = s.spinGoalDeg > 0 && yawSoFar < s.spinGoalDeg && tLand > 0.04;
      qUpU(s.qU, _v3a);
      qForwardU(s.qU, _v3b);
      const ah = Math.hypot(s.airVelUx, s.airVelUz) || 1;
      const signAcc = s.acceleration < 0 ? -1 : 1;
      const dfx = _v3b[0] * signAcc, dfz = _v3b[2] * signAcc;
      const cosYaw = clamp((dfx * s.airVelUx + dfz * s.airVelUz) / ah, -1, 1);
      const sinYaw = clamp((dfx * s.airVelUz - dfz * s.airVelUx) / ah, -1, 1);
      o[7] = canFinishFlip ? 1.25 : -1.0;
      o[8] = clamp(_v3b[1], -1, 1);
      o[9] = clamp(_v3a[1], -1, 1);
      o[10] = canFinishSpin ? 1.15 : -1.0;
      // Align strictly toward 0 deg forward (sinYaw) when not actively flipping/spinning so landings never reverse camera
      const alignSin = (s.spinGoalDeg > 0 && s.spinGoalDeg < 270 && cosYaw < 0) ? -sinYaw : sinYaw;
      o[11] = (s.flipGoalDeg > 0 || canFinishSpin) ? 0 : clamp(alignSin * sgn * 1.6, -1, 1);
      o[12] = clamp(cosYaw, -1, 1);
    } else {
      if (s.jumping && !s.flipGoalDeg && pitchSoFar < 20) {
        if (tLand * 217.8 >= 675) s.flipGoalDeg = 710;
        else if (tLand * 217.8 >= 316) s.flipGoalDeg = 354;
      }
      const canFinishFlip = s.jumping && s.flipGoalDeg > 0 && pitchSoFar < s.flipGoalDeg && tLand > 0.04;
      qUpU(s.qU, _v3a);
      qForwardU(s.qU, _v3b);
      const ah = Math.hypot(s.airVelUx, s.airVelUz) || 1;
      const signAcc = s.acceleration < 0 ? -1 : 1;
      const dfx = _v3b[0] * signAcc, dfz = _v3b[2] * signAcc;
      const cosYaw = clamp((dfx * s.airVelUx + dfz * s.airVelUz) / ah, -1, 1);
      const sinYaw = clamp((dfx * s.airVelUz - dfz * s.airVelUx) / ah, -1, 1);
      const yawRelDeg = Math.acos(cosYaw) * RAD2DEG;
      if (yawRelDeg >= 158) s.didAirSpin = true;
      if (!s.flipGoalDeg && !s.didAirSpin && !s.didStartSpin && yawRelDeg < 18 && (tLand * 220 >= 228)) {
        s.didStartSpin = true;
      }
      const canFinishSpin = !s.flipGoalDeg && !s.didAirSpin && !!s.didStartSpin && yawRelDeg < 158;
      o[7] = canFinishFlip ? 1.25 : -1.0;
      o[8] = clamp(_v3b[1], -1, 1);
      o[9] = clamp(_v3a[1], -1, 1);
      o[10] = canFinishSpin ? 1.15 : -1.0;
      o[11] = s.flipGoalDeg > 0 ? 0 : clamp(2 * sinYaw * cosYaw * sgn, -1, 1);
      o[12] = clamp(cosYaw, -1, 1);
    }
  }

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
  } else if (!unity) {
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
      tx = 47; tz = 47;
    } else if (s.z > 20 && s.x >= 41 && s.x <= 54) {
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
      const arcProg = Math.min((s.carveLine.arcYaw || 0) / .50, (s.carveLine.arcDist || 0) / 2.45);
      const wantTurn = arcProg < 1.0 ? curDir : -curDir;
      o[18] = wantTurn * sgn * 1.25;
    } else if (Math.abs(stepRise) < 0.25 && wallAhead > 0 && !onCentralBridge) {
      o[18] = 0.42 * Math.sin(s.frame * 0.11 + s.seed * 0.7) * sgn;
    } else {
      o[18] = 0;
    }
    o[19] = wallAhead;
    o[20] = stepRise;
    o[21] = clamp(-((bx * rX + bz * rZ) / bd) * 1.45, -1.5, 1.5);
  } else if (s.version === 6) {
    const hillDone = s.counts.carves >= 3 && s.counts.uphillCarves >= 1 && (s.counts.downhillCarves || 0) >= 1;
    const wantReturn = s.frame >= 3550 || hillDone;
    const onCentralBridge = s.ground.id === '397';
    const centralDone = s.counts.highPlatforms >= 1 || s.frame >= 1450;
    const wantHills = !wantReturn && centralDone && !onCentralBridge;
    let tx, tz;
    if (wantReturn) {
      if (s.z < 18) { tx = 58; tz = 28; }
      else if (!s.obstacleRepeat.has('hi:397') && s.z > 24 && s.x >= 42 && s.x <= 56) { tx = 47; tz = 12; }
      else if (s.x < 58) { tx = 70; tz = 52; }
      else { tx = 48; tz = 56; }
    } else if (onCentralBridge) {
      tx = 55; tz = -22;
    } else if (wantHills) {
      tx = 74; tz = -66;
    } else if (s.x < 44 && s.z > 28) {
      tx = 48; tz = 55;
    } else if (s.z > 36 && s.x >= 44 && s.x <= 56) {
      tx = 47; tz = 28;
    } else if (s.z > 20 && s.x >= 41 && s.x <= 53) {
      tx = 47; tz = 10;
    } else {
      tx = 48; tz = 52;
    }
    const bx = tx - s.x, bz = tz - s.z, bd = Math.hypot(bx, bz) || 1;
    const rawRx = -fZ, rawRz = fX;
    const isWallAt = (dist, lat) => {
      const px = s.x + dist * fX + lat * rawRx, pz = s.z + dist * fZ + lat * rawRz;
      if (px < -21.0 || px > 116.0 || pz < -154.0 || pz > 78.0) return true;
      return !!map.blocked?.(px, pz, s.y, s.x, s.z, 1.435, 1.45);
    };
    o[16] = s.switchStance ? 1 : -1;
    o[17] = clamp((s.loopYaw * sgn) / PI, -2, 2);
    let beaconScale = 1.45;
    let wallSteer = 0;
    if (!s.grounded) {
      o[18] = s.jumping ? 1 : 0;
      o[20] = (s.flipGoalDeg > 0 && (s.totalPitchDeg || 0) < s.flipGoalDeg)
        ? 0
        : (detectTrickNamesUnity(s.trickBlocks).some(n => FULL_TRICK_PRIORITY.includes(n)) ? 1 : 0);
      beaconScale = 0;
    } else {
      const closeWall = isWallAt(8.5, 0) || isWallAt(6.0, -0.75) || isWallAt(6.0, 0.75);
      const farWall = closeWall || isWallAt(14.0, 0) || isWallAt(10.0, -1.6) || isWallAt(10.0, 1.6);
      if (farWall) {
        const leftHit = isWallAt(11.0, -4.2) || isWallAt(5.8, -2.4);
        const rightHit = isWallAt(11.0, 4.2) || isWallAt(5.8, 2.4);
        let dir;
        if (!leftHit && rightHit) dir = 1;
        else if (leftHit && !rightHit) dir = -1;
        else {
          const cx = 56 - s.x, cz = (wantHills ? -58 : 52) - s.z;
          dir = (cx * rawRx + cz * rawRz <= 0) ? 1 : -1;
        }
        const mag = (closeWall && s.currentSpeed > 15.6) ? 1.75 : 0.85;
        wallSteer = dir * mag * sgn;
        beaconScale = 0;
      }
      const f7Surf = map.floor(s.x + 7.0 * fX, s.z + 7.0 * fZ, s.y + probeTop);
      const f45 = features(4.6, 0), f7 = f7Surf.y;
      const upSlope = s.ground.gx * fX + s.ground.gz * fZ;
      const landingClear = wallSteer === 0 && !isWallAt(16.0, 0);
      const midContinuousRamp = f2 > s.y + 0.22 && f45 > f2 + 0.22 && f7 > f45 - 0.15;
      const atBridgeLaunch = s.ground.id === '411' && s.z <= 27.4 && s.z >= 24.0 && f9 > 8.2 && s.currentSpeed >= 10.5 && s.currentSpeed <= 16.8;
      const atRampLip = landingClear && !midContinuousRamp && s.ground.type === 1 && (upSlope > 0.14 || f2 > s.y + 0.22) && f45 < Math.max(s.y, f2) - 0.35 && s.currentSpeed >= 9.5;
      const atStepUp = landingClear && !midContinuousRamp && (s.ground.type === 1 || f7Surf.type === 1) && f2 <= s.y + 0.38 && ((f45 >= s.y + 0.68 && f45 <= s.y + 4.3) || (f7 >= s.y + 0.85 && f7 <= s.y + 4.3 && f45 >= s.y - 0.2)) && s.currentSpeed >= 8.0;
      const atLedgeDrop = landingClear && s.ground.type === 1 && s.y > 2.2 && s.surfaceDist >= 6.5 && f45 < s.y - 0.90 && s.currentSpeed >= 9.5;
      const trickReady = atBridgeLaunch || (s.frame - s.lastTrickFrame >= 180);
      if (s.jumpChargeTicks >= 15) {
        o[20] = -1.25;
      } else if (s.jumpChargeTicks > 0) {
        o[20] = 1.45;
      } else {
        o[20] = (trickReady && (atBridgeLaunch || atRampLip || atStepUp || atLedgeDrop)) ? 1.40 : -0.85;
      }
      if (s.ground.type === 0 && !wantReturn) {
        const curDir = s.carveLine.dir || -(s.carveLine.lastDir || 1);
        const arcProg = Math.min((s.carveLine.arcYaw || 0) / .52, (s.carveLine.arcDist || 0) / 2.55);
        const wantTurn = arcProg < 1.0 ? curDir : -curDir;
        o[18] = wantTurn * sgn * 1.65;
        if (s.z < -12) beaconScale = 0.22;
      } else if (o[20] < 0 && wallSteer === 0 && !onCentralBridge) {
        o[18] = 0.38 * Math.sin(s.frame * 0.045 + s.seed * 0.7) * sgn;
      } else {
        o[18] = 0;
      }
    }
    o[19] = wallSteer;
    o[21] = clamp(-((bx * rX + bz * rZ) / bd) * beaconScale, -1.5, 1.5);
  } else if (s.version === 7) {
    // Version 7 [Unity 1:1]: Ramp 411 -> Sky-Bridge 397 -> High Drop Flip -> Linked Downhill S-Carve -> Park Return
    const hillDone = s.counts.carves >= 3 && s.counts.uphillCarves >= 1 && (s.counts.downhillCarves || 0) >= 1;
    const carvingLedgeLine = s.ground.type === 0 && s.lastLedge >= 4800 && (s.frame - s.lastLedge <= 450) && s.z > -54;
    const wantReturn = !carvingLedgeLine && (s.frame >= 3500 || hillDone);
    const onCentralBridge = s.ground.id === '397';
    const onRamp411 = s.ground.id === '411';
    const centralDone = s.counts.highPlatforms >= 1 || s.frame >= 1550;
    const wantHills = !wantReturn && centralDone && !onCentralBridge;
    let tx, tz;
    if (onCentralBridge) {
      tx = 48.5; tz = -22;
    } else if (carvingLedgeLine) {
      tx = 48.0; tz = -52.0;
    } else if (wantReturn) {
      if (s.z < 2) { tx = 69; tz = 6; }
      else if (!s.obstacleRepeat.has('hi:397') && s.z > 24 && s.x >= 41 && s.x <= 58) { tx = 47; tz = 10; }
      else if (!s.obstacleRepeat.has('hi:397') && s.z >= 38) { tx = 48; tz = 34; }
      else if (s.z < 46 && s.x >= 50) { tx = 89; tz = 62; }
      else if (s.x > 68) { tx = 55; tz = 60; }
      else { tx = 72; tz = 57; }
    } else if (wantHills) {
      tx = 72; tz = -68;
    } else if (s.x < 35 && s.z > 26) {
      tx = 42; tz = 53;
    } else if (s.z > 38 && s.x >= 35 && s.x <= 56) {
      tx = 47; tz = 32;
    } else if (s.z > 19 && s.x >= 42 && s.x <= 52) {
      tx = 47; tz = 8;
    } else {
      tx = 47; tz = 52;
    }
    const bx = tx - s.x, bz = tz - s.z, bd = Math.hypot(bx, bz) || 1;
    const rawRx = -fZ, rawRz = fX;
    const isWallAt = (dist, lat) => {
      const px = s.x + dist * fX + lat * rawRx, pz = s.z + dist * fZ + lat * rawRz;
      if (px < -21.0 || px > 116.0 || pz < -154.0 || pz > 78.0) return true;
      return !!map.blocked?.(px, pz, s.y, s.x, s.z, 1.435, 1.45);
    };
    o[17] = clamp((s.loopYaw * sgn) / PI, -2, 2);
    let beaconScale = (onRamp411 || onCentralBridge) ? 1.85 : 1.45;
    let wallSteer = 0;
    let needTrim = false;
    if (!s.grounded) {
      o[16] = 0;
      o[18] = s.jumping ? 1 : 0;
      const activeGoal = (s.flipGoalDeg > 0 && (s.totalPitchDeg || 0) < s.flipGoalDeg) || (s.spinGoalDeg > 0 && (s.totalYawDeg || 0) < s.spinGoalDeg);
      o[20] = activeGoal ? 0 : (detectTrickNamesUnity(s.trickBlocks).some(n => FULL_TRICK_PRIORITY.includes(n)) ? 1 : 0);
      beaconScale = 0;
    } else {
      const bridgeApproach = onRamp411 && s.z > 23.8 && fZ < -0.72;
      const closeWall = !bridgeApproach && (isWallAt(8.5, 0) || isWallAt(6.0, -0.75) || isWallAt(6.0, 0.75));
      const farWall = !bridgeApproach && (closeWall || isWallAt(14.0, 0) || isWallAt(10.0, -1.6) || isWallAt(10.0, 1.6));
      if (farWall) {
        const leftHit = isWallAt(11.0, -4.2) || isWallAt(5.8, -2.4);
        const rightHit = isWallAt(11.0, 4.2) || isWallAt(5.8, 2.4);
        let dir;
        if (!leftHit && rightHit) dir = 1;
        else if (leftHit && !rightHit) dir = -1;
        else {
          const cx = 56 - s.x, cz = (wantHills ? -58 : 52) - s.z;
          dir = (cx * rawRx + cz * rawRz <= 0) ? 1 : -1;
        }
        const mag = (closeWall && s.currentSpeed > 15.6) ? 1.75 : 0.90;
        wallSteer = dir * mag * sgn;
        beaconScale = 0;
      }
      needTrim = (bridgeApproach && s.currentSpeed > 14.1) || (closeWall && s.currentSpeed > 15.4);
      o[16] = needTrim ? 1.5 : 0;

      const f7Surf = map.floor(s.x + 7.0 * fX, s.z + 7.0 * fZ, s.y + probeTop);
      const f34 = features(3.4, 0), f45 = features(4.6, 0), f7 = f7Surf.y;
      const upSlope = s.ground.gx * fX + s.ground.gz * fZ;
      const landingClear = wallSteer === 0 && !isWallAt(16.5, 0) && !isWallAt(24.5, 0);
      const midContinuousRamp = f2 > s.y + 0.22 && f45 > f2 + 0.22 && f7 > f45 - 0.15;
      const atCoveDrop = s.ground.id === '425' && s.x >= -15.5 && f45 < s.y - 0.35 && s.currentSpeed >= 8.5;
      const atBridgeLaunch = bridgeApproach && s.z <= 27.4 && s.z >= 24.0 && s.currentSpeed >= 11.0 && s.currentSpeed <= 15.3;
      const atBridgeDrop = onCentralBridge && s.z <= 7.2 && s.z >= 3.8 && s.currentSpeed >= 10.0;
      const atRampLip = landingClear && !bridgeApproach && s.ground.type === 1 && (
        (upSlope >= 0.18 && (f34 < s.y + upSlope * 1.5 - 0.35 || f45 < Math.max(s.y, f2) - 0.30)) ||
        (!midContinuousRamp && f2 > s.y + 0.22 && f45 < f2 - 0.35)
      ) && s.currentSpeed >= 10.0;
      const atStepUp = landingClear && !midContinuousRamp && (s.ground.type === 1 || f7Surf.type === 1) && f2 <= s.y + 0.38 && ((f45 >= s.y + 0.68 && f45 <= s.y + 4.3) || (f7 >= s.y + 0.85 && f7 <= s.y + 4.3 && f45 >= s.y - 0.2)) && s.currentSpeed >= 8.5;
      const atLedgeDrop = landingClear && s.ground.type === 1 && s.y > 2.2 && s.surfaceDist >= 6.0 && f45 < s.y - 0.90 && s.currentSpeed >= 10.0;
      const trickReady = atBridgeLaunch || atBridgeDrop || atCoveDrop || (s.frame - s.lastTrickFrame >= 175);
      if (s.jumpChargeTicks > 0 && s.jumpChargeTicks < 15) {
        o[20] = 1.45;
      } else {
        o[20] = (trickReady && (atCoveDrop || atBridgeLaunch || atBridgeDrop || atRampLip || atStepUp || atLedgeDrop)) ? 1.40 : -0.85;
      }
      if (s.ground.type === 0 && (!wantReturn || carvingLedgeLine)) {
        const curDir = s.carveLine.dir || -(s.carveLine.lastDir || 1);
        const arcProg = Math.min((s.carveLine.arcYaw || 0) / .52, (s.carveLine.arcDist || 0) / 2.55);
        const wantTurn = arcProg < 1.0 ? curDir : -curDir;
        o[18] = wantTurn * sgn * 1.65;
        if (s.z < -12) beaconScale = carvingLedgeLine ? 0.28 : 0.22;
      } else if (o[20] < 0 && wallSteer === 0 && !onCentralBridge && !onRamp411) {
        o[18] = 0.38 * Math.sin(s.frame * 0.045 + s.seed * 0.7) * sgn;
      } else {
        o[18] = 0;
      }
    }
    o[19] = wallSteer;
    o[21] = clamp(-((bx * rX + bz * rZ) / bd) * beaconScale, -1.5, 1.5);
  } else {
    // Version 8 [Strict Parity + Two-Ledge Downhill S-Carve & Varied Tricks]:
    // Act 1: Ramp 411 -> Sky-Bridge 397 -> South-Lip Ledge Jump #1 -> Central Hill Downhill S-Carve #1
    // Act 2: Uphill Carve -> Cone 306 Park Return -> Cone 362 -> East Skywalk 385 -> West-Lip Ledge Jump #2 -> East Hill Downhill S-Carve #2
    // Act 3: Park Return -> Varied Kicker Ramp Aerials
    if (s.ground.id === '385') s.visitedEastSky = true;
    const onCentralBridge = s.ground.id === '397';
    const onRamp411 = s.ground.id === '411';
    const onCone362 = s.ground.id === '362';
    const EAST_SKY_IDS = new Set(['317', '347', '406', '385', '455', '320', '477', '370', '454']);
    const onEastSky = EAST_SKY_IDS.has(s.ground.id);
    const carvingLedgeLine = s.ground.type === 0 && (s.frame - s.lastLedge <= 850) && s.z > -64;
    const needBridge1 = !s.circuitLedges?.has('397') && !s.obstacleRepeat.has('hi:397') && s.frame < 2700 && (s.z > -10 || (s.counts.carves >= 1 && s.frame > 300));
    const needEastSky2 = !needBridge1 && !s.visitedEastSky && !s.circuitLedges?.has('385') && s.frame < 4800;
    let tx, tz;
    if (onCentralBridge) {
      const lookZ = s.z - 8;
      tx = s.z > -4 ? (51.25 - 0.25 * lookZ) : 52.5;
      tz = lookZ;
    } else if (carvingLedgeLine) {
      if (s.lastLedgeId === '385' || s.x > 74) { tx = 72.0; tz = -15.0; }
      else { tx = 48.0; tz = -54.0; }
    } else if (onEastSky) {
      if (s.z > 58 && s.x < 112.8) { tx = 114.8; tz = 69.0; }
      else if (s.ground.id === '385' && s.z <= -7.5) { tx = 90.0; tz = -24.5; }
      else { tx = 115.0; tz = -16.0; }
    } else if (needBridge1) {
      if (s.z < 2) { tx = 70.5; tz = 6.0; }
      else if (onRamp411) { tx = 47.2; tz = 10.0; }
      else if (s.x < 40.5 && s.z > 35.5) { tx = 44.5; tz = 55.0; }
      else if (s.x < 43.0 && s.z >= 9.5 && s.z <= 35.5) { tx = 34.5; tz = 6.5; }
      else if (s.z < 22.0 && s.x < 64.0) { tx = 70.5; tz = 20.0; }
      else if (s.z > 38 && s.x >= 40.5 && s.x <= 55.5) { tx = 47.2; tz = 26.5; }
      else if (s.x > 52.0 && s.z < 37.0) { tx = 70.5; tz = 39.0; }
      else if (s.x > 55.5 && s.z < 48.0) { tx = 54.5; tz = 50.5; }
      else { tx = 47.2; tz = 54.5; }
    } else if (needEastSky2) {
      if (s.z < 2) {
        if ((s.counts.uphillCarves || 0) < 1 && s.z < -26) { tx = 68.0; tz = -10.0; }
        else { tx = 70.5; tz = 6.0; }
      } else if (s.x < 64 && s.z < 18) {
        tx = 70.8; tz = 15.0;
      } else if (s.x < 62 && s.z < 44) {
        tx = 70.8; tz = 40.0;
      } else if (s.z < 42) {
        tx = 70.8; tz = 47.0;
      } else {
        tx = 71.2; tz = 69.0;
      }
    } else {
      if (s.z < 2) { tx = 70.5; tz = 6.0; }
      else if (s.x > 54.5 && s.z < 37.0) { tx = 70.5; tz = 39.0; }
      else if (s.x > 53.5 && s.z < 47.0) { tx = s.obstacleRepeat.has('393') ? 54.5 : 45.5; tz = s.obstacleRepeat.has('393') ? 50.5 : 53.5; }
      else if (s.ground.id === '393' && s.z >= 58.5) { tx = 33.5; tz = 67.5; }
      else if (s.obstacleRepeat.has('393') || s.z >= 65.0 || (s.x < 35.5 && s.z > 46.0)) {
        if (s.version >= 9 && s.obstacleRepeat.has('393')) {
          if (!s.obstacleRepeat.has('349') && !s.obstacleRepeat.has('hi:349')) {
            if (s.z > 46.0 && s.x > 30.0) { tx = 26.5; tz = 44.0; }
            else { tx = 38.5; tz = 35.5; }
          } else if (s.x > 22.0) {
            tx = 18.5; tz = 44.5;
          } else {
            tx = 44.0; tz = 52.0;
          }
        } else if (s.x < 36.5 && s.z > 52.0) { tx = 32.5; tz = 49.0; }
        else if (s.x < 48.0 && s.z <= 52.5) { tx = 53.5; tz = 50.0; }
        else { tx = 44.0; tz = 52.0; }
      }
      else if (s.x >= 35.5 && s.x <= 54.0 && s.z >= 44.0 && s.z < 65.0) { tx = 43.8; tz = 65.5; }
      else { tx = 44.0; tz = 50.5; }
    }
    const bx = tx - s.x, bz = tz - s.z, bd = Math.hypot(bx, bz) || 1;
    const rawRx = -fZ, rawRz = fX;
    const isWallAt = (dist, lat) => {
      const px = s.x + dist * fX + lat * rawRx, pz = s.z + dist * fZ + lat * rawRz;
      const maxX = onEastSky ? 118.8 : 116.0;
      const maxZ = onEastSky ? 80.2 : 78.0;
      if (px < -21.0 || px > maxX || pz < -154.0 || pz > maxZ) return true;
      return !!map.blocked?.(px, pz, s.y, s.x, s.z, 1.435, 1.50);
    };
    o[17] = clamp((s.loopYaw * sgn) / PI, -2, 2);
    let beaconScale = (onRamp411 || onCentralBridge || onEastSky || (needEastSky2 && s.z >= 36)) ? 1.85 : 1.45;
    let wallSteer = 0;
    let needTrim = false;
    if (!s.grounded) {
      o[16] = 0;
      o[18] = s.jumping ? 1 : 0;
      const activeGoal = (s.flipGoalDeg > 0 && (s.totalPitchDeg || 0) < s.flipGoalDeg) || (s.spinGoalDeg > 0 && (s.totalYawDeg || 0) < s.spinGoalDeg);
      o[20] = activeGoal ? 0 : (detectTrickNamesUnity(s.trickBlocks).some(n => FULL_TRICK_PRIORITY.includes(n)) ? 1 : 0);
      beaconScale = 0;
    } else {
      const isV9 = s.version >= 9;
      const bridgeApproach = onRamp411 && s.z > 23.8 && fZ < -0.72;
      const skywalkApproach = needEastSky2 && onCone362 && s.z >= 44.0 && fZ > 0.72;
      const cone393Approach = !needBridge1 && !needEastSky2 && s.ground.id === '393' && s.z >= 57.5 && s.z <= 65.5 && fZ > 0.40;
      const reenteringPark = !needBridge1 && s.z >= -14 && s.z <= 14;
      const aligningFor411 = needBridge1 && (onRamp411 || (s.z >= 37.5 && s.z <= 57.0 && s.x >= 42.0 && s.x <= 52.5 && fZ < 0.15));
      const northTurn411 = needBridge1 && s.z >= 49.5 && s.z <= 57.5 && s.x >= 39.5 && s.x <= 54.0;
      const aligningFor362 = needEastSky2 && s.x >= 64 && s.x <= 78 && s.z >= 14 && s.z <= 62;
      const aligningFor393 = !needBridge1 && !needEastSky2 && (!isV9 || !s.obstacleRepeat.has('393')) && s.x >= 36 && s.x <= 54 && s.z >= 44 && s.z <= 65.5;
      const suppressWall = bridgeApproach || skywalkApproach || cone393Approach || reenteringPark || aligningFor411 || aligningFor362 || aligningFor393 || onCentralBridge || (onEastSky && !(fX > 0.35 && s.x > 115.8) && !(fZ > 0.35 && s.z > 77.2));
      const closeWall = !suppressWall && (isWallAt(8.5, 0) || isWallAt(6.0, -0.75) || isWallAt(6.0, 0.75));
      const farWall = !suppressWall && (closeWall || isWallAt(14.0, 0) || isWallAt(10.0, -1.6) || isWallAt(10.0, 1.6));
      if (farWall) {
        const leftHit = isWallAt(11.0, -4.2) || isWallAt(5.8, -2.4);
        const rightHit = isWallAt(11.0, 4.2) || isWallAt(5.8, 2.4);
        let dir;
        if (!leftHit && rightHit) dir = 1;
        else if (leftHit && !rightHit) dir = -1;
        else {
          const targetCenterZ = s.z < 0 ? -40 : ((s.x < 44 && s.z < 37) ? 14 : 52);
          const cx = 56 - s.x, cz = targetCenterZ - s.z;
          dir = (cx * rawRx + cz * rawRz <= 0) ? 1 : -1;
        }
        const mag = (closeWall && s.currentSpeed > 15.6) ? 1.75 : 0.90;
        wallSteer = dir * mag * sgn;
        beaconScale = 0;
      }
      if (s.frame > 120 && (s.stalledTicks || 0) >= 22 && (s.unstuckTicks || 0) <= 0) {
        s.unstuckTicks = 36;
        s.stalledTicks = 0;
      }
      const pinnedLowCurb = (s.unstuckTicks || 0) > 0;
      if (pinnedLowCurb) {
        wallSteer = 1.65 * sgn;
        beaconScale = 0;
      }
      const upSlope = s.ground.gx * fX + s.ground.gz * fZ;
      needTrim =
        (bridgeApproach && s.currentSpeed > 11.8) ||
        (aligningFor411 && s.z > 30 && s.currentSpeed > 13.6) ||
        (onCentralBridge && s.z < 2 && s.currentSpeed > 12.2) ||
        (skywalkApproach && s.currentSpeed > 14.5) ||
        (aligningFor362 && s.z > 30 && s.currentSpeed > 14.8) ||
        (reenteringPark && s.currentSpeed > 15.6) ||
        (cone393Approach && s.currentSpeed > 13.8) ||
        (!needBridge1 && !needEastSky2 && (!isV9 || !s.obstacleRepeat.has('393')) && s.z > 46 && s.x >= 35 && s.x <= 56 && s.currentSpeed > 14.2) ||
        (isV9 && s.ground.type === 1 && ((s.y > 2.4 && features(5.0, 0) < s.y - 0.9 && s.currentSpeed > 14.4) || (upSlope >= 0.28 && s.currentSpeed > 14.8))) ||
        (onEastSky && ((s.z > 58 && s.currentSpeed > 14.0) || (s.z < 4 && s.currentSpeed > 12.8))) ||
        (closeWall && s.currentSpeed > 15.4);
      o[16] = pinnedLowCurb ? 3.5 : (needTrim ? 1.5 : 0);

      const f7Surf = map.floor(s.x + 7.0 * fX, s.z + 7.0 * fZ, s.y + probeTop);
      const f34 = features(3.4, 0), f45 = features(4.6, 0), f7 = f7Surf.y;
      const landingClear = wallSteer === 0 && !isWallAt(16.5, 0) && !isWallAt(24.5, 0) && (!isV9 || !isWallAt(Math.max(18.0, s.currentSpeed * 1.45), 0));
      const midContinuousRamp = f2 > s.y + 0.22 && f45 > f2 + 0.22 && f7 > f45 - 0.15;
      const atCoveDrop = s.ground.id === '425' && s.x >= -15.5 && f45 < s.y - 0.35 && s.currentSpeed >= 8.5;
      const atBridgeLaunch = bridgeApproach && s.z <= 26.0 && s.z >= 24.0 && s.currentSpeed >= 11.2 && s.currentSpeed <= 13.6;
      const atBridgeDrop = onCentralBridge && s.z <= -9.8 && s.z >= -13.8 && s.currentSpeed >= 8.5;
      const atSkywalkLaunch = skywalkApproach && s.z >= 53.8 && s.z <= 56.8 && s.currentSpeed >= 12.0 && s.currentSpeed <= 16.2;
      const atEastSkyDrop = s.ground.id === '385' && s.z <= -7.5 && s.x <= 114.0 && fX < -0.52 && s.currentSpeed >= 8.5;
      const atCone393Launch = cone393Approach && s.z >= 59.5 && s.z <= 64.5 && s.currentSpeed >= 10.2 && s.currentSpeed <= 14.6;
      const perimeterZone = isV9 ? (s.z > 68.5 || s.x < -17.5 || s.x > 114.5) : (s.z > 65.0 || s.x < 27.5);
      const holdLineForKeyMount = perimeterZone || reenteringPark || aligningFor411 || northTurn411 || aligningFor362 || (aligningFor393 && !cone393Approach) || onCentralBridge || onEastSky;
      const kickerSpeedOk = (s.ground.id !== '393' || s.currentSpeed <= 14.6) && (!isV9 || upSlope < 0.28 || s.currentSpeed <= 15.0);
      const atRampLip = landingClear && !holdLineForKeyMount && s.ground.type === 1 && kickerSpeedOk && (
        (upSlope >= 0.18 && (f34 < s.y + upSlope * 1.5 - 0.35 || f45 < Math.max(s.y, f2) - 0.30)) ||
        (!midContinuousRamp && f2 > s.y + 0.22 && f45 < f2 - 0.35)
      ) && s.currentSpeed >= 10.0;
      const atStepUp = landingClear && !midContinuousRamp && !holdLineForKeyMount && (s.ground.type === 1 || f7Surf.type === 1) && f2 <= s.y + 0.38 && ((f45 >= s.y + 0.68 && f45 <= s.y + 4.3) || (f7 >= s.y + 0.85 && f7 <= s.y + 4.3 && f45 >= s.y - 0.2)) && s.currentSpeed >= 8.5;
      const atLedgeDrop = landingClear && !holdLineForKeyMount && s.ground.type === 1 && s.y > 2.2 && s.surfaceDist >= 6.0 && f45 < s.y - 0.90 && s.currentSpeed >= 10.0;
      const trickReady = atBridgeLaunch || atBridgeDrop || atSkywalkLaunch || atEastSkyDrop || atCone393Launch || atCoveDrop || (s.frame - s.lastTrickFrame >= 175);
      const nearEdgeDrop = isV9
        ? (s.jumpChargeTicks >= 7 && features(1.25, 0) < s.y - 0.35)
        : (s.jumpChargeTicks >= 10 && features(1.15, 0) < -0.22);
      if (s.jumpChargeTicks >= 15 || nearEdgeDrop) {
        o[20] = -1.25;
      } else if (s.jumpChargeTicks > 0) {
        o[20] = 1.45;
      } else {
        o[20] = (trickReady && (atCoveDrop || atBridgeLaunch || atBridgeDrop || atSkywalkLaunch || atEastSkyDrop || atCone393Launch || atRampLip || atStepUp || atLedgeDrop)) ? 1.40 : -0.85;
      }
      const carveHills = s.ground.type === 0 && (carvingLedgeLine || (needEastSky2 && s.z < -20 && (s.counts.uphillCarves || 0) < 1) || (!needBridge1 && !needEastSky2 && s.z < -18 && s.counts.carves < 3));
      if (carveHills) {
        const curDir = s.carveLine.dir || -(s.carveLine.lastDir || 1);
        const arcProg = Math.min((s.carveLine.arcYaw || 0) / .52, (s.carveLine.arcDist || 0) / 2.55);
        const wantTurn = arcProg < 1.0 ? curDir : -curDir;
        o[18] = wantTurn * sgn * 1.65;
        if (s.z < -12) beaconScale = carvingLedgeLine ? 0.32 : 0.25;
      } else if (o[20] < 0 && wallSteer === 0 && !holdLineForKeyMount) {
        o[18] = 0.38 * Math.sin(s.frame * 0.045 + s.seed * 0.7) * sgn;
      } else {
        o[18] = 0;
      }
    }
    o[19] = wallSteer;
    o[21] = clamp(-((bx * rX + bz * rZ) / bd) * beaconScale, -1.5, 1.5);
  }
  o[22] = s.seen.has(id(s.x + 9 * fX, s.z + 9 * fZ)) ? 0 : 1;
  o[23] = s.seen.has(id(s.x + 8 * fX + 6 * rX, s.z + 8 * fZ + 6 * rZ)) ? 0 : 1;
  o[24] = s.seen.has(id(s.x + 8 * fX - 6 * rX, s.z + 8 * fZ - 6 * rZ)) ? 0 : 1;
  o[25] = unity ? clamp((s.velUy * 100) / 16, -1.5, 1.5) : clamp(s.vy / 14, -1, 1);
  o[26] = unity ? (s.jumpHeight / 0.15) : (s.chargeLock > 0 ? 1 : 0);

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
  if (unity && s.version === 6) {
    if (s.grounded && s.acceleration < -0.005) a[0] = -a[0];
  }
  return a;
}

export function policyStep(s, map, w, humanAction = null, botEnabled = true, mirror = false) {
  if (s.physics === 'unity') {
    if ((s.unstuckTicks || 0) > 0) s.unstuckTicks--;
    if (s.grounded && s.currentSpeed < 0.45 && (s.unstuckTicks || 0) <= 0) {
      s.stalledTicks = (s.stalledTicks || 0) + 1;
    } else {
      s.stalledTicks = 0;
    }
    const accSign = s.acceleration < -0.005 ? -1 : 1;
    const fastFlag =
      s.currentSpeed > 15.6 ||
      (s.version === 7 && s.ground.id === '411' && s.currentSpeed > 14.1) ||
      (s.version >= 8 && (
        (s.ground.id === '411' && s.currentSpeed > 11.8) ||
        (s.ground.id === '397' && s.z < 2 && s.currentSpeed > 12.2) ||
        (s.ground.id === '362' && s.currentSpeed > 14.4) ||
        (s.ground.id === '385' && s.z < 4 && s.currentSpeed > 12.8)
      ));
    const surfChanged = s.version >= 7 && s.grounded && s.ground.id !== s.lastDecideGroundId;
    const v9GenericLipWake = s.version >= 9 && s.grounded && s.jumpChargeTicks >= 7 &&
      map.floor(s.x - Math.sin(s.yaw) * 1.25, s.z - Math.cos(s.yaw) * 1.25, s.y + 6.8).y < s.y - 0.35;
    const chargeReady = s.version >= 8 && s.grounded && (
      v9GenericLipWake ||
      s.jumpChargeTicks === 15 ||
      (s.jumpChargeTicks >= 10 && (
        (s.ground.id === '411' && s.z <= 24.15) ||
        (s.ground.id === '397' && s.z <= -13.4) ||
        (s.ground.id === '385' && s.x <= 108.8)
      )) ||
      (s.jumpChargeTicks === 0 && (
        (s.ground.id === '411' && s.z <= 26.2 && s.z >= 24.4) ||
        (s.ground.id === '397' && s.z <= -9.8 && s.z >= -12.8) ||
        (s.ground.id === '362' && s.z >= 53.8 && s.z <= 56.2) ||
        (s.ground.id === '393' && s.z >= 59.5 && s.z <= 63.5) ||
        (s.ground.id === '385' && s.z <= -7.5 && s.x <= 114.0)
      ))
    );
    const stateChanged = chargeReady || (s.prev && s.prev.grounded !== s.grounded) || surfChanged || (s.grounded && (accSign !== (s.lastAccSign ?? 1) || fastFlag !== !!s.wasFast));
    if (botEnabled && (stateChanged || s.frame % 4 === 0) && !s.cool) {
      s.lastAccSign = accSign;
      s.wasFast = fastFlag;
      s.lastDecideGroundId = s.ground.id;
      decide(s, map, w, mirror);
    }
    const act = humanAction || !botEnabled ? blendActions(s.action, humanAction, botEnabled, new Float64Array(OUTPUTS)) : s.action;
    moveUnity(s, map, act, botEnabled);
    return;
  }
  if (botEnabled && s.frame % 4 === 0 && !s.cool && s.grounded) decide(s, map, w, mirror);
  const act = humanAction || !botEnabled ? blendActions(s.action, humanAction, botEnabled, new Float64Array(OUTPUTS)) : s.action;
  move(s, map, act, botEnabled);
}
