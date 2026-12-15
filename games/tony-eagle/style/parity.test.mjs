import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileMap } from './map.mjs';
import { hillCarveSample, ledgeMount } from './line.mjs';
import {
  WEIGHTS,
  GAME_START,
  PLAZA_START,
  CLASSIC_NAMES,
  HYBRID_TRICKS,
  HIGH_CENTRAL_IDS,
  newRun,
  move,
  policyStep,
  roundLimitTicks,
  spinCheckerUnity,
  detectTrickNamesUnity,
  blendActions,
  isClassicChampion,
  orderChampions,
  defaultChampionIndex,
  formatChampionLabel
} from './style-sim.mjs';
import { V2_WEIGHTS, ELITE_COUNT, ACTIVE_VERSION, preserveTopElites, episodeFitness, evaluateRollout, harvestChampions } from './train-overnight.mjs';

const scene = JSON.parse(fs.readFileSync(new URL('./assets/scene.json', import.meta.url), 'utf8'));
const champions = JSON.parse(fs.readFileSync(new URL('./champions.json', import.meta.url), 'utf8'));
const map = compileMap(scene);

test('trick rosters use pure OG GloveGames full-body tricks with zero kickflips, shuvits, hardflips, or 720s', () => {
  const allNames = [...HYBRID_TRICKS.map(t => t.name), ...CLASSIC_NAMES];
  for (const name of allNames) {
    assert.doesNotMatch(name, /kickflip|shuv|shove|hardflip|heelflip|treflip|360 flip|720/i, `Unexpected board-flip trick ${name}`);
  }
  for (const og of ['RIGHT SWITCH', 'BACKHAND 180', 'LEFTSIDE AGDG', 'RIGHT LUDUM DARE', 'NECK SNAPPER', 'BALLS OF STEEL', 'FRONTSIDE FLIPPER', 'BACKWARD FLIPPER', 'LEFTSIDE TORNADO', 'LEFTSIDE DOLPHIN']) {
    assert.equal(HYBRID_TRICKS.some(t => t.name === og), true, `Missing OG trick ${og}`);
  }
  assert.ok(fs.existsSync(new URL('./assets/GridBox_Collider-59.png', import.meta.url)), 'Expected OG green GridBox_Collider terrain texture');
  const watchSrc = fs.readFileSync(new URL('./watch.mjs', import.meta.url), 'utf8');
  assert.match(watchSrc, /GridBox_Collider-59\.png/);
  assert.match(watchSrc, /0x52cd4a/);
  assert.match(watchSrc, /terrainMaterial=new T\.MeshLambertMaterial\(.*side:T\.DoubleSide/);
  assert.match(watchSrc, /outputColorSpace=T\.NoColorSpace/);
  assert.match(watchSrc, /0x5effff/);
  assert.match(watchSrc, /camPivot\.position\.lerp\(pos,Math\.min\(1,Math\.max\(0,50\*dt\)\)\)/);
  assert.match(watchSrc, /torso\.scale\.set\(0\.6,ty,0\.7\)/);
});

test('archive keeps all 124 classic bots ordered by generation and places highest-fitness latest generation member first', () => {
  for (const c of champions) {
    assert.ok([WEIGHTS, 1094, 1126, 1638].includes(c.weights.length), `Unsupported weight length ${c.weights.length} in champions.json`);
  }
  const ordered = orderChampions(champions);
  const classics = ordered.filter(c => isClassicChampion(c));
  assert.equal(classics.length, 124);
  for (let i = 0; i < classics.length; i++) {
    const c = classics[i];
    assert.ok([WEIGHTS, 1638].includes(c.weights.length));
    if (i > 0) {
      const prev = classics[i - 1];
      assert.ok(prev.generation < c.generation || (prev.generation === c.generation && prev.run <= c.run));
    }
  }

  const mockModernA = { version: 5, physics: 'footbrake', generation: 12, run: 701, fitness: 1800, score: 1500, weights: new Array(V2_WEIGHTS).fill(0) };
  const mockModernB = { version: 5, physics: 'carve', generation: 12, run: 801, fitness: 2450, score: 2100, latestWinner: true, weights: new Array(V2_WEIGHTS).fill(0) };
  const mockModernEarly = { version: 5, physics: 'footbrake', generation: 5, run: 701, fitness: 2900, score: 2500, weights: new Array(V2_WEIGHTS).fill(0) };
  const mixed = orderChampions([...classics.slice(0, 5), mockModernA, mockModernEarly, mockModernB]);
  assert.equal(mixed[0], mockModernB);
  assert.equal(mixed[1], mockModernEarly);
  assert.equal(mixed[2], mockModernA);
  assert.equal(defaultChampionIndex(mixed), 0);
  assert.match(formatChampionLabel(mixed[0], true), /Latest Winner .* Gen 12 .* Run 801 \[Carve\] \(Default\)/);
});

test('two-controller K co-op blending cancels opposing left/right and up/down inputs and supports solo human mode', () => {
  const bot = new Float64Array([1, 1, 1, 0.5, -0.4, 0.2]);
  const humanOpposite = new Float64Array([-1, -1, -1, -0.5, 0.4, 0]);
  const cancelled = blendActions(bot, humanOpposite, true);
  assert.equal(cancelled[0], 0);
  assert.equal(cancelled[1], 0);
  assert.equal(cancelled[2], 0);

  const solo = blendActions(bot, new Float64Array([0.8, -0.6, 1, -0.5, 0, 0]), false);
  assert.ok(Math.abs(solo[0] - 0.8) < 1e-6);
  assert.ok(Math.abs(solo[1] - -0.6) < 1e-6);
});

test('hillCarveSample rewards both uphill climbs and downhill S-carves on green terrain and rejects shallow wiggles in deep mode', () => {
  const seg = (sign, y) => ({ steer: sign * .65, yawDelta: sign * .042, distance: .24, slope: .22, type: 0, speed: 7.5, y });
  const upMemo = {}, downMemo = {}, shallowMemo = {}, deepMemo = {};
  let yUp = 1.0, yDown = 5.0, yDeep = 1.0, upHit = null, downHit = null, shallowHit = null, deepHit = null;
  for (const d of [1, -1, 1]) {
    for (let i = 0; i < 16; i++) {
      yUp += .035;
      yDown -= .035;
      upHit ||= hillCarveSample(upMemo, seg(d, yUp));
      downHit ||= hillCarveSample(downMemo, seg(d, yDown));
      shallowHit ||= hillCarveSample(shallowMemo, { ...seg(d, yUp), yawDelta: d * .018, deep: true });
    }
    for (let i = 0; i < 14; i++) {
      yDeep += .035;
      deepHit ||= hillCarveSample(deepMemo, { ...seg(d, yDeep), yawDelta: d * .045, deep: true });
    }
  }
  assert.equal(upHit, 'uphill');
  assert.equal(downHit, 'downhill');
  assert.equal(shallowHit, null, 'Shallow 14-degree wiggle must not count as a deep hill carve');
  assert.equal(deepHit, 'uphill', 'Sweeping 30-degree+ S-arcs count as a deep hill carve');
});

test('cleanly hopping UP onto central high platforms (397 and 349) scores High platform step-ups even at precision speeds', () => {
  assert.equal(ledgeMount({ ollie: true, air: 24, distance: 6.5, rise: 4.2, stepUp: 3.4, landingType: 1, takeoffId: '411', landingId: '397', landingSlope: 0.11, speed: 9.0 }), true);
  assert.equal(ledgeMount({ ollie: false, air: 24, distance: 6.5, rise: 4.2, stepUp: 3.4, landingType: 1, takeoffId: '411', landingId: '397', landingSlope: 0.11, speed: 9.0 }), false);
  assert.equal(ledgeMount({ ollie: true, air: 24, distance: 6.5, rise: 1.2, stepUp: -1.0, landingType: 1, takeoffId: '411', landingId: '305', landingSlope: 0, speed: 9.0 }), false);

  // Controlled-speed jump off ramp 411 up onto central sky-bridge 397 (y ~ 9.1m)
  const s = newRun(map, 4, [47, 30.5, 0, 7], true, 'footbrake', 5);
  s.x = 47; s.z = 30.5; s.yaw = 0; map.floor(s.x, s.z, 7, s.ground); s.y = s.ground.y; s.v = 9.5;
  let popped = false;
  for (let t = 0; t < 105; t++) {
    const hop = !popped && s.grounded && s.z <= 27.2 && s.z >= 24.2 ? 1 : 0;
    const wg = s.grounded;
    move(s, map, [1, 0, hop, 0, 0, 0]);
    if (wg && !s.grounded) popped = true;
    if (popped && s.grounded) break;
  }
  assert.equal(s.counts.bails, 0);
  assert.equal(HIGH_CENTRAL_IDS.has(s.ground.id), true);
  assert.equal(s.ground.id, '397');
  assert.equal(s.counts.stepUps, 1);
  assert.equal(s.counts.highPlatforms, 1);
  assert.ok(s.events.some(e => /High platform \u00b7 CLEAN HOP/.test(e.tag)), `Expected High platform event, got ${JSON.stringify(s.events)}`);
});

test('low-speed wall bumps are penalized while high-speed glancing wall bounces redirect and transfer energy', () => {
  // 1. Low-speed wall bump against central platform 349 west wall (x = 31, z = 39)
  const slow = newRun(map, 4, [29.2, 39, -Math.PI / 2, 2], true, 'footbrake', 5);
  slow.x = 29.2; slow.z = 39; slow.yaw = -Math.PI / 2; map.floor(slow.x, slow.z, 2, slow.ground); slow.y = slow.ground.y; slow.v = 7.5;
  for (let t = 0; t < 20; t++) move(slow, map, [1, 0, 0, 0, 0, 0]);
  assert.ok(slow.counts.wallBumps >= 1, 'Expected low-speed wall bump count');
  assert.ok(slow.counts.lowWallTicks >= 1, 'Expected lowWallTicks increment');
  assert.ok(slow.events.some(e => e.tag === 'Wall bump' && e.pts < 0), 'Expected negative Wall bump score event');

  // 2. High-speed oblique wall bounce against north boundary wall (z = 82) redirects away cleanly without penalty
  const fast = newRun(map, 4, [30, 80.6, Math.PI * 0.75, 2], true, 'footbrake', 5);
  fast.x = 30; fast.z = 80.6; fast.yaw = Math.PI * 0.75; map.floor(fast.x, fast.z, 2, fast.ground); fast.y = fast.ground.y; fast.v = 16.5;
  for (let t = 0; t < 12; t++) move(fast, map, [1, 0, 0, 0, 0, 0]);
  assert.equal(fast.counts.wallBumps, 0, 'High-speed glancing bounce should not be punished as low-speed wall bump');
  assert.ok(fast.wallBounceTimer > 0, 'High-speed glancing bounce should arm energy-transfer window');
  assert.ok(fast.v > 13.5, `Expected high speed preserved after bounce, got ${fast.v}`);
});

test('overtricking pacing, speed consistency, and gentle swerves shape episodeFitness while allowing 1-2 footbrake stops', () => {
  const baseEp = {
    score: 6500,
    counts: { tricks: 8, ramps: 2, ledges: 2, stepUps: 1, highPlatforms: 1, gaps: 1, carves: 3, uphillCarves: 1, downhillCarves: 2, parkReturns: 1, doubles: 0, switches: 2, bails: 0, wallBumps: 0, lowWallTicks: 0, wallBounces: 1, overtricks: 0, stops: 1, distance: 520 },
    hillDistance: 95, returnedToPark: true, minZ: -78, obstacles: 6, uniqueTricks: 4, directionChanges: 8, netCircles: 0.7,
    meanSteer: 0.03, meanSpeed: 16.2, highSpeedPct: 82, lowSpeedPct: 5.5, unbrakedSpeedDropSum: 3, stiffStraightTicks: 20, gentleWeaves: 8, twitchTicks: 0
  };
  const cleanFastFit = episodeFitness(baseEp, 25);
  const wallSlowSpamFit = episodeFitness({
    ...baseEp,
    counts: { ...baseEp.counts, tricks: 16, overtricks: 4, wallBumps: 5, lowWallTicks: 28, stops: 5 },
    meanSpeed: 8.2, highSpeedPct: 20, lowSpeedPct: 38, unbrakedSpeedDropSum: 35, stiffStraightTicks: 260, gentleWeaves: 1
  }, 25);
  const twoPivotStopsFit = episodeFitness({ ...baseEp, counts: { ...baseEp.counts, stops: 2 }, lowSpeedPct: 7.0 }, 25);
  assert.ok(cleanFastFit > wallSlowSpamFit + 3500, 'Clean high-speed swerving line must strongly beat slow wall-bumping overtricking');
  assert.equal(cleanFastFit, twoPivotStopsFit, 'Up to 2 brief foot-brake pivot stops within 7.5% low-speed budget incur zero penalty');
});

test('foot-drag brake stops rapidly, stopped kickturn pivots faster, RIGHT SWITCH 180 persists, and double flips require big hangtime', () => {
  const coast = newRun(map, 97, PLAZA_START, false, 'footbrake');
  const drag = newRun(map, 97, PLAZA_START, false, 'footbrake');
  coast.v = 16; drag.v = 16;
  for (let t = 0; t < 28; t++) {
    move(coast, map, [0, 0, 0, 0, 0, 0]);
    move(drag, map, [-1, 0, 0, 0, 0, 0]);
  }
  assert.equal(drag.v, 0);
  assert.ok(coast.v > 10);

  const stoppedModern = newRun(map, 97, PLAZA_START, false, 'footbrake');
  const stoppedClassic = newRun(map, 97, PLAZA_START, false, 'classic');
  const y0 = stoppedModern.yaw;
  move(stoppedModern, map, [0, 1, 0, 0, 0, 0]);
  move(stoppedClassic, map, [0, 1, 0, 0, 0, 0]);
  assert.ok(Math.abs(stoppedModern.yaw - y0) > Math.abs(stoppedClassic.yaw - y0) * 2.5);

  const sw = newRun(map, 97, PLAZA_START, true, 'footbrake');
  sw.v = 11;
  for (let i = 0; i < 4; i++) move(sw, map, [1, 0, 1, 0.8, 0, 0]);
  move(sw, map, [1, 0, 0, 0.8, 0, 0]);
  assert.equal(sw.grounded, false);
  assert.equal(HYBRID_TRICKS[sw.kind].name, 'RIGHT SWITCH');
  for (let i = 0; i < 60 && !sw.grounded; i++) move(sw, map, [0, 0, 0, 0, 0, 0]);
  assert.equal(sw.grounded, true);
  assert.equal(sw.counts.bails, 0);
  assert.equal(sw.switchStance, true);

  const flatDbl = newRun(map, 97, PLAZA_START, true, 'footbrake');
  flatDbl.v = 12;
  for (let i = 0; i < 8; i++) move(flatDbl, map, [1, 0, 1, 0, -0.8, 0.9]);
  assert.equal(HYBRID_TRICKS[flatDbl.kind].name, 'DOUBLE BALLS OF STEEL');
  for (let i = 0; i < 70 && !flatDbl.grounded && !flatDbl.cool; i++) move(flatDbl, map, [0, 0, 0, 0, 0, 0]);
  assert.equal(flatDbl.counts.bails, 1);

  const bigAirDbl = newRun(map, 97, PLAZA_START, true, 'footbrake');
  bigAirDbl.v = 18;
  for (let i = 0; i < 8; i++) move(bigAirDbl, map, [1, 0, 1, 0, -0.8, 0.9]);
  bigAirDbl.vy = 13.8;
  bigAirDbl.slope0 = 0.42;
  bigAirDbl.uphill0 = 0.42;
  bigAirDbl.type0 = 1;
  for (let i = 0; i < 90 && !bigAirDbl.grounded && !bigAirDbl.cool; i++) move(bigAirDbl, map, [0, 0, 0, 0, 0, 0]);
  assert.equal(bigAirDbl.counts.bails, 0);
  assert.equal(bigAirDbl.counts.doubles, 1);
  assert.equal(bigAirDbl.counts.ramps, 1);
});

test('trainer top-3 elitism preserves the top 3 parent weight vectors unchanged', () => {
  const ranked = [
    { weights: [1, 2, 3], fit: 900 },
    { weights: [4, 5, 6], fit: 850 },
    { weights: [7, 8, 9], fit: 810 },
    { weights: [10, 11, 12], fit: 400 }
  ];
  assert.equal(ELITE_COUNT, 3);
  const elites = preserveTopElites(ranked);
  assert.equal(elites.length, 3);
  assert.deepEqual(elites, [[1, 2, 3], [4, 5, 6], [7, 8, 9]]);
});

test('harvestChampions falls back to distinct-weight milestone runners and preserves prior archives', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tony-harvest-'));
  try {
    const wA = new Array(V2_WEIGHTS).fill(0.11);
    const wB = new Array(V2_WEIGHTS).fill(0.22);
    fs.mkdirSync(path.join(tmpRoot, 'run-701'), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, 'run-702'), { recursive: true });
    const rec701 = { version: ACTIVE_VERSION, physics: 'footbrake', run: 701, generation: 30, seed: 97, name: 'A', fitness: 18000, score: 20000, coveBails: 0, weights: wA };
    const rec702 = { version: ACTIVE_VERSION, physics: 'footbrake', run: 702, generation: 30, seed: 97, name: 'B', fitness: 17000, score: 19000, coveBails: 0, weights: wB };
    fs.writeFileSync(path.join(tmpRoot, 'run-701', 'latest.json'), JSON.stringify(rec701));
    fs.writeFileSync(path.join(tmpRoot, 'run-701', 'gen-000030.json'), JSON.stringify(rec701));
    fs.writeFileSync(path.join(tmpRoot, 'run-702', 'latest.json'), JSON.stringify(rec702));
    fs.writeFileSync(path.join(tmpRoot, 'run-702', 'gen-000030.json'), JSON.stringify(rec702));

    const priorSample = champions.filter(c => isClassicChampion(c)).slice(0, 3);
    const merged = harvestChampions(tmpRoot, priorSample);
    assert.equal(merged[0].run, 701);
    assert.equal(merged[0].latestWinner, true);
    assert.equal(merged.some(c => c.run === 702 && c.generation === 30), true, 'Distinct-weight runner at milestone Gen 30 must be preserved');
    assert.equal(merged.filter(c => isClassicChampion(c)).length, 3);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('terrain seam, solid obstacle blocking, ceiling bonks, and preserved classic/modern archive runs remain intact', () => {
  for (let x = 6; x <= 114; x += 12) {
    const f = map.floor(x, -1.5, 0.25, {});
    assert.equal(f.type, 0);
    assert.ok(f.y >= -1.2 && f.y <= 0.25);
  }
  assert.equal(map.blocked(46, 30, 0), true);
  assert.equal(map.blocked(50, 0, 0), false);
  assert.equal(map.blocked(50, 0, 6.5), true);

  const cove = newRun(map, 97, GAME_START, false, 'footbrake');
  assert.equal(cove.y, 4.5);
  assert.equal(cove.ground.id, '425');

  const classicBot = champions.find(c => isClassicChampion(c) && c.run === 74 && c.generation === 20);
  const s = newRun(map, 97, PLAZA_START, false, 'classic');
  for (let t = 0; t < 2200; t++) {
    const prevY = s.y, wasAir = !s.grounded && s.cool === 0;
    policyStep(s, map, classicBot.weights);
    if (s.cool === 0) assert.equal(map.blocked(s.x, s.z, s.y, s.prev.x, s.prev.z), false);
    if (wasAir && s.grounded && s.cool === 0) assert.ok(s.y <= prevY + 0.09);
  }

  const v4Bot = champions.find(c => c.version === 4 && c.run === 501);
  if (v4Bot) {
    const s4 = newRun(map, v4Bot.seed ?? 97, GAME_START, false, v4Bot.physics, v4Bot.version);
    for (let t = 0; t < 2200; t++) policyStep(s4, map, v4Bot.weights);
    assert.equal(s4.counts.bails, 0, 'Preserved v4 champion must keep 0 bails');
  }
});

test('all local asset URLs referenced by Tony Eagle and style viewer exist with exact case', () => {
  const styleDir = path.dirname(fileURLToPath(import.meta.url));
  const gameDir = path.resolve(styleDir, '..');
  const assertCaseExact = (baseDir, relUrl) => {
    const clean = relUrl.split('?')[0].split('#')[0];
    const full = path.resolve(baseDir, clean);
    const rel = path.relative(gameDir, full);
    let cur = gameDir;
    for (const part of rel.split(path.sep).filter(Boolean)) {
      const entries = fs.readdirSync(cur);
      assert.ok(entries.includes(part), `Missing case-exact segment '${part}' for ${relUrl}`);
      cur = path.join(cur, part);
    }
    assert.ok(fs.statSync(cur).size > 0, `Empty asset ${cur}`);
  };

  for (const f of [
    'index.html',
    'player.js',
    'leaderboard.js',
    'leaderboard-snapshot.json',
    'Build/tony-eagle.loader.js',
    'Build/tony-eagle.data',
    'Build/tony-eagle.framework.js',
    'Build/tony-eagle.wasm',
    'style/index.html'
  ]) {
    assertCaseExact(gameDir, f);
  }

  const styleHtml = fs.readFileSync(path.join(styleDir, 'index.html'), 'utf8');
  for (const m of styleHtml.matchAll(/['"](\.\/[^'"]+\.[a-z0-9]+(?:\?[^'"]*)?)['"]/gi)) {
    assertCaseExact(styleDir, m[1]);
  }
  const watchSrc = fs.readFileSync(path.join(styleDir, 'watch.mjs'), 'utf8');
  for (const m of watchSrc.matchAll(/['"](\.\/[^'"]+\.[a-z0-9]+(?:\?[^'"]*)?)['"]/gi)) {
    assertCaseExact(styleDir, m[1]);
  }
  for (const t of Object.values(scene.textures || {})) {
    assertCaseExact(path.join(styleDir, 'assets'), t.url);
  }
});

test('100Hz Unity PlayerMove physics executes constant-rate 217.8 deg/s flips, 4.5m ollies, and TrickSphere detection', () => {
  assert.equal(map.trickSphere.length, 26);

  // 1. Flat ollie height (~4.5m with maxJump=0.15, gravity=0.25, dt=0.01)
  const ollieRun = newRun(map, 0, [6, 48, -Math.PI / 2, 2.0], true, 'unity', 6);
  for (let t = 0; t < 300; t++) move(ollieRun, map, [1, 0, 0, 0, 0, 0], false);
  const yBase = ollieRun.y;
  for (let t = 0; t < 16; t++) move(ollieRun, map, [1, 0, 1, 0, 0, 0], false);
  move(ollieRun, map, [1, 0, 0, 0, 0, 0], false);
  let maxRise = 0;
  for (let t = 0; t < 200 && !ollieRun.grounded; t++) {
    move(ollieRun, map, [0, 0, 0, 0, 0, 0], false);
    maxRise = Math.max(maxRise, ollieRun.y - yBase);
  }
  assert.ok(maxRise >= 4.45 && maxRise <= 4.65, `Expected ~4.5m Unity ollie rise, got ${maxRise}`);
  assert.equal(ollieRun.counts.bails, 0);

  // 2. Strictly constant-rate aerial backflip (NECK SNAPPER) & frontflip (BALLS OF STEEL) + TrickSphere detection
  for (const [expectedTrick, pitchInput] of [['NECK SNAPPER', -1], ['BALLS OF STEEL', 1]]) {
    const s = newRun(map, 0, PLAZA_START, false, 'unity', 6);
    s.y = 40; s.grounded = false; s.jumping = true;
    const stepDegs = [];
    for (let i = 0; i < 172; i++) {
      const qPrev = s.qU.slice();
      move(s, map, [pitchInput, 0, 0, 0, 0, 0], false);
      if (i >= 5) {
        const dot = Math.min(1, Math.abs(qPrev[0] * s.qU[0] + qPrev[1] * s.qU[1] + qPrev[2] * s.qU[2] + qPrev[3] * s.qU[3]));
        stepDegs.push(2 * Math.acos(dot) * 180 / Math.PI);
      }
    }
    spinCheckerUnity(s, map.trickSphere, true);
    const minDeg = Math.min(...stepDegs), maxDeg = Math.max(...stepDegs);
    assert.ok(Math.abs(minDeg - 2.178) < 1e-3 && Math.abs(maxDeg - 2.178) < 1e-3, `Expected constant 2.178 deg/tick, got [${minDeg}, ${maxDeg}]`);
    assert.equal(detectTrickNamesUnity(s.trickBlocks).includes(expectedTrick), true);
  }

  // 3. Landed constant-rate NECK SNAPPER off Cone 393 into open air
  const rampFlip = newRun(map, 0, [43.5, 42, Math.PI, 2.0], true, 'unity', 6);
  let popped = false;
  for (let t = 0; t < 480; t++) {
    const wantCharge = !popped && rampFlip.grounded && rampFlip.z >= 59.5 && rampFlip.z <= 64.5;
    const doFlip = popped && !rampFlip.grounded && (rampFlip.totalPitchDeg || 0) < 355;
    const act = popped && !rampFlip.grounded ? [doFlip ? -1 : 0, 0, 0, 0, 0, 0] : [1, 0, wantCharge ? 1 : 0, 0, 0, 0];
    const wasAir = !rampFlip.grounded;
    move(rampFlip, map, act, false);
    if (!wasAir && !rampFlip.grounded) popped = true;
    if (wasAir && rampFlip.grounded) {
      move(rampFlip, map, [1, 0, 0, 0, 0, 0], false);
      break;
    }
  }
  assert.equal(rampFlip.counts.bails, 0);
  assert.equal(rampFlip.counts.ramps, 1);
  assert.ok(rampFlip.notableEvents.some(e => e.tag.includes('NECK SNAPPER')));
});

test('default top champion completes a full 55s showcase with zero bails, green hill carves, park return, and high speed', () => {
  const ordered = orderChampions(champions);
  const top = ordered[defaultChampionIndex(ordered)];
  assert.equal(isClassicChampion(top), false);
  const probe = newRun(map, top.seed ?? 97, GAME_START, false, top.physics, top.version);
  const roll = evaluateRollout(map, top.weights, GAME_START, top.seed ?? 97, roundLimitTicks(probe), probe.physics, false, true, probe.version);
  assert.equal(roll.counts.bails, 0, 'Default showcase champion must have 0 bails');
  assert.ok(roll.counts.carves >= 2, `Expected >= 2 green-hill S-carves, got ${roll.counts.carves}`);
  assert.equal(roll.returnedToPark, true, 'Expected default champion to return to skatepark');
  assert.ok(roll.meanSpeed >= 14.5, `Expected high meanSpeed >= 14.5, got ${roll.meanSpeed}`);
  assert.ok(roll.netCircles < 2.0, `Expected non-looping trajectory, got ${roll.netCircles}`);
  assert.ok((roll.backwardsPct ?? 0) < 8.0, `Expected forward-facing camera (<8% backwards), got ${roll.backwardsPct}%`);
  assert.ok((roll.counts.ramps || 0) >= 1, `Expected >= 1 ramp launch in default showcase, got ${roll.counts.ramps}`);
  assert.ok((roll.counts.highPlatforms || 0) >= 1, `Expected >= 1 central high-platform (397/349) mount in default showcase, got ${roll.counts.highPlatforms}`);
  assert.ok((roll.events || []).some(e => /NECK SNAPPER|BALLS OF STEEL/.test(e.tag)), 'Expected default showcase champion to land constant-rate NECK SNAPPER / BALLS OF STEEL flips');
});
