import fs from 'node:fs';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { compileMap } from './map.mjs';
import {
  newRun,
  policyStep,
  INPUTS,
  OUTPUTS,
  GAME_START,
  PLAZA_START,
  isClassicChampion,
  orderChampions
} from './style-sim.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCENE_PATH = path.join(__dirname, 'assets', 'scene.json');
const CHAMPIONS_PATH = path.join(__dirname, 'champions.json');

export const V2_HIDDEN = 32;
export const V2_WEIGHTS = (INPUTS + 1) * V2_HIDDEN + (V2_HIDDEN + 1) * OUTPUTS;
export const ELITE_COUNT = 3;
export const ACTIVE_VERSION = 5;

export function preserveTopElites(ranked, count = ELITE_COUNT) {
  return ranked.slice(0, Math.min(count, ranked.length)).map(item => item.weights.slice());
}

function makeRng(seed) {
  let x = (seed >>> 0) || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

function buildStartBank(map) {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [.707, .707], [-.707, .707], [.707, -.707], [-.707, -.707]];
  const ramps = [], hills = [], approaches = [    // Dedicated approaches to central high platforms (411 -> 397 sky-bridge and 411 -> 349 tabletop)
    [47, 43, 0, 1.0],
    [47, 36, 0, 1.5],
    [45, 26, 0.80 * Math.PI, 5.5],
    [26, 45, -Math.PI / 2, 1.0],
    [55, -23, Math.PI, 5.2]
  ];
  for (let x = 4; x <= 114; x += 3) {
    for (let z = -148; z <= 74; z += 3) {
      const f = { ...map.floor(x, z, 13) };
      const g = Math.hypot(f.gx, f.gz);
      if (f.y < -2 || f.y > 11 || g > .72 || map.blocked(x, z, f.y)) continue;
      if (!dirs.slice(0, 4).every(([a, b]) => Math.abs(map.floor(x + a * .9, z + b * .9, f.y + .8).y - f.y) < .7)) continue;
      if (f.type === 0 && g >= .10 && g <= .55) {
        const downYaw = Math.atan2(f.gx, f.gz);
        hills.push([x, z, downYaw, f.y + .85]);
        hills.push([x, z, downYaw + Math.PI, f.y + .85]);
      }
      if (z >= -36) {
        for (const [dx, dz] of dirs) {
          const ahead = map.floor(x + dx * 7, z + dz * 7, f.y + 6.8);
          const ag = Math.hypot(ahead.gx, ahead.gz);
          const yaw = Math.atan2(-dx, -dz);
          if (ahead.type === 1 && ((ag >= .16 && ahead.y > f.y + .4 && f.y <= 1.5) || (ahead.y >= f.y + .75 && ahead.y <= f.y + 4.8 && ag <= .45))) {
            approaches.push([x, z, yaw, f.y + .85]);
          } else if (f.type === 1 && f.y > 1.2 && ahead.y > -8 && f.y - ahead.y > 1.1) {
            ramps.push([x, z, yaw, f.y + .85]);
          }
        }
      }
    }
  }
  return { ramps, hills, approaches };
}

function freshWeights(rng, variant = 0) {
  const w = Array.from({ length: V2_WEIGHTS }, () => (rng() - .5) * .64);
  const off = V2_HIDDEN * (INPUTS + 1);
  const bias = k => off + k * (V2_HIDDEN + 1) + V2_HIDDEN;
  w[bias(0)] = .92 + .18 * rng();  // stay fast by default
  w[bias(1)] = (rng() - .5) * .08;
  w[bias(2)] = -.26 + .20 * rng(); // restrain constant hopping; pop on lips & step-ups
  w[bias(3)] = (rng() - .5) * .26;
  w[bias(4)] = (rng() - .5) * .28;
  w[bias(5)] = -.18 + .26 * rng();

  // Hidden node 0: ramp & step-up ledge detector (uphill slope o[9] + forward step/ramp rise o[20] -> pop!)
  if (variant % 2 === 0) {
    w[0] += .75;
    w[9] += 1.55;
    w[20] += 1.65;
    w[off + 2 * (V2_HIDDEN + 1) + 0] += .82;
    w[off + 4 * (V2_HIDDEN + 1) + 0] += .42;
  }
  // Hidden node 1: hill S-carve & flat gentle-swerve follower (o[18] -> smooth steer)
  if (variant % 4 !== 3) {
    const h1 = INPUTS + 1;
    w[h1 + 18] += 1.45;
    w[off + 1 * (V2_HIDDEN + 1) + 1] += 1.05;
    w[off + 2 * (V2_HIDDEN + 1) + 1] -= .55;
  }
  // Hidden node 2: tour & central high-piece beacon (o[21] -> steer toward 411/397 -> hills -> return)
  if (variant % 3 !== 2) {
    const h2 = 2 * (INPUTS + 1);
    w[h2 + 21] += 1.35;
    w[off + 1 * (V2_HIDDEN + 1) + 2] += .95;
  }
  // Hidden node 3: proactive wall avoidance (o[19] < 0 when wall ahead -> carve away smoothly instead of bonking!)
  {
    const h3 = 3 * (INPUTS + 1);
    w[h3 + 19] -= 1.55;
    w[h3 + 11] += .65;
    w[h3 + 12] -= .65;
    w[off + 1 * (V2_HIDDEN + 1) + 3] += (variant % 2 === 0 ? .85 : -.85);
  }
  return w;
}

function mutateWeights(rng, a, b, scale, cross) {
  const out = new Array(a.length);
  for (let i = 0; i < a.length; i++) {
    let v = cross && rng() < .22 ? b[i] : a[i];
    if (rng() < .26) v += (rng() + rng() + rng() - 1.5) * scale;
    out[i] = Math.max(-7.5, Math.min(7.5, +v.toFixed(6)));
  }
  return out;
}

export function evaluateRollout(map, weights, start, seed, ticks, physics, mirror = false, collect = false) {
  const s = newRun(map, seed, start, collect, physics, ACTIVE_VERSION);
  let steerSum = 0, groundTicks = 0, leftTicks = 0, rightTicks = 0;
  let speedSum = 0, highSpeedTicks = 0, lowSpeedTicks = 0, unbrakedSpeedDropSum = 0;
  let straightRun = 0, stiffStraightTicks = 0;
  let weaveDir = 0, weaveTicks = 0, gentleWeaves = 0, twitchTicks = 0;
  let netYaw = 0, arcDir = 0, arcYaw = 0, lastConfirmedDir = 0, directionChanges = 0;

  for (let t = 0; t < ticks; t++) {
    const prevYaw = s.yaw, prevV = s.v, wasGrounded = s.grounded && !s.cool;
    policyStep(s, map, weights, null, true, mirror);
    if (s.grounded && !s.cool) {
      const st = s.action[1] * (mirror ? -1 : 1);
      const dy = Math.atan2(Math.sin(s.yaw - prevYaw), Math.cos(s.yaw - prevYaw)) * (mirror ? -1 : 1);
      netYaw += dy;
      if (Math.abs(dy) > 0.004 && s.v > 3) {
        const d = Math.sign(dy);
        if (d === arcDir) arcYaw += Math.abs(dy);
        else { arcDir = d; arcYaw = Math.abs(dy); }
        if (arcYaw >= 0.32 && lastConfirmedDir !== d) {
          if (lastConfirmedDir !== 0) directionChanges++;
          lastConfirmedDir = d;
        }
      }

      speedSum += s.v;
      if (t > 24 && s.v < 6.5) lowSpeedTicks++;
      if (s.v >= 12.5) highSpeedTicks++;
      if (wasGrounded && s.braking === 0 && prevV - s.v > 1.2) {
        unbrakedSpeedDropSum += (prevV - s.v);
      }

      // Straight-line stiffness vs. smooth human-like gentle swerves
      if (s.v > 5.0 && Math.abs(st) < 0.11) {
        straightRun++;
        if (straightRun > 24) stiffStraightTicks++;
      } else {
        straightRun = 0;
      }
      if (s.v > 5.5 && Math.abs(st) >= 0.12) {
        const wd = Math.sign(st);
        if (weaveDir === 0) {
          weaveDir = wd; weaveTicks = 1;
        } else if (wd === weaveDir) {
          weaveTicks++;
        } else {
          if (weaveTicks >= 10 && weaveTicks <= 75) gentleWeaves++;
          else if (weaveTicks < 6) twitchTicks++;
          weaveDir = wd; weaveTicks = 1;
        }
      }

      steerSum += st;
      if (st > .15) leftTicks++;
      else if (st < -.15) rightTicks++;
      groundTicks++;
    }
  }
  const meanSteer = steerSum / Math.max(1, groundTicks);
  const leftPct = 100 * leftTicks / Math.max(1, groundTicks);
  const rightPct = 100 * rightTicks / Math.max(1, groundTicks);
  const meanSpeed = speedSum / Math.max(1, groundTicks);
  const highSpeedPct = 100 * highSpeedTicks / Math.max(1, groundTicks);
  const lowSpeedPct = 100 * lowSpeedTicks / Math.max(1, groundTicks);
  const netCircles = Math.abs(netYaw) / (2 * Math.PI);
  const uniqueTricks = new Set(
    (s.events || [])
      .filter(e => e.tag !== 'New spot' && e.tag !== 'Bail' && e.tag !== 'Wall bump' && !/carve|park!/i.test(e.tag))
      .map(e => e.tag.replace(/^.*\u00b7 /, ''))
  ).size;
  return {
    score: s.score,
    counts: s.counts,
    hillDistance: s.hillDistance,
    returnedToPark: s.returnedToPark,
    minZ: s.minZ,
    obstacles: s.obstacleRepeat.size,
    uniqueTricks,
    directionChanges,
    netCircles,
    spots: s.seen.size,
    meanSteer,
    leftPct,
    rightPct,
    meanSpeed,
    highSpeedPct,
    lowSpeedPct,
    unbrakedSpeedDropSum,
    stiffStraightTicks,
    gentleWeaves,
    twitchTicks,
    events: s.events
  };
}

export function episodeFitness(ep, gen) {
  const c = ep.counts;
  const rampBonus = Math.min(5, c.ramps) * 430;
  const stepUpBonus = Math.min(4, c.stepUps || 0) * 480 + Math.min(2, c.highPlatforms || 0) * 1550;
  const hillCarveBonus = Math.min(5, c.carves) * 600 + Math.min(2, c.uphillCarves || 0) * 360 + Math.min(2, c.downhillCarves || 0) * 360;
  const hillTourBonus = Math.min(110, ep.hillDistance || 0) * 3.4;
  const parkReturnBonus = (ep.returnedToPark ? 640 : 0) + Math.min(3, c.parkReturns || 0) * 680;
  const ledgeBonus = Math.min(4, c.ledges) * 185;
  const gapBonus = Math.min(3, c.gaps) * 145;
  const fullTourBonus =
    ((c.ramps + (c.stepUps || 0)) >= 1 && c.carves >= 2 ? 720 : 0) +
    ((c.highPlatforms || 0) >= 1 && c.carves >= 2 ? 1200 : 0) +
    (c.carves >= 3 && (c.uphillCarves || 0) >= 1 && (c.downhillCarves || 0) >= 1 && ep.returnedToPark ? 1050 : 0) +
    ((c.parkReturns || 0) >= 1 && c.carves >= 2 ? 880 : 0);

  // Speed & velocity consistency: reward fast, smooth flow while allowing 1-2 footbrake pivots or precision platform setups
  const meanSpeed = ep.meanSpeed ?? 12;
  const highSpeedPct = ep.highSpeedPct ?? 50;
  const lowSpeedPct = ep.lowSpeedPct ?? 5;
  const speedBonus =
    Math.min(1, Math.max(0, (meanSpeed - 9.0) / 8.5)) * 680 +
    Math.min(1, Math.max(0, (highSpeedPct - 35) / 50)) * 440;
  const consistencyBonus = Math.max(0, 1 - (ep.unbrakedSpeedDropSum || 0) / 28) * 380;
  const lowSpeedExcess = Math.max(0, lowSpeedPct - 7.5);
  const lowSpeedPenalty = lowSpeedExcess * 42 + Math.max(0, (c.stops || 0) - 2) * 240;

  // Wall bumps vs. clean high-speed bounce transfers
  const wallPenalty = (c.wallBumps || 0) * 390 + (c.lowWallTicks || 0) * 32;
  const wallBounceBonus = Math.min(2, c.wallBounces || 0) * 175;

  // Gentle surfy swerves vs. robotic straight lines or rapid twitching
  const swerveBonus = Math.min(12, ep.gentleWeaves || 0) * 62;
  const straightPenalty = Math.max(0, (ep.stiffStraightTicks || 0) - 55) * 1.65 + (ep.twitchTicks || 0) * 14;

  // Anti-overtricking: keep lines clean and well-spaced
  const excessTricks = Math.max(0, c.tricks - 9);
  const spamPenalty = excessTricks * 255 + excessTricks * excessTricks * 32 + (c.overtricks || 0) * 260;

  const farBoundaryPenalty = Math.max(0, -(ep.minZ ?? 0) - 112) * 22;
  const doubleBonus = Math.min(2, c.doubles) * 320;
  const obstacleBonus = Math.min(9, ep.obstacles) * 145;
  const varietyBonus = Math.min(6, ep.uniqueTricks || 0) * 115;
  const dirChangeBonus = Math.min(10, ep.directionChanges || 0) * 140;
  const switchBonus = Math.min(4, c.switches) * 75;
  const travelBonus = Math.min(620, c.distance) * .45;

  const steerBiasExcess = Math.max(0, Math.abs(ep.meanSteer) - .20);
  const circleExcess = Math.max(0, (ep.netCircles || 0) - 1.85);
  const biasPenalty = steerBiasExcess * steerBiasExcess * 1850 + circleExcess * circleExcess * 680 + farBoundaryPenalty;
  const bailWeight = gen < 6 ? 220 : gen < 14 ? 460 : 820;
  const bailMult = gen < 8 ? 1 : Math.pow(.55, c.bails);
  const cappedScore = Math.min(ep.score, 7600);
  const raw = (
    cappedScore * .45 +
    rampBonus +
    stepUpBonus +
    hillCarveBonus +
    hillTourBonus +
    parkReturnBonus +
    ledgeBonus +
    gapBonus +
    fullTourBonus +
    speedBonus +
    consistencyBonus +
    wallBounceBonus +
    swerveBonus +
    doubleBonus +
    obstacleBonus +
    varietyBonus +
    dirChangeBonus +
    switchBonus +
    travelBonus
  ) * bailMult;
  return raw - c.bails * bailWeight - biasPenalty - spamPenalty - wallPenalty - lowSpeedPenalty - straightPenalty;
}

if (!isMainThread) {
  const { islandId, runId, physics, pop, outDir, deadlineMs, maxGenCap = Infinity } = workerData;
  const scene = JSON.parse(fs.readFileSync(SCENE_PATH, 'utf8'));
  const map = compileMap(scene);
  const bank = buildStartBank(map);
  const rng = makeRng(918273 + runId * 472882 + islandId * 1337);
  fs.mkdirSync(outDir, { recursive: true });

  const randomCases = Array.from({ length: 96 }, (_, idx) => {
    const pool = idx % 3 === 0 ? bank.approaches : idx % 3 === 1 ? bank.hills : bank.ramps;
    const base = pool.length ? pool[Math.floor(rng() * pool.length)].slice() : PLAZA_START.slice();
    return { start: base, seed: 1000 + Math.floor(rng() * 800000), mirror: idx % 2 === 1 };
  });

  const latestFile = path.join(outDir, 'latest.json');
  const bestCleanFile = path.join(outDir, 'best-clean.json');
  let resumed = null;
  if (fs.existsSync(latestFile)) {
    try { resumed = JSON.parse(fs.readFileSync(latestFile, 'utf8')); } catch {}
  }
  if (resumed && resumed.version !== ACTIVE_VERSION) resumed = null;
  let bestClean = null;
  if (fs.existsSync(bestCleanFile)) {
    try {
      const bc = JSON.parse(fs.readFileSync(bestCleanFile, 'utf8'));
      if (bc?.version === ACTIVE_VERSION) bestClean = bc;
    } catch {}
  }

  const fixedMilestones = new Set([0, 5, 15, 30, 60, 100, 200, 350, 500, 750, 1000, 1500, 2000, 3000, 4000, 5000, 7500, 10000, 15000, 20000]);
  const isMilestoneGen = g => fixedMilestones.has(g) || (g >= 2500 && (g - 2500) % 1500 === 0);
  let startGen = resumed ? resumed.generation + 1 : 0;
  let reigningWeights = resumed ? resumed.weights.slice() : null;
  let prevSavedFitness = resumed ? resumed.fitness : -Infinity;
  const priorSeeds = [];
  if (resumed) {
    const rootDir = path.dirname(outDir);
    for (const sib of fs.readdirSync(rootDir, { withFileTypes: true }).filter(d => d.isDirectory() && d.name.startsWith('run-'))) {
      const sibDir = path.join(rootDir, sib.name);
      for (const f of fs.readdirSync(sibDir).filter(x => x === 'latest.json' || /^gen-\d+\.json$/.test(x))) {
        try {
          const rec = JSON.parse(fs.readFileSync(path.join(sibDir, f), 'utf8'));
          if (rec?.version === ACTIVE_VERSION && Array.isArray(rec.weights) && rec.weights.length === V2_WEIGHTS) {
            priorSeeds.push(rec);
          }
        } catch {}
      }
    }
    priorSeeds.sort((a, b) => ((b.metrics?.highPlatforms || 0) - (a.metrics?.highPlatforms || 0)) || ((a.metrics?.wallBumps ?? 9) - (b.metrics?.wallBumps ?? 9)) || (b.fitness - a.fitness));
  }
  bestClean = null;
  let group = Array.from({ length: pop }, (_, i) => {
    if (!resumed) return freshWeights(rng, i);
    if (i === 0) return resumed.weights.slice();
    if (i <= Math.min(3, priorSeeds.length)) return priorSeeds[i - 1].weights.slice();
    const base = priorSeeds.length && i % 3 === 0 ? priorSeeds[i % priorSeeds.length].weights : resumed.weights;
    return mutateWeights(rng, base, resumed.weights, i % 4 === 0 ? .32 : .14, i % 4 === 0);
  });
  const nicheArchive = new Map();
  for (const ps of priorSeeds.slice(0, 8)) {
    const nk = `seed:${ps.generation}`;
    nicheArchive.set(nk, { weights: ps.weights.slice(), fit: ps.fitness, nicheKey: nk });
  }

  for (let gen = startGen; gen <= maxGenCap && Date.now() < deadlineMs; gen++) {
    const ticks = gen < 8 ? 1650 : 2050;
    const coveSeedA = 97 + ((gen * 7) % 11) * 4;
    const rotA = randomCases[(gen * 3) % randomCases.length];
    const rotB = randomCases[(gen * 3 + 17) % randomCases.length];
    const trainSet = [
      { start: GAME_START, seed: coveSeedA, mirror: false, weight: .38 },
      { start: GAME_START, seed: coveSeedA + 2, mirror: true, weight: .28 },
      { ...rotA, weight: .17 },
      { ...rotB, weight: .17 }
    ];

    const ranked = group.map(weights => {
      let fit = 0, highPlats = 0, carves = 0;
      for (const tc of trainSet) {
        const ep = evaluateRollout(map, weights, tc.start, tc.seed, ticks, physics, tc.mirror, true);
        fit += episodeFitness(ep, gen) * tc.weight;
        highPlats += (ep.counts.highPlatforms || 0) + (ep.counts.stepUps || 0);
        carves += ep.counts.carves;
      }
      const nicheKey = `${Math.min(4, highPlats)}:${Math.min(4, carves)}`;
      const item = { weights, fit, nicheKey };
      if (!nicheArchive.has(nicheKey) || nicheArchive.get(nicheKey).fit < fit) {
        nicheArchive.set(nicheKey, item);
      }
      return item;
    }).sort((a, b) => b.fit - a.fit);

    const finalistPool = ranked.slice(0, Math.min(5, ranked.length));
    if (reigningWeights && !finalistPool.some(c => c.weights === reigningWeights)) {
      finalistPool.push({ weights: reigningWeights, fit: 0 });
    }

    const finalists = finalistPool.map(cand => {
      const home = evaluateRollout(map, cand.weights, GAME_START, 97, 2200, physics, false, true);
      const homeMirror = evaluateRollout(map, cand.weights, GAME_START, 101, 2200, physics, true, true);
      const holdouts = [0, 11, 22, 33].map(k => {
        const hc = randomCases[(k + 5) % randomCases.length];
        return evaluateRollout(map, cand.weights, hc.start, hc.seed, 2200, physics, hc.mirror, true);
      });
      const holdFit = holdouts.reduce((acc, h) => acc + episodeFitness(h, 25), 0) / holdouts.length;
      const showcaseCleanBonus =
        (home.counts.bails === 0 ? 580 : -680 * home.counts.bails) +
        (homeMirror.counts.bails === 0 ? 320 : -360 * homeMirror.counts.bails) +
        ((home.counts.highPlatforms || 0) >= 1 ? 1250 : 0) -
        (home.counts.wallBumps || 0) * 340 -
        (home.counts.overtricks || 0) * 260;
      const selectionFitness = episodeFitness(home, 25) * .54 + episodeFitness(homeMirror, 25) * .20 + holdFit * .26 + showcaseCleanBonus;
      return { ...cand, home, homeMirror, holdFit, selectionFitness };
    }).sort((a, b) => b.selectionFitness - a.selectionFitness);

    const best = finalists[0];
    reigningWeights = best.weights.slice();
    const record = {
      version: ACTIVE_VERSION,
      physics,
      run: runId,
      generation: gen,
      seed: 97,
      name: physics === 'carve' ? 'OG High-Speed Flow' : 'OG High Ledge & Flow',
      score: Math.round(best.home.score),
      fitness: Math.round(best.selectionFitness),
      coveBails: best.home.counts.bails,
      mirrorBails: best.homeMirror.counts.bails,
      metrics: {
        tricks: best.home.counts.tricks,
        ramps: best.home.counts.ramps,
        ledges: best.home.counts.ledges,
        stepUps: best.home.counts.stepUps,
        highPlatforms: best.home.counts.highPlatforms,
        gaps: best.home.counts.gaps,
        carves: best.home.counts.carves,
        uphillCarves: best.home.counts.uphillCarves,
        downhillCarves: best.home.counts.downhillCarves,
        parkReturns: best.home.counts.parkReturns,
        returnedToPark: best.home.returnedToPark,
        hillDistance: Math.round(best.home.hillDistance || 0),
        wallBumps: best.home.counts.wallBumps,
        wallBounces: best.home.counts.wallBounces,
        overtricks: best.home.counts.overtricks,
        meanSpeed: +best.home.meanSpeed.toFixed(1),
        lowSpeedPct: +best.home.lowSpeedPct.toFixed(1),
        gentleWeaves: best.home.gentleWeaves,
        doubles: best.home.counts.doubles,
        switches: best.home.counts.switches,
        bails: best.home.counts.bails,
        obstacles: best.home.obstacles,
        leftPct: +best.home.leftPct.toFixed(1),
        rightPct: +best.home.rightPct.toFixed(1),
        distance: Math.round(best.home.counts.distance)
      },
      weights: reigningWeights
    };

    fs.writeFileSync(latestFile + '.tmp', JSON.stringify(record));
    fs.renameSync(latestFile + '.tmp', latestFile);
    if (record.coveBails === 0 && (!bestClean || record.fitness >= bestClean.fitness)) {
      bestClean = record;
      fs.writeFileSync(bestCleanFile + '.tmp', JSON.stringify(record));
      fs.renameSync(bestCleanFile + '.tmp', bestCleanFile);
    }
    if (isMilestoneGen(gen) || record.fitness > prevSavedFitness) {
      prevSavedFitness = Math.max(prevSavedFitness, record.fitness);
      const genFile = path.join(outDir, `gen-${String(gen).padStart(6, '0')}.json`);
      fs.writeFileSync(genFile + '.tmp', JSON.stringify(record));
      fs.renameSync(genFile + '.tmp', genFile);
    }
    parentPort.postMessage({ type: 'gen', record });

    const topThree = preserveTopElites(ranked, ELITE_COUNT);
    const nextGroup = [reigningWeights.slice(), ...topThree].slice(0, Math.max(ELITE_COUNT, 4));
    const parentPool = [{ weights: reigningWeights }, ...ranked.slice(0, Math.min(10, Math.max(ELITE_COUNT, Math.floor(pop * .22))))];
    const nichePool = [...nicheArchive.values()].sort((a, b) => b.fit - a.fit).slice(0, 12);
    while (nextGroup.length < pop) {
      const idx = nextGroup.length;
      if (idx >= pop - 2) {
        nextGroup.push(freshWeights(rng, idx + gen));
        continue;
      }
      const useNiche = nichePool.length > 0 && idx % 6 === 0;
      const pA = useNiche ? nichePool[Math.floor(rng() * nichePool.length)] : parentPool[Math.floor(rng() * parentPool.length)];
      const pB = parentPool[Math.floor(rng() * parentPool.length)];
      const scale = idx % 6 === 0 ? .52 : idx % 3 === 0 ? .21 : .085;
      nextGroup.push(mutateWeights(rng, pA.weights, pB.weights, scale, idx % 4 === 0));
    }
    group = nextGroup;
  }
  parentPort.postMessage({ type: 'done', runId });
}

export function harvestChampions(checkpointRoot, classicList) {
  if (!fs.existsSync(checkpointRoot)) return classicList;
  const dirs = fs.readdirSync(checkpointRoot, { withFileTypes: true }).filter(d => d.isDirectory() && d.name.startsWith('run-'));
  if (!dirs.length) return classicList;

  const baseMilestones = [0, 5, 15, 30, 60, 100, 165, 200, 350, 500, 750, 1000, 1500, 2000, 3000, 4000, 5000, 7500, 10000, 15000, 20000];
  const readValid = fp => {
    if (!fs.existsSync(fp)) return null;
    try {
      const rec = JSON.parse(fs.readFileSync(fp, 'utf8'));
      return rec?.version === ACTIVE_VERSION && Array.isArray(rec?.weights) && rec.weights.length === V2_WEIGHTS ? rec : null;
    } catch {
      return null;
    }
  };

  const latestRecords = [];
  const cleanLeaders = [];
  let maxGen = -1;

  const dirInfos = [];
  for (const d of dirs) {
    const dirPath = path.join(checkpointRoot, d.name);
    let latest = readValid(path.join(dirPath, 'latest.json'));
    if (!latest) {
      const files = fs.readdirSync(dirPath).filter(f => /^gen-\d+\.json$/.test(f)).sort();
      if (files.length) latest = readValid(path.join(dirPath, files.at(-1)));
    }
    if (latest) {
      latestRecords.push(latest);
      if (latest.generation > maxGen) maxGen = latest.generation;
    }
    const clean = readValid(path.join(dirPath, 'best-clean.json')) || (latest?.coveBails === 0 ? latest : null);
    if (clean) cleanLeaders.push(clean);
    dirInfos.push({ dirPath, latest });
  }
  if (maxGen < 0 || !latestRecords.length) return classicList;

  const milestoneSet = new Set([...baseMilestones, maxGen]);
  for (let g = 2500; g < maxGen; g += 1500) milestoneSet.add(g);
  const sortedMilestones = [...milestoneSet].filter(g => g <= maxGen).sort((a, b) => a - b);

  const milestoneRecords = [];
  for (const { dirPath, latest } of dirInfos) {
    if (latest) milestoneRecords.push(latest);
    for (const g of sortedMilestones) {
      const rec = readValid(path.join(dirPath, `gen-${String(g).padStart(6, '0')}.json`));
      if (rec) milestoneRecords.push(rec);
    }
  }

  const selected = [];
  const seenKeys = new Set(), seenWeightSigs = new Set();
  const weightSig = w => `${w[0]}:${w[17]}:${w[99]}:${w[333]}:${w[777]}:${w[1093]}`;
  const addRec = (r, extra = {}, allowDupWeights = false) => {
    if (!r) return false;
    const key = `${r.run}:${r.generation}`, sig = `${r.physics}:${weightSig(r.weights)}`;
    if (seenKeys.has(key) || (!allowDupWeights && seenWeightSigs.has(sig))) return false;
    seenKeys.add(key);
    seenWeightSigs.add(sig);
    selected.push({
      version: ACTIVE_VERSION,
      physics: r.physics,
      generation: r.generation,
      run: r.run,
      seed: r.seed ?? 97,
      name: extra.name ?? r.name,
      fitness: r.fitness,
      score: r.score,
      ...(extra.latestWinner ? { latestWinner: true } : {}),
      weights: r.weights
    });
    return true;
  };

  const sortedLatest = [...latestRecords].sort((a, b) =>
    (b.generation - a.generation) ||
    ((a.coveBails === 0 ? 1 : 0) !== (b.coveBails === 0 ? 1 : 0) ? (a.coveBails - b.coveBails) : (b.fitness - a.fitness)) ||
    (a.run - b.run)
  );
  const topMaxGen = sortedLatest[0].generation;
  const atTopGen = sortedLatest.filter(r => r.generation === topMaxGen);
  addRec(atTopGen[0], { latestWinner: true }, true);

  for (const track of ['footbrake', 'carve']) {
    const cleanTrack = [...cleanLeaders, ...milestoneRecords]
      .filter(r => r.physics === track && r.coveBails === 0)
      .sort((a, b) => b.fitness - a.fitness)[0];
    if (cleanTrack) {
      addRec(cleanTrack, { name: track === 'carve' ? 'Best Carve Track' : 'Best Foot-Brake Track' });
    }
  }

  for (const g of sortedMilestones) {
    for (const track of ['footbrake', 'carve']) {
      const candsAtG = milestoneRecords
        .filter(r => r.generation === g && r.physics === track)
        .sort((a, b) => b.fitness - a.fitness);
      for (const cand of candsAtG) {
        if (addRec(cand)) break;
      }
    }
  }

  return orderChampions([...selected, ...classicList]);
}

if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const [mode = 'train', outRootArg = './overnight-v5-runs', durationMinutesArg = '3', popArg = '56', islandsPerTrackArg = '3', maxGenArg = ''] = process.argv.slice(2);
  const maxGenCap = maxGenArg ? Number(maxGenArg) : Infinity;
  const checkpointRoot = path.resolve(process.cwd(), outRootArg);
  const existing = JSON.parse(fs.readFileSync(CHAMPIONS_PATH, 'utf8'));
  // Preserve Classic Archive + all prior v2, v3, and v4 milestones
  const preservedPrior = existing.filter(c => isClassicChampion(c) || (c.version && c.version < ACTIVE_VERSION)).map(c => ({ ...c, latestWinner: false }));
  const classicBackup = path.join(checkpointRoot, 'prior-archive-backup.json');
  fs.mkdirSync(checkpointRoot, { recursive: true });
  if (!fs.existsSync(classicBackup)) {
    fs.writeFileSync(classicBackup, JSON.stringify(preservedPrior));
  }
  const baseClassic = JSON.parse(fs.readFileSync(classicBackup, 'utf8'));

  if (mode === 'harvest') {
    const merged = harvestChampions(checkpointRoot, baseClassic);
    fs.writeFileSync(CHAMPIONS_PATH + '.tmp', JSON.stringify(merged) + '\n');
    fs.renameSync(CHAMPIONS_PATH + '.tmp', CHAMPIONS_PATH);
    console.log(JSON.stringify({ harvested: merged.length, modern: merged.length - baseClassic.length, top: { gen: merged[0].generation, run: merged[0].run, physics: merged[0].physics, fitness: merged[0].fitness, score: merged[0].score } }));
    process.exit(0);
  }

  const durationMs = Math.max(0.15, Number(durationMinutesArg)) * 60 * 1000;
  const deadlineMs = Date.now() + durationMs;
  const pop = Math.max(8, Number(popArg));
  const islandsPerTrack = Math.max(1, Number(islandsPerTrackArg));
  const statusPath = path.join(checkpointRoot, 'status.json');
  const latestByRun = new Map();
  let lastHarvestTime = 0;

  const specs = [];
  for (let i = 0; i < islandsPerTrack; i++) {
    specs.push({ islandId: i, runId: 701 + i, physics: 'footbrake' });
    specs.push({ islandId: islandsPerTrack + i, runId: 801 + i, physics: 'carve' });
  }

  console.log(JSON.stringify({
    started: new Date().toISOString(),
    deadline: new Date(deadlineMs).toISOString(),
    version: ACTIVE_VERSION,
    pop,
    elitesPreserved: ELITE_COUNT,
    islands: specs.map(s => ({ run: s.runId, physics: s.physics }))
  }));

  let activeWorkers = specs.length;
  const doHarvest = (force = false) => {
    const now = Date.now();
    if (!force && now - lastHarvestTime < 15000) return;
    lastHarvestTime = now;
    const merged = harvestChampions(checkpointRoot, baseClassic);
    fs.writeFileSync(CHAMPIONS_PATH + '.tmp', JSON.stringify(merged) + '\n');
    fs.renameSync(CHAMPIONS_PATH + '.tmp', CHAMPIONS_PATH);
    const summary = {
      updatedAt: new Date().toISOString(),
      remainingMinutes: +Math.max(0, (deadlineMs - now) / 60000).toFixed(1),
      totalChampions: merged.length,
      topOption: merged[0] ? { gen: merged[0].generation, run: merged[0].run, physics: merged[0].physics, score: merged[0].score, fitness: merged[0].fitness } : null,
      islands: Object.fromEntries([...latestByRun.entries()].sort((a, b) => a[0] - b[0]))
    };
    fs.writeFileSync(statusPath + '.tmp', JSON.stringify(summary, null, 2));
    fs.renameSync(statusPath + '.tmp', statusPath);
  };

  for (const spec of specs) {
    const outDir = path.join(checkpointRoot, `run-${spec.runId}`);
    const worker = new Worker(__filename, {
      workerData: { ...spec, pop, outDir, deadlineMs, maxGenCap }
    });
    worker.on('message', msg => {
      if (msg.type === 'gen') {
        const r = msg.record;
        latestByRun.set(r.run, {
          gen: r.generation, physics: r.physics, score: r.score, fitness: r.fitness, bails: r.coveBails,
          tricks: r.metrics.tricks, ramps: r.metrics.ramps, stepUps: r.metrics.stepUps, highPlats: r.metrics.highPlatforms,
          carves: r.metrics.carves, returns: r.metrics.parkReturns, wallBumps: r.metrics.wallBumps,
          meanSpeed: r.metrics.meanSpeed, lowSpeedPct: r.metrics.lowSpeedPct, weaves: r.metrics.gentleWeaves
        });
        console.log(JSON.stringify({
          run: r.run, physics: r.physics, gen: r.generation, score: r.score, fit: r.fitness, bails: r.coveBails,
          ramps: r.metrics.ramps, up: r.metrics.stepUps, hi: r.metrics.highPlatforms, carves: r.metrics.carves,
          ret: r.metrics.parkReturns, wBump: r.metrics.wallBumps, spd: r.metrics.meanSpeed, weaves: r.metrics.gentleWeaves
        }));
        doHarvest(r.generation === 0);
      }
    });
    worker.on('exit', () => {
      if (--activeWorkers === 0) {
        doHarvest(true);
        console.log(JSON.stringify({ finished: new Date().toISOString() }));
      }
    });
  }
}
