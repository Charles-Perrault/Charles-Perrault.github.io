import * as THREE from '../games/tony-eagle/style/vendor/three.module.js';

// 100 SRB2 map units = 1.0 Three.js world unit
// Right-handed mapping: SRB2 (x East, y North, z Up) -> Three (x*S, z*S, -y*S)
const S = 0.01;

function srbTo3(x, y, z, out = new THREE.Vector3()) {
  return out.set(x * S, z * S, -y * S);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngleRad(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

// ================= 100% ORIGINAL PROCEDURAL TEXTURES (ZERO PROPRIETARY ASSETS) =================
function makeMeadowTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#249c46';
  g.fillRect(0, 0, 512, 512);

  // Subtle stylized Greenflower-inspired emerald meadow checker & blades
  const cell = 64;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      g.fillStyle = (x + y) % 2 === 0 ? 'rgba(134, 239, 172, 0.13)' : 'rgba(15, 82, 40, 0.13)';
      g.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  for (let i = 0; i < 2800; i++) {
    const px = (i * 173) % 512;
    const py = (i * 311) % 512;
    g.fillStyle = (i % 5 === 0) ? 'rgba(250, 204, 21, 0.22)' : ((i & 1) ? 'rgba(187, 247, 208, 0.18)' : 'rgba(6, 78, 59, 0.18)');
    g.fillRect(px, py, 2, (i % 3) + 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 26);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeCliffStoneTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#8c4416';
  g.fillRect(0, 0, 256, 256);
  const sz = 32;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const even = (x + y) % 2 === 0;
      g.fillStyle = even ? '#a8551e' : '#733510';
      g.fillRect(x * sz + 1, y * sz + 1, sz - 2, sz - 2);
      g.fillStyle = even ? 'rgba(253, 186, 116, 0.22)' : 'rgba(251, 146, 60, 0.12)';
      g.fillRect(x * sz + 2, y * sz + 2, sz - 4, 4);
      g.fillStyle = 'rgba(30, 12, 4, 0.32)';
      g.fillRect(x * sz + 2, y * sz + sz - 5, sz - 4, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWaterTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0ea5e9';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(224, 242, 254, 0.36)';
  g.lineWidth = 2.4;
  for (let row = 0; row < 8; row++) {
    const by = row * 32 + 16;
    g.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const wy = by + Math.sin((x / 256) * Math.PI * 4 + row * 1.1) * 6;
      x === 0 ? g.moveTo(x, wy) : g.lineTo(x, wy);
    }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGoalSignTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 192;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 192);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1e3a8a');
  grad.addColorStop(1, '#064e3b');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 192);
  g.strokeStyle = '#facc15';
  g.lineWidth = 8;
  g.strokeRect(8, 8, 240, 176);
  // Stylized geometric star emblem + GOAL text
  g.fillStyle = '#4ade80';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 42 : 18;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const px = 128 + Math.cos(a) * r, py = 78 + Math.sin(a) * r;
    i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
  }
  g.closePath(); g.fill();
  g.fillStyle = '#fef08a';
  g.font = '900 32px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('GOAL 355', 128, 158);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ================= ELEVATION FIELD FROM AUTHENTIC C-ENGINE TELEMETRY =================
function createElevationField(terrainSamples, waypoints) {
  const BUCKET = 256;
  const buckets = new Map();
  const groundedCells = new Map();

  function keyOf(bx, by) {
    return `${bx},${by}`;
  }

  for (let i = 0; i < terrainSamples.length; i++) {
    const s = terrainSamples[i];
    const x = s[0], y = s[1], flz = s[2], water = s[3] | 0, gr = s[4] | 0;
    const bx = Math.floor(x / BUCKET), by = Math.floor(y / BUCKET);
    const k = keyOf(bx, by);
    let arr = buckets.get(k);
    if (!arr) { arr = []; buckets.set(k, arr); }
    arr.push(s);

    if (gr || water) {
      const gx = Math.floor(x / 160), gy = Math.floor(y / 160);
      const gk = `${gx},${gy}`;
      const prev = groundedCells.get(gk);
      if (!prev || (gr && !prev.gr) || flz > prev.z) {
        groundedCells.set(gk, { x: (gx + 0.5) * 160, y: (gy + 0.5) * 160, z: flz, water, gr });
      }
    }
  }

  // Dense corridor spine interpolation for smooth background valley framing
  const spine = [];
  const wps = waypoints && waypoints.length > 1 ? waypoints : [
    [-48, -272, 0], [800, 720, 32], [2150, 1080, 32], [2750, 2250, 128],
    [1020, 2780, 288], [-192, 3440, 320], [220, 5120, 384], [1580, 6850, 512],
    [3840, 8096, 672], [5920, 6650, 640], [8250, 6240, 672], [10240, 6016, 736],
    [10200, 3680, 960], [10048, 1248, 1376],
  ];
  for (let i = 0; i < wps.length - 1; i++) {
    const a = wps[i], b = wps[i + 1];
    const steps = Math.max(4, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 220));
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      spine.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]);
    }
  }
  spine.push(wps[wps.length - 1]);

  function corridorInfo(x, y) {
    let bestD2 = Infinity, bestZ = 0;
    for (let i = 0; i < spine.length; i++) {
      const sp = spine[i];
      const dx = x - sp[0], dy = y - sp[1];
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; bestZ = sp[2]; }
    }
    return { dist: Math.sqrt(bestD2), z: bestZ };
  }

  function sample(x, y) {
    const bx = Math.floor(x / BUCKET), by = Math.floor(y / BUCKET);
    let wSum = 0, zSum = 0, waterSum = 0, minD2 = Infinity, nearestZ = 0;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const arr = buckets.get(keyOf(bx + dx, by + dy));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const s = arr[i];
          const qx = x - s[0], qy = y - s[1];
          const d2 = qx * qx + qy * qy;
          if (d2 > 540 * 540) continue;
          if (d2 < minD2) { minD2 = d2; nearestZ = s[2]; }
          const boost = s[4] ? 3.2 : 1.0;
          const w = boost / (180 + d2 * 0.035);
          wSum += w;
          zSum += s[2] * w;
          waterSum += (s[3] ? 1 : 0) * w;
        }
      }
    }

    const ci = corridorInfo(x, y);
    // Scenic rolling hills & valley rim outside active play corridor
    const rimFactor = Math.max(0, Math.min(1, (ci.dist - 620) / 1450));
    const hillWave =
      Math.sin(x * 0.0011) * Math.cos(y * 0.00095) * 210 +
      Math.sin((x + y) * 0.0021) * 85;
    let scenicZ = ci.z + rimFactor * (340 + Math.max(0, hillWave));

    // Opening lower pond basin depression around (1100..2850, 450..2050)
    const pondDx = (x - 1980) / 960, pondDy = (y - 1260) / 820;
    const pondR2 = pondDx * pondDx + pondDy * pondDy;
    let inPond = false;
    if (pondR2 < 1.0 && ci.z < 180) {
      scenicZ = lerp(-64, scenicZ, Math.pow(pondR2, 1.4));
      inPond = pondR2 < 0.82;
    }

    if (wSum > 0.0001) {
      const dataZ = minD2 < 52 * 52 ? lerp(nearestZ, zSum / wSum, 0.25) : (zSum / wSum);
      const blend = Math.max(0, Math.min(1, (Math.sqrt(minD2) - 240) / 300));
      const finalZ = lerp(dataZ, scenicZ, blend);
      return {
        z: finalZ,
        isWater: (waterSum / wSum > 0.45) || (inPond && finalZ < -8),
        corridorDist: ci.dist,
        sampled: minD2 < 320 * 320,
      };
    }
    return { z: scenicZ, isWater: inPond && scenicZ < -8, corridorDist: ci.dist, sampled: false };
  }

  return { sample, groundedCells, spine, wps };
}

// ================= RECOGNIZABLE ANIMATED ORIGINAL HEDGEHOG RUNNER =================
function createHedgehogRunner() {
  const root = new THREE.Group();
  const HERO = 1.32; // Hero readability scale in 3D chase/broadcast views

  const cobaltMat = new THREE.MeshStandardMaterial({ color: 0x1d63ed, roughness: 0.36, metalness: 0.12 });
  const quillDarkMat = new THREE.MeshStandardMaterial({ color: 0x1546b8, roughness: 0.4, metalness: 0.15 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf6cfa6, roughness: 0.55, metalness: 0.04 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.05 });
  const shoeRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.28, metalness: 0.18 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xb45309, emissiveIntensity: 0.35, roughness: 0.22, metalness: 0.72 });
  const eyeGreenMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.35, roughness: 0.18 });
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25 });
  const spinCoreMat = new THREE.MeshStandardMaterial({
    color: 0x2563eb, emissive: 0x38bdf8, emissiveIntensity: 0.55, roughness: 0.22, metalness: 0.25,
  });
  const spinBladeMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc, transparent: true, opacity: 0.72, side: THREE.DoubleSide,
  });

  // Local character space: +Y Up, +Z Forward, +X Left/Right
  const runGroup = new THREE.Group();
  runGroup.scale.setScalar(HERO);
  root.add(runGroup);

  // Torso & tan belly
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 14), cobaltMat);
  torso.scale.set(0.92, 1.15, 0.88);
  torso.position.set(0, 0.23, 0);
  torso.castShadow = true;
  runGroup.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), creamMat);
  belly.scale.set(0.85, 1.02, 0.55);
  belly.position.set(0, 0.225, 0.068);
  runGroup.add(belly);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.11, 8), cobaltMat);
  tail.rotation.x = -Math.PI * 0.62;
  tail.position.set(0, 0.17, -0.11);
  runGroup.add(tail);

  // Head group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.415, 0.02);
  runGroup.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.158, 20, 16), cobaltMat);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Cream muzzle & nose
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), creamMat);
  muzzle.scale.set(1.06, 0.68, 0.88);
  muzzle.position.set(0, -0.052, 0.092);
  headGroup.add(muzzle);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.065, 8), blackMat);
  nose.rotation.x = Math.PI * 0.52;
  nose.position.set(0, -0.028, 0.195);
  headGroup.add(nose);

  // Expressive eyes
  [-0.046, 0.046].forEach((ex) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), gloveMat);
    sclera.scale.set(0.76, 1.18, 0.55);
    sclera.position.set(ex, 0.022, 0.132);
    headGroup.add(sclera);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), eyeGreenMat);
    iris.scale.set(0.75, 1.15, 0.55);
    iris.position.set(ex * 0.92, 0.02, 0.156);
    headGroup.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), blackMat);
    pupil.position.set(ex * 0.9, 0.022, 0.168);
    headGroup.add(pupil);
  });

  // Pointed ears
  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.115, 6), cobaltMat);
    ear.position.set(s * 0.095, 0.155, 0.02);
    ear.rotation.z = -s * 0.32;
    ear.rotation.x = 0.15;
    headGroup.add(ear);
    const innerEar = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.075, 5), creamMat);
    innerEar.position.set(s * 0.093, 0.148, 0.042);
    innerEar.rotation.z = -s * 0.32;
    innerEar.rotation.x = 0.18;
    headGroup.add(innerEar);
  });

  // Swept-back aerodynamic dorsal quills (6 layered spines)
  const quills = [];
  const quillSpecs = [
    [0, 0.065, -0.14, 0.068, 0.29, -1.32, 0],
    [-0.085, 0.035, -0.12, 0.058, 0.26, -1.38, -0.32],
    [0.085, 0.035, -0.12, 0.058, 0.26, -1.38, 0.32],
    [0, -0.025, -0.145, 0.062, 0.27, -1.52, 0],
    [-0.07, -0.045, -0.125, 0.05, 0.22, -1.56, -0.25],
    [0.07, -0.045, -0.125, 0.05, 0.22, -1.56, 0.25],
  ];
  quillSpecs.forEach(([qx, qy, qz, qr, ql, rx, ry], idx) => {
    const qMesh = new THREE.Mesh(new THREE.ConeGeometry(qr, ql, 9), idx % 2 === 0 ? cobaltMat : quillDarkMat);
    qMesh.position.set(qx, qy, qz);
    qMesh.rotation.set(rx, ry, 0);
    qMesh.castShadow = true;
    headGroup.add(qMesh);
    quills.push({ mesh: qMesh, baseRx: rx });
  });

  // Back spines
  for (let i = 0; i < 2; i++) {
    const bs = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.14, 7), quillDarkMat);
    bs.position.set(0, 0.27 - i * 0.055, -0.105);
    bs.rotation.x = -1.48;
    runGroup.add(bs);
  }

  // Articulated arms + white cuffed gloves
  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.115, 0.285, 0.01);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.135, 8), creamMat);
    upper.position.set(side * 0.02, -0.06, 0);
    upper.rotation.z = side * 0.22;
    pivot.add(upper);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.034, 10), gloveMat);
    cuff.position.set(side * 0.034, -0.12, 0);
    pivot.add(cuff);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), gloveMat);
    hand.position.set(side * 0.038, -0.158, 0.012);
    hand.castShadow = true;
    pivot.add(hand);
    runGroup.add(pivot);
    return pivot;
  }
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Articulated legs + red/white strapped speed sneakers with gold buckles
  function makeLeg(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.058, 0.145, 0);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.023, 0.105, 8), cobaltMat);
    shin.position.set(0, -0.052, 0);
    pivot.add(shin);
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.04, 0.032, 10), gloveMat);
    sock.position.set(0, -0.098, 0);
    pivot.add(sock);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.056, 0.165), shoeRedMat);
    shoe.position.set(0, -0.125, 0.034);
    shoe.castShadow = true;
    pivot.add(shoe);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), shoeRedMat);
    toe.scale.set(0.96, 0.66, 1.15);
    toe.position.set(0, -0.128, 0.105);
    pivot.add(toe);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.022, 0.038), gloveMat);
    strap.position.set(0, -0.114, 0.042);
    pivot.add(strap);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.024, 0.026), goldMat);
    buckle.position.set(side * 0.046, -0.114, 0.042);
    pivot.add(buckle);
    runGroup.add(pivot);
    return pivot;
  }
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // High-speed crimson foot-blur streak wheel
  const speedBlur = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.028, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.52 })
  );
  speedBlur.rotation.y = Math.PI / 2;
  speedBlur.position.set(0, 0.11, 0.01);
  speedBlur.visible = false;
  runGroup.add(speedBlur);

  // Curled Spinball / Jump / Thok Form
  const spinGroup = new THREE.Group();
  spinGroup.scale.setScalar(HERO);
  spinGroup.position.set(0, 0.26 * HERO, 0);
  spinGroup.visible = false;
  const spinCore = new THREE.Mesh(new THREE.SphereGeometry(0.205, 18, 14), spinCoreMat);
  spinCore.castShadow = true;
  spinGroup.add(spinCore);
  [-0.06, 0, 0.06].forEach((ox, idx) => {
    const ringBlade = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.285 - Math.abs(ox) * 0.4, 14), spinBladeMat);
    ringBlade.rotation.y = Math.PI / 2;
    ringBlade.position.x = ox;
    ringBlade.rotation.z = idx * 0.7;
    spinGroup.add(ringBlade);
  });
  root.add(spinGroup);

  // Ground contact shadow + airborne ground ring
  const groundShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 20),
    new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.44, depthWrite: false })
  );
  groundShadow.rotation.x = -Math.PI / 2;

  const airRing = new THREE.Mesh(
    new THREE.RingGeometry(0.34, 0.44, 24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
  );
  airRing.rotation.x = -Math.PI / 2;

  const waterRipple = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.52, 24),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })
  );
  waterRipple.rotation.x = -Math.PI / 2;
  waterRipple.visible = false;

  let stridePhase = 0;
  let spinAngle = 0;

  function update(pose, dt) {
    const { pos3, floorY, yawRad, speedMapPerTic, vz, flags, animClock = 0 } = pose;
    const grounded = Boolean(flags & 1);
    const jumping = Boolean(flags & 2);
    const spinning = Boolean(flags & 4);
    const underwater = Boolean(flags & 8);
    const flashing = Boolean(flags & 16);

    root.position.copy(pos3);
    // Local +Z forward -> SRB2 yaw: theta = PI/2 + yawRad
    root.rotation.y = Math.PI * 0.5 + yawRad;
    root.visible = !flashing || (Math.floor(animClock * 22) % 2 === 0);

    const inBall = spinning || (jumping && !grounded);
    runGroup.visible = !inBall;
    spinGroup.visible = inBall;

    if (inBall) {
      spinAngle += dt * (22 + speedMapPerTic * 0.45);
      spinGroup.rotation.x = spinAngle;
    } else {
      const normSpd = Math.min(1.5, speedMapPerTic / 32);
      stridePhase += dt * (4.5 + speedMapPerTic * 0.58);
      const swing = normSpd > 0.04 ? Math.sin(stridePhase) * Math.min(1.15, 0.25 + normSpd * 0.85) : 0;
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.85 - normSpd * 0.35;
      rightArm.rotation.x = swing * 0.85 - normSpd * 0.35;
      // Forward sprint lean & subtle stride bob
      runGroup.rotation.x = grounded ? normSpd * 0.28 : Math.max(-0.35, Math.min(0.35, -vz * 0.012));
      runGroup.position.y = grounded && normSpd > 0.08 ? Math.abs(Math.cos(stridePhase)) * 0.045 : 0;
      speedBlur.visible = grounded && speedMapPerTic >= 25;
      if (speedBlur.visible) speedBlur.rotation.z += dt * 28;
      quills.forEach((q, idx) => {
        q.mesh.rotation.x = q.baseRx - normSpd * 0.14 + Math.sin(stridePhase * 1.5 + idx) * 0.04;
      });
    }

    const clearance = Math.max(0, pos3.y - floorY);
    groundShadow.position.set(pos3.x, floorY + 0.025, pos3.z);
    const shScale = Math.max(0.38, 1.0 - clearance * 0.12);
    groundShadow.scale.setScalar(shScale);
    groundShadow.material.opacity = Math.max(0.14, 0.46 - clearance * 0.06);

    airRing.visible = clearance > 0.22;
    airRing.position.set(pos3.x, floorY + 0.035, pos3.z);
    airRing.scale.setScalar(1.0 + Math.min(1.6, clearance * 0.14));

    waterRipple.visible = underwater;
    if (underwater) {
      waterRipple.position.set(pos3.x, Math.max(floorY + 0.05, -0.02), pos3.z);
      const wp = 0.85 + 0.35 * Math.sin(animClock * 8.0);
      waterRipple.scale.setScalar(wp);
    }
  }

  return { root, groundShadow, airRing, waterRipple, update };
}

// ================= 3D GREENFLOWER WORLD & REPLAY STAGE =================
export function createSRB2Stage3D(canvas, manifest) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x3b95dc);
  scene.fog = new THREE.FogExp2(0x7ac5f0, 0.0046);

  const camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.25, 360);
  camera.position.set(-6, 3.5, 8);

  // Sunlit sky dome
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 32; skyCanvas.height = 256;
  const sg = skyCanvas.getContext('2d');
  const skyGrad = sg.createLinearGradient(0, 0, 0, 256);
  skyGrad.addColorStop(0.0, '#0f3d7a');
  skyGrad.addColorStop(0.38, '#2579c9');
  skyGrad.addColorStop(0.70, '#7dd3fc');
  skyGrad.addColorStop(0.86, '#e0f2fe');
  skyGrad.addColorStop(1.0, '#14532d');
  sg.fillStyle = skyGrad;
  sg.fillRect(0, 0, 32, 256);
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(260, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  scene.add(skyDome);

  // Lighting + player-tracking shadow frustum
  const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x166534, 1.08);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfffbeb, 2.05);
  sun.position.set(-22, 42, 26);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 4;
  sun.shadow.camera.far = 110;
  sun.shadow.camera.left = -28;
  sun.shadow.camera.right = 28;
  sun.shadow.camera.top = 28;
  sun.shadow.camera.bottom = -28;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  scene.add(sun.target);

  const elevField = createElevationField(
    (manifest && manifest.terrain_samples) || [],
    (manifest && manifest.corridor_waypoints) || []
  );

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  // 1. Continuous sculpted heightfield terrain (x in [-1800, 12400], y in [-1600, 11400])
  const X_MIN = -1800, X_MAX = 12400;
  const Y_MIN = -1600, Y_MAX = 11400;
  const W_3 = (X_MAX - X_MIN) * S;
  const D_3 = (Y_MAX - Y_MIN) * S;
  const SEG_X = 142, SEG_Z = 130;

  const terrainGeo = new THREE.PlaneGeometry(W_3, D_3, SEG_X, SEG_Z);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(((X_MIN + X_MAX) * 0.5) * S, 0, -((Y_MIN + Y_MAX) * 0.5) * S);

  const posAttr = terrainGeo.attributes.position;
  const vertFlags = new Uint8Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    const tx = posAttr.getX(i);
    const tz = posAttr.getZ(i);
    const mx = tx / S, my = -tz / S;
    const s = elevField.sample(mx, my);
    posAttr.setY(i, s.z * S);
    vertFlags[i] = (s.isWater ? 1 : 0) | (s.corridorDist < 220 ? 2 : 0);
  }
  terrainGeo.computeVertexNormals();

  const normAttr = terrainGeo.attributes.normal;
  const colors = new Float32Array(posAttr.count * 3);
  const colTmp = new THREE.Color();
  for (let i = 0; i < posAttr.count; i++) {
    const ny = normAttr.getY(i);
    const vy = posAttr.getY(i) / S;
    const vf = vertFlags[i];
    if ((vf & 1) || vy < -18) {
      colTmp.setHex(0x0f766e);
    } else if (ny < 0.74) {
      const band = Math.floor((vy + 256) / 64) % 2 === 0;
      colTmp.setHex(band ? 0xb45309 : 0x7c2d12);
    } else if ((vf & 2) && ny > 0.86) {
      colTmp.setHex(0x4ade80);
    } else {
      colTmp.setHex(vy > 520 ? 0x22c55e : 0x16a34a);
    }
    colors[i * 3] = colTmp.r;
    colors[i * 3 + 1] = colTmp.g;
    colors[i * 3 + 2] = colTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const meadowTex = makeMeadowTexture();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: meadowTex,
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.04,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  worldGroup.add(terrainMesh);

  // 2. Stepped 3D Cliff & Platform Terrace Blocks from authentic grounded C-engine cells
  const cliffTex = makeCliffStoneTexture();
  const cliffMat = new THREE.MeshStandardMaterial({ map: cliffTex, roughness: 0.78, metalness: 0.06 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.72, metalness: 0.04 });

  const terraceCells = [];
  elevField.groundedCells.forEach((cell) => {
    if (cell.gr && cell.z >= 32) terraceCells.push(cell);
  });
  if (terraceCells.length > 0) {
    const pillarGeo = new THREE.BoxGeometry(1.62, 1.0, 1.62);
    const capGeo = new THREE.BoxGeometry(1.70, 0.12, 1.70);
    const pillars = new THREE.InstancedMesh(pillarGeo, cliffMat, terraceCells.length);
    const caps = new THREE.InstancedMesh(capGeo, capMat, terraceCells.length);
    pillars.castShadow = true; pillars.receiveShadow = true;
    caps.castShadow = true; caps.receiveShadow = true;
    const dummy = new THREE.Object3D();
    terraceCells.forEach((c, idx) => {
      const topY = c.z * S - 0.015;
      const h = Math.max(0.5, topY + 0.75);
      dummy.position.set(c.x * S, topY - h * 0.5 - 0.06, -c.y * S);
      dummy.scale.set(1, h, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      pillars.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(c.x * S, topY - 0.06, -c.y * S);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      caps.setMatrixAt(idx, dummy.matrix);
    });
    pillars.instanceMatrix.needsUpdate = true;
    caps.instanceMatrix.needsUpdate = true;
    worldGroup.add(pillars, caps);
  }

  // 3. Opening Wooden/Stone Ring Bridge over Lower Pond Bend
  const bridgePts = [[-48, -272, 0], [800, 720, 32], [2150, 1080, 32]];
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.76 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 });
  for (let s = 0; s < bridgePts.length - 1; s++) {
    const a = bridgePts[s], b = bridgePts[s + 1];
    const planks = 14;
    const ang = Math.atan2((b[0] - a[0]) * S, -(b[1] - a[1]) * S);
    for (let p = 1; p < planks; p++) {
      const t = p / planks;
      const px = lerp(a[0], b[0], t) * S;
      const py = lerp(a[2], b[2], t) * S - 0.03;
      const pz = -lerp(a[1], b[1], t) * S;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 0.62), woodMat);
      plank.position.set(px, py, pz);
      plank.rotation.y = ang;
      plank.receiveShadow = true;
      worldGroup.add(plank);
      if (p % 3 === 0) {
        [-0.74, 0.74].forEach((side) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.52, 8), railMat);
          post.position.set(px + Math.cos(ang) * side, py + 0.24, pz - Math.sin(ang) * side);
          post.castShadow = true;
          worldGroup.add(post);
        });
      }
    }
  }

  // 4. Shimmering Animated Lower Pond Water Surface
  const waterTex = makeWaterTexture();
  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.74,
    roughness: 0.16,
    metalness: 0.25,
  });
  const waterMesh = new THREE.Mesh(new THREE.CircleGeometry(10.5, 32), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.scale.set(1.05, 0.86, 1);
  waterMesh.position.set(19.8, -0.04, -12.6);
  worldGroup.add(waterMesh);

  // 5. Stylized Greenflower Trees, Sunflowers & Drifting Clouds (strictly outside play corridor)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.62 });
  const flowerStemMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7 });
  const flowerPetalMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.2, roughness: 0.45 });

  const treeSpots = [];
  const flowerSpots = [];
  for (let i = 0; i < 260; i++) {
    const h1 = ((i * 7919 + 104729) % 10000) / 10000;
    const h2 = ((i * 6271 + 54323) % 10000) / 10000;
    const mx = -1200 + h1 * 12800;
    const my = -1000 + h2 * 11600;
    const s = elevField.sample(mx, my);
    if (s.isWater || s.z < -4) continue;
    if (s.corridorDist > 560 && s.corridorDist < 2200 && treeSpots.length < 68) {
      treeSpots.push([mx, my, s.z, 0.85 + (i % 5) * 0.14]);
    } else if (s.corridorDist > 340 && s.corridorDist < 1200 && flowerSpots.length < 84) {
      flowerSpots.push([mx, my, s.z]);
    }
  }

  treeSpots.forEach(([mx, my, mz, sc]) => {
    const tg = new THREE.Group();
    tg.position.set(mx * S, mz * S, -my * S);
    tg.scale.setScalar(sc);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.20, 2.2, 7), trunkMat);
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    tg.add(trunk);
    [0, 1, 2].forEach((tier) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.05 - tier * 0.24, 1.25, 7), frondMat);
      cone.position.y = 2.0 + tier * 0.72;
      cone.castShadow = true;
      tg.add(cone);
    });
    worldGroup.add(tg);
  });

  flowerSpots.forEach(([mx, my, mz]) => {
    const fg = new THREE.Group();
    fg.position.set(mx * S, mz * S, -my * S);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.55, 6), flowerStemMat);
    stem.position.y = 0.27;
    fg.add(stem);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 8), flowerPetalMat);
    head.rotation.x = 0.45;
    head.position.y = 0.56;
    fg.add(head);
    worldGroup.add(fg);
  });

  // Drifting stylized clouds
  const clouds = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.78, fog: false });
  for (let i = 0; i < 14; i++) {
    const cg = new THREE.Group();
    const cx = -30 + (i * 19) % 170;
    const cz = 15 - ((i * 29) % 140);
    cg.position.set(cx, 32 + (i % 4) * 5, cz);
    [[-1.6, 0, 1.8], [0, 0.5, 2.4], [1.7, 0.1, 1.7]].forEach(([ox, oy, r]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), cloudMat);
      puff.scale.set(1.5, 0.62, 1.0);
      puff.position.set(ox, oy, 0);
      cg.add(puff);
    });
    scene.add(cg);
    clouds.push(cg);
  }

  // 6. Authentic Starpost Checkpoints (SP1, SP2, SP3) & Sector 355 Exit Goal Signpost
  const anchors = (manifest && manifest.starpost_anchors) || {
    spawn: [-48, -272, 0],
    starpost_1: [-192, 3440, 320],
    starpost_2: [3840, 8096, 672],
    starpost_3: [10240, 6016, 736],
    exit_sign: [10048, 1248, 1376],
  };

  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.82, roughness: 0.2 });
  const spBaseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.4 });
  const starpoints = [];
  [
    [1, anchors.starpost_1],
    [2, anchors.starpost_2],
    [3, anchors.starpost_3],
  ].forEach(([spNum, coords]) => {
    if (!coords) return;
    const g = new THREE.Group();
    srbTo3(coords[0], coords[1], coords[2], g.position);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.16, 14), spBaseMat);
    base.position.y = 0.08;
    g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.45, 10), chromeMat);
    pole.position.y = 0.80;
    pole.castShadow = true;
    g.add(pole);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.65, roughness: 0.22, metalness: 0.3,
    });
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 1), headMat);
    head.position.y = 1.62;
    g.add(head);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80, transparent: true, opacity: 0.65, side: THREE.DoubleSide,
    });
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 24), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.05;
    halo.visible = false;
    g.add(halo);
    worldGroup.add(g);
    starpoints.push({ spNum, head, headMat, halo });
  });

  // Spawn pad marker
  if (anchors.spawn) {
    const spawnRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.76, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    spawnRing.rotation.x = -Math.PI / 2;
    srbTo3(anchors.spawn[0], anchors.spawn[1], anchors.spawn[2] + 3, spawnRing.position);
    worldGroup.add(spawnRing);
  }

  // Exit Goal Signpost at Sector 355
  const goalGroup = new THREE.Group();
  if (anchors.exit_sign) srbTo3(anchors.exit_sign[0], anchors.exit_sign[1], anchors.exit_sign[2], goalGroup.position);
  const goalBase = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.62, 0.2, 16), spBaseMat);
  goalBase.position.y = 0.1;
  goalGroup.add(goalBase);
  const goalPole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.95, 12), chromeMat);
  goalPole.position.y = 1.05;
  goalPole.castShadow = true;
  goalGroup.add(goalPole);
  const signTex = makeGoalSignTexture();
  const goalBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.35, 0.95, 0.10),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.3, metalness: 0.25 })
  );
  goalBoard.position.y = 2.15;
  goalBoard.castShadow = true;
  goalGroup.add(goalBoard);
  const goalFinishRing = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.45, 32),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  goalFinishRing.rotation.x = -Math.PI / 2;
  goalFinishRing.position.y = 0.06;
  goalGroup.add(goalFinishRing);
  worldGroup.add(goalGroup);

  // 7. Runner Character & Dynamic Per-Replay Entities
  const runner = createHedgehogRunner();
  scene.add(runner.root, runner.groundShadow, runner.airRing, runner.waterRipple);

  const dynamicGroup = new THREE.Group();
  scene.add(dynamicGroup);

  let activeRings = [];
  let activeSprings = [];
  let activeRouteLine = null;
  let ghostRouteLine = null;
  let currentReplayId = '';

  const ringTorusGeo = new THREE.TorusGeometry(0.19, 0.052, 10, 20);
  const ringGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.55, metalness: 0.78, roughness: 0.18,
  });
  const burstGeo = new THREE.RingGeometry(0.20, 0.32, 18);
  const springBaseGeo = new THREE.CylinderGeometry(0.28, 0.32, 0.12, 14);
  const springTopGeo = new THREE.CylinderGeometry(0.32, 0.26, 0.10, 14);
  const springRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.35, roughness: 0.3 });
  const hazardDroneGeo = new THREE.SphereGeometry(0.26, 14, 12);
  const hazardDroneMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.65, roughness: 0.28 });
  const spikeGeo = new THREE.ConeGeometry(0.12, 0.52, 8);

  function setReplayEntities(replay) {
    if (!replay || replay.id === currentReplayId) return;
    currentReplayId = replay.id || '';
    while (dynamicGroup.children.length > 0) {
      dynamicGroup.remove(dynamicGroup.children[0]);
    }
    activeRings = [];
    activeSprings = [];
    activeRouteLine = null;
    ghostRouteLine = null;

    // Trajectory ribbons (ghost full path + glowing active progress trail)
    const frames = replay.frames || [];
    if (frames.length > 1) {
      const pts = new Float32Array(frames.length * 3);
      for (let i = 0; i < frames.length; i++) {
        const f = frames[i];
        pts[i * 3] = f[1] * S;
        pts[i * 3 + 1] = (f[3] + 10) * S;
        pts[i * 3 + 2] = -f[2] * S;
      }
      const gGeo = new THREE.BufferGeometry();
      gGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      ghostRouteLine = new THREE.Line(
        gGeo,
        new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.24 })
      );
      dynamicGroup.add(ghostRouteLine);

      const aGeo = new THREE.BufferGeometry();
      aGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      aGeo.setDrawRange(0, 2);
      activeRouteLine = new THREE.Line(
        aGeo,
        new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92 })
      );
      dynamicGroup.add(activeRouteLine);
    }

    // Rings from authentic C-engine pickups & ego sensors
    (replay.observed_rings || []).forEach(([rx, ry, rz, collectedTic]) => {
      const rg = new THREE.Group();
      srbTo3(rx, ry, rz, rg.position);
      const torus = new THREE.Mesh(ringTorusGeo, ringGoldMat);
      rg.add(torus);
      const burstMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
      });
      const burst = new THREE.Mesh(burstGeo, burstMat);
      burst.visible = false;
      rg.add(burst);
      dynamicGroup.add(rg);
      activeRings.push({ group: rg, torus, burst, burstMat, baseY: rg.position.y, collectedTic });
    });

    // Springs from authentic C-engine spring launches & ego sensors
    (replay.observed_springs || []).forEach(([sx, sy, sz, trigTic]) => {
      const sg2 = new THREE.Group();
      srbTo3(sx, sy, sz, sg2.position);
      const base = new THREE.Mesh(springBaseGeo, spBaseMat);
      base.position.y = 0.06;
      sg2.add(base);
      const pad = new THREE.Mesh(springTopGeo, springRedMat);
      pad.position.y = 0.18;
      sg2.add(pad);
      dynamicGroup.add(sg2);
      activeSprings.push({ pad, trigTic });
    });

    // Observed hazards/badniks
    (replay.observed_hazards || []).forEach(([hx, hy, hz, kind]) => {
      const hg = new THREE.Group();
      srbTo3(hx, hy, hz, hg.position);
      if (kind === 1) {
        const body = new THREE.Mesh(hazardDroneGeo, hazardDroneMat);
        body.position.y = 0.28;
        hg.add(body);
        const eyeBand = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.07, 14), spBaseMat);
        eyeBand.position.y = 0.30;
        hg.add(eyeBand);
      } else {
        [[-0.12, -0.12], [0.12, -0.12], [0, 0.12]].forEach(([ox, oz]) => {
          const spk = new THREE.Mesh(spikeGeo, chromeMat);
          spk.position.set(ox, 0.26, oz);
          hg.add(spk);
        });
      }
      dynamicGroup.add(hg);
    });
  }

  // Smooth camera + interactive Free Orbit state
  const smoothCamPos = new THREE.Vector3(-8, 4, 8);
  const smoothCamTgt = new THREE.Vector3(0, 1, 0);
  let smoothHeadingRad = Math.PI * 0.25;
  let camInitialized = false;
  let lastCamMode = '';
  let orbitYaw = -0.65, orbitPitch = 0.42, orbitDist = 7.4;
  let dragging = false, lastPtrX = 0, lastPtrY = 0;
  let orbitDirty = false;
  let animClock = 0;
  let renderCount = 0;

  canvas.addEventListener('pointerdown', (e) => {
    if (!canvas.classList.contains('orbit-active')) return;
    dragging = true; lastPtrX = e.clientX; lastPtrY = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastPtrX, dy = e.clientY - lastPtrY;
    lastPtrX = e.clientX; lastPtrY = e.clientY;
    orbitYaw -= dx * 0.0075;
    orbitPitch = Math.max(0.08, Math.min(1.28, orbitPitch + dy * 0.0065));
    orbitDirty = true;
  });
  const stopDrag = () => { dragging = false; };
  canvas.addEventListener('pointerup', stopDrag);
  canvas.addEventListener('pointercancel', stopDrag);
  canvas.addEventListener('wheel', (e) => {
    if (!canvas.classList.contains('orbit-active')) return;
    e.preventDefault();
    orbitDist = Math.max(2.6, Math.min(28, orbitDist + e.deltaY * 0.008));
    orbitDirty = true;
  }, { passive: false });

  function resizeIfNeeded() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return false;
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(w * pr), ph = Math.round(h * pr);
    if (canvas.width !== pw || canvas.height !== ph) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    return true;
  }

  const p3 = new THREE.Vector3();
  const desiredPos = new THREE.Vector3();
  const desiredTgt = new THREE.Vector3();

  function renderFrame(replay, frameIdx, subAlpha, camMode, dt = 1 / 60) {
    if (!replay || !replay.frames || !replay.frames.length) return;
    if (!resizeIfNeeded()) return;
    setReplayEntities(replay);

    animClock += dt;
    waterTex.offset.x = (animClock * 0.06) % 1;
    waterTex.offset.y = (animClock * 0.035) % 1;
    clouds.forEach((c, idx) => {
      c.position.x += dt * (0.22 + (idx % 3) * 0.08);
      if (c.position.x > 155) c.position.x = -35;
    });

    const frames = replay.frames;
    const i0 = Math.max(0, Math.min(frames.length - 1, frameIdx));
    const i1 = Math.min(frames.length - 1, i0 + 1);
    const f0 = frames[i0], f1 = frames[i1];

    // [tic, x, y, z, vx, vy, vz, yaw_deg, floorz, flags, rings, starpost, progress_pct]
    const jumpTeleport = Math.hypot(f1[1] - f0[1], f1[2] - f0[2], f1[3] - f0[3]) > 420;
    const a = jumpTeleport ? 0 : Math.max(0, Math.min(1, subAlpha || 0));

    const curTic = lerp(f0[0], f1[0], a);
    const mx = lerp(f0[1], f1[1], a);
    const my = lerp(f0[2], f1[2], a);
    const mz = lerp(f0[3], f1[3], a);
    const vx = lerp(f0[4], f1[4], a);
    const vy = lerp(f0[5], f1[5], a);
    const vz = lerp(f0[6], f1[6], a);
    const yawRad = lerpAngleRad((f0[7] * Math.PI) / 180, (f1[7] * Math.PI) / 180, a);
    const flz = lerp(f0[8], f1[8], a);
    const flags = f0[9] | 0;
    const starpost = f0[11] | 0;
    const completed = Boolean(flags & 32);

    srbTo3(mx, my, mz, p3);
    const floorY = flz * S;
    const speedMapPerTic = Math.hypot(vx, vy);

    runner.update({ pos3: p3, floorY, yawRad, speedMapPerTic, vz, flags, animClock }, dt);

    // Keep directional shadow camera centered on Sonic
    sun.target.position.set(p3.x, p3.y, p3.z);
    sun.position.set(p3.x - 18, p3.y + 34, p3.z + 22);

    if (activeRouteLine) {
      activeRouteLine.geometry.setDrawRange(0, Math.max(2, i0 + 1));
    }

    // Animate rings + pickup bursts
    for (let i = 0; i < activeRings.length; i++) {
      const r = activeRings[i];
      if (r.collectedTic >= 0 && curTic >= r.collectedTic) {
        const age = curTic - r.collectedTic;
        if (age <= 18) {
          r.group.visible = true;
          r.torus.visible = false;
          r.burst.visible = true;
          const k = age / 18;
          r.burst.scale.setScalar(1 + k * 2.4);
          r.burst.lookAt(camera.position);
          r.burstMat.opacity = Math.max(0, 1 - k);
        } else {
          r.group.visible = false;
        }
      } else {
        r.group.visible = true;
        r.torus.visible = true;
        r.burst.visible = false;
        r.torus.rotation.y = animClock * 3.4 + i * 0.5;
        r.group.position.y = r.baseY + Math.sin(animClock * 3.0 + i) * 0.05;
      }
    }

    // Animate springs
    for (let i = 0; i < activeSprings.length; i++) {
      const sp = activeSprings[i];
      const dtic = sp.trigTic >= 0 ? (curTic - sp.trigTic) : -1;
      if (dtic >= 0 && dtic <= 16) {
        sp.pad.position.y = 0.18 + Math.sin((dtic / 16) * Math.PI) * 0.34;
      } else {
        sp.pad.position.y = 0.18;
      }
    }

    // Starpost activation states
    starpoints.forEach((sp) => {
      const active = starpost >= sp.spNum;
      sp.headMat.color.setHex(active ? 0x4ade80 : 0xef4444);
      sp.headMat.emissive.setHex(active ? 0x16a34a : 0x991b1b);
      sp.head.rotation.y = animClock * (active ? 5.5 : 1.2);
      sp.halo.visible = active;
      if (active) sp.halo.scale.setScalar(0.92 + 0.14 * Math.sin(animClock * 5));
    });

    // Goal signpost spin on exit completion
    goalBoard.rotation.y = completed ? animClock * 11.0 : Math.sin(animClock * 0.8) * 0.25;
    goalFinishRing.rotation.z = animClock * 1.4;

    // Smoothed game-like camera modes with terrain anti-clipping
    const targetMotionYaw = speedMapPerTic > 2.2 ? Math.atan2(vy, vx) : yawRad;
    const snap = !camInitialized || lastCamMode !== camMode || jumpTeleport || dt === 0;
    if (snap) {
      smoothHeadingRad = targetMotionYaw;
    } else {
      smoothHeadingRad = lerpAngleRad(smoothHeadingRad, targetMotionYaw, 1 - Math.exp(-3.8 * Math.max(0.008, dt)));
    }

    // Forward unit vector in Three.js from SRB2 angle: (cos(ang), 0, -sin(ang))
    const fwdX = Math.cos(smoothHeadingRad);
    const fwdZ = -Math.sin(smoothHeadingRad);

    if (camMode === 'orbit') {
      desiredPos.set(
        p3.x + Math.cos(orbitPitch) * Math.sin(orbitYaw) * orbitDist,
        p3.y + 0.65 + Math.sin(orbitPitch) * orbitDist,
        p3.z + Math.cos(orbitPitch) * Math.cos(orbitYaw) * orbitDist
      );
      desiredTgt.set(p3.x, p3.y + 0.62, p3.z);
    } else if (camMode === 'broadcast') {
      desiredPos.set(p3.x - fwdX * 12.5 + fwdZ * 7.5, p3.y + 7.8, p3.z - fwdZ * 12.5 - fwdX * 7.5);
      desiredTgt.set(p3.x + fwdX * 2.2, p3.y + 0.75, p3.z + fwdZ * 2.2);
    } else {
      // Default: Game-like 3D Chase Camera
      const chaseDist = 5.4 + Math.min(1.4, speedMapPerTic * 0.025);
      desiredPos.set(p3.x - fwdX * chaseDist, p3.y + 2.25, p3.z - fwdZ * chaseDist);
      desiredTgt.set(p3.x + fwdX * 1.85, p3.y + 0.78, p3.z + fwdZ * 1.85);
    }

    // Terrain anti-clipping guard under camera
    const camGround = elevField.sample(desiredPos.x / S, -desiredPos.z / S).z * S;
    if (desiredPos.y < camGround + 1.05) desiredPos.y = camGround + 1.05;

    if (snap || camMode === 'orbit') {
      smoothCamPos.copy(desiredPos);
      smoothCamTgt.copy(desiredTgt);
      camInitialized = true;
      lastCamMode = camMode;
    } else {
      const kPos = 1 - Math.exp(-7.2 * Math.max(0.008, dt));
      const kTgt = 1 - Math.exp(-10.5 * Math.max(0.008, dt));
      smoothCamPos.lerp(desiredPos, kPos);
      smoothCamTgt.lerp(desiredTgt, kTgt);
    }

    camera.position.copy(smoothCamPos);
    camera.lookAt(smoothCamTgt);
    renderer.render(scene, camera);
    renderCount++;
  }

  return {
    renderFrame,
    resize: resizeIfNeeded,
    snapCamera() { camInitialized = false; },
    consumeOrbitDirty() { const d = orbitDirty; orbitDirty = false; return d; },
    getRenderCount: () => renderCount,
    renderer,
  };
}

// ================= 2D MAP FALLBACK & ELEVATION MINI-CHART =================
function drawElevationChart(canvas, frames, curIdx) {
  if (!canvas || !frames || !frames.length) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);

  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < frames.length; i++) {
    const z = frames[i][3], flz = frames[i][8];
    if (flz < minZ) minZ = flz;
    if (z > maxZ) maxZ = z;
  }
  const spanZ = Math.max(64, maxZ - minZ);
  const xOf = (i) => 16 + (i / Math.max(1, frames.length - 1)) * (w - 32);
  const yOfZ = (z) => 12 + (1 - (z - minZ) / spanZ) * (h - 24);
  const yOfProg = (p) => 12 + (1 - Math.max(0, Math.min(100, p)) / 100) * (h - 24);

  // Floorz fill silhouette
  g.fillStyle = 'rgba(34, 197, 94, 0.14)';
  g.beginPath();
  g.moveTo(xOf(0), h - 10);
  for (let i = 0; i < frames.length; i++) g.lineTo(xOf(i), yOfZ(frames[i][8]));
  g.lineTo(xOf(frames.length - 1), h - 10);
  g.closePath();
  g.fill();

  // Progress % curve (sky blue)
  g.strokeStyle = 'rgba(56, 189, 248, 0.72)';
  g.lineWidth = 1.3;
  g.beginPath();
  for (let i = 0; i < frames.length; i++) {
    const x = xOf(i), y = yOfProg(frames[i][12]);
    i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.stroke();

  // Player Z altitude curve (emerald)
  g.strokeStyle = '#22c55e';
  g.lineWidth = 1.8;
  g.beginPath();
  for (let i = 0; i < frames.length; i++) {
    const x = xOf(i), y = yOfZ(frames[i][3]);
    i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.stroke();

  // Scrubber playhead
  const cx = xOf(Math.max(0, Math.min(frames.length - 1, curIdx)));
  g.strokeStyle = '#facc15';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(cx, 6);
  g.lineTo(cx, h - 6);
  g.stroke();
}

function draw2DOverview(canvas, replay, curIdx) {
  if (!canvas || !replay || !replay.frames || !replay.frames.length) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#09223f');
  sky.addColorStop(1, '#091f16');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  const frames = replay.frames;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < frames.length; i++) {
    const x = frames[i][1], y = frames[i][2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const sc = Math.min((w - 90) / Math.max(400, maxX - minX), (h - 110) / Math.max(400, maxY - minY));
  const ox = (w - (maxX - minX) * sc) * 0.5;
  const oy = 48 + (h - 110 - (maxY - minY) * sc) * 0.5;
  const mx = (x) => ox + (x - minX) * sc;
  const my = (y) => h - (oy + (y - minY) * sc);

  g.strokeStyle = 'rgba(34, 197, 94, 0.20)';
  g.lineWidth = 12;
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < frames.length; i++) {
    const px = mx(frames[i][1]), py = my(frames[i][2]);
    i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
  }
  g.stroke();

  const idx = Math.max(0, Math.min(frames.length - 1, curIdx));
  for (let i = 1; i < frames.length; i++) {
    g.strokeStyle = i <= idx ? '#38bdf8' : 'rgba(148, 163, 184, 0.28)';
    g.lineWidth = i <= idx ? 3 : 1.4;
    g.beginPath();
    g.moveTo(mx(frames[i - 1][1]), my(frames[i - 1][2]));
    g.lineTo(mx(frames[i][1]), my(frames[i][2]));
    g.stroke();
  }
  const cur = frames[idx];
  g.fillStyle = '#2563eb';
  g.strokeStyle = '#fef08a';
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(mx(cur[1]), my(cur[2]), 7.5, 0, Math.PI * 2);
  g.fill();
  g.stroke();
}

function drawHist403(canvas, hist, selectedGen) {
  if (!canvas || !hist || !hist.length) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);

  const pad = { l: 42, r: 14, t: 20, b: 24 };
  const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
  const maxG = hist[hist.length - 1].g || 1;
  let maxY = 10;
  hist.forEach((r) => {
    ['mf', 'hf', 'bef'].forEach((k) => {
      if (typeof r[k] === 'number' && r[k] > maxY) maxY = r[k];
    });
  });
  maxY *= 1.08;
  const xOf = (gv) => pad.l + (gv / maxG) * pw;
  const yOf = (v) => pad.t + (1 - Math.max(0, v) / maxY) * ph;

  g.strokeStyle = '#1b2942';
  g.fillStyle = '#94a3b8';
  g.font = '10px system-ui';
  const stepY = maxY > 460 ? 150 : 100;
  for (let v = 0; v <= maxY * 0.96; v += stepY) {
    const y = yOf(v);
    g.beginPath(); g.moveTo(pad.l, y); g.lineTo(w - pad.r, y); g.stroke();
    g.fillText(String(Math.round(v)), 6, y + 3);
  }

  if (maxG >= 385) {
    const px = xOf(385);
    g.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    g.lineWidth = 1.1;
    g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(px, pad.t); g.lineTo(px, h - pad.b); g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#fcd34d';
    g.font = '9px system-ui';
    g.textAlign = 'right';
    g.fillText('Gen 385+ Cliff Pool (mf)', px - 4, pad.t - 5);
    g.textAlign = 'left';
  }

  [['mf', '#64748b', 1.15], ['hf', '#f59e0b', 1.55], ['bef', '#22c55e', 1.9]].forEach(([k, col, lw]) => {
    g.strokeStyle = col; g.lineWidth = lw;
    g.beginPath();
    hist.forEach((r, i) => {
      const x = xOf(r.g), y = yOf(r[k] || 0);
      i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    });
    g.stroke();
  });

  const cx = xOf(selectedGen);
  g.strokeStyle = 'rgba(248, 250, 252, 0.8)';
  g.setLineDash([4, 3]);
  g.beginPath(); g.moveTo(cx, pad.t); g.lineTo(cx, h - pad.b); g.stroke();
  g.setLineDash([]);
}

// ================= SELF-CONTAINED #paneSRB2 3D CONTROLLER =================
async function initSonic3DModule() {
  const pane = document.getElementById('paneSRB2');
  const viewport = pane && pane.querySelector('.viewport');
  const legacyCanvas = document.getElementById('srb2MapCanvas');
  if (!pane || !viewport || !legacyCanvas) return;

  // Wait briefly until app.js finishes its initial boot populate so our handlers cleanly take over #paneSRB2
  const traceSel = document.getElementById('srb2TraceSelect');
  for (let tries = 0; tries < 50; tries++) {
    if (traceSel && traceSel.options && traceSel.options.length > 0) break;
    await new Promise((r) => setTimeout(r, 30));
  }

  const manRes = await fetch('data/srb2_replays/manifest.json');
  if (!manRes.ok) return;
  const manifest = await manRes.json();
  const replayEntries = manifest.replays || [];
  if (!replayEntries.length) return;

  // Detach legacy 2D canvas ID so origin/main's app.js cleanly skips its 2D telemetry redraws
  legacyCanvas.id = 'srb2Legacy2DCanvas';
  legacyCanvas.classList.add('hidden');

  // Create dedicated WebGL 3D canvas + game HUD inside #paneSRB2 .viewport
  const stageCanvas = document.createElement('canvas');
  stageCanvas.id = 'srb2Stage3D';
  stageCanvas.setAttribute('aria-label', 'SRB2 Greenflower 3D Web Visualization');
  viewport.insertBefore(stageCanvas, viewport.firstChild);

  // Update tab pill from WIP -> 3D ARCHIVE / WIP honestly
  const tabPill = document.querySelector('#tabSRB2 .tab-pill');
  if (tabPill) {
    tabPill.textContent = '3D REPLAY';
    tabPill.className = 'tab-pill pill-ok';
  }

  // Upgrade panel header with camera buttons + replay selector
  const panelHead = pane.querySelector('.hero-stage .panel-head');
  const panelTitleSpan = panelHead && panelHead.querySelector('.panel-title span:first-child');
  if (panelTitleSpan) {
    panelTitleSpan.textContent = 'Sonic Robo Blast 2 (MAP01 Greenflower Act 1 — 3D Replay Visualization)';
  }
  const statusBadge = document.getElementById('srb2StatusBadge');
  if (statusBadge) {
    statusBadge.textContent = 'ORD:59 ARCHIVED C-ENGINE TELEMETRY';
    statusBadge.className = 'badge b-ckpt';
  }

  const headControls = document.createElement('div');
  headControls.className = 'srb2-head-controls';
  if (traceSel && traceSel.parentNode) {
    traceSel.parentNode.replaceChild(headControls, traceSel);
    headControls.appendChild(traceSel);
  }
  const camButtons = [
    ['srb2CamChase', 'chase', '3D Chase'],
    ['srb2CamBroadcast', 'broadcast', '3D Valley'],
    ['srb2CamOrbit', 'orbit', 'Free Orbit'],
    ['srb2Cam2D', '2d', '2D Map'],
  ];
  camButtons.forEach(([id, mode, lbl], idx) => {
    const b = document.createElement('button');
    b.id = id;
    b.type = 'button';
    b.textContent = lbl;
    if (idx === 0) b.className = 'active';
    b.dataset.cam = mode;
    headControls.appendChild(b);
  });

  // Insert prominent Honesty & License Disclosure Banner right below panel-head
  const honestyBanner = document.createElement('div');
  honestyBanner.id = 'srb2HonestyBanner';
  honestyBanner.className = 'srb2-honesty-banner';
  const stageGrid = pane.querySelector('.hero-stage .stage-grid');
  if (stageGrid && stageGrid.parentNode) {
    stageGrid.parentNode.insertBefore(honestyBanner, stageGrid);
  }

  // Insert in-viewport arcade HUD + explicit 3D visualization vs native replay badge
  const hudTop = document.createElement('div');
  hudTop.className = 'srb2-hud-top';
  hudTop.innerHTML = `
    <div class="srb2-arcade-hud">
      <div class="srb2-hud-stat"><span class="srb2-hud-k gold">RINGS</span><span class="srb2-hud-v gold" id="srb2HudRings">0</span></div>
      <div class="srb2-hud-stat"><span class="srb2-hud-k">TIME (35 HZ)</span><span class="srb2-hud-v" id="srb2HudTime">0:00.00</span></div>
      <div class="srb2-hud-stat"><span class="srb2-hud-k">FRONTIER</span><span class="srb2-hud-v emerald" id="srb2HudProg">0.0%</span></div>
      <div class="srb2-hud-stat"><span class="srb2-hud-k">CHECKPOINT</span><span class="srb2-hud-v" id="srb2HudSp">SP 0</span></div>
    </div>
    <div class="srb2-viz-disclosure">
      <span class="srb2-viz-pill" id="srb2VizModePill">3D Web Visualization &bull; Authentic C-Engine Telemetry (Not Native Video)</span>
      <span class="srb2-viz-pill ok" id="srb2LineagePill">Pure Random-Init NEAT &bull; 0 Full-Start Clears</span>
    </div>
  `;
  viewport.appendChild(hudTop);

  const eventBanner = document.createElement('div');
  eventBanner.id = 'srb2EventBanner';
  eventBanner.className = 'srb2-event-banner';
  viewport.appendChild(eventBanner);

  const hudBottom = document.createElement('div');
  hudBottom.className = 'srb2-hud-bottom';
  hudBottom.innerHTML = `
    <div class="srb2-state-chips">
      <span class="srb2-chip" id="srb2ChipGround">GROUNDED</span>
      <span class="srb2-chip" id="srb2ChipAct">RUN</span>
      <span class="srb2-chip" id="srb2ChipSpd">0.0 u/tic</span>
      <span class="srb2-chip" id="srb2ChipAlt">Z 0 / FLZ 0</span>
    </div>
  `;
  viewport.appendChild(hudBottom);

  // Add Quick-Select Verified Replays card to right telemetry sidebar
  const telemetryAside = pane.querySelector('aside.telemetry');
  const quickCard = document.createElement('div');
  quickCard.className = 't-card';
  quickCard.innerHTML = `<h4>Verified C-Engine Replays</h4><div id="srb2QuickList" class="srb2-quick-list"></div>`;
  if (telemetryAside) telemetryAside.insertBefore(quickCard, telemetryAside.firstChild);

  // Add timeline events strip + ensure playback speed selector exists
  const footer = pane.querySelector('.replay-footer');
  const timelineRow = footer && footer.querySelector('.timeline-row');
  const eventsStrip = document.createElement('div');
  eventsStrip.id = 'srb2EventsStrip';
  eventsStrip.className = 'events-strip';
  if (footer && timelineRow) footer.insertBefore(eventsStrip, timelineRow);

  let speedSel = document.getElementById('srb2SpeedSelect');
  if (!speedSel && timelineRow) {
    speedSel = document.createElement('select');
    speedSel.id = 'srb2SpeedSelect';
    speedSel.setAttribute('aria-label', 'SRB2 playback speed');
    speedSel.innerHTML = `
      <option value="0.25">0.25x</option>
      <option value="0.5">0.5x</option>
      <option value="1" selected>1.0x</option>
      <option value="2">2.0x</option>
    `;
    timelineRow.appendChild(speedSel);
  }

  // Update summary strip & info-note with accurate ord:59 + A56 calibration honesty
  const ps = manifest.project_status || {};
  const summaryCards = pane.querySelectorAll('.summary-strip .stat-card');
  if (summaryCards[0]) {
    summaryCards[0].innerHTML = `
      <div class="stat-label">Deployed Champion (ord:${ps.latest_ord || 59})</div>
      <div class="stat-val" id="srb2ChampStat">Gen ${ps.max_generation_index || 403} &bull; id=${ps.deployed_champion_id || 19066}</div>
      <div class="stat-sub" id="srb2ChampSub">30H / 106C Pure Random-Init NEAT &bull; 372.44 train (52.61%, SP1, 15 rings) &bull; 0/2 train &amp; 0/8 blind_fs8 full-start clears</div>
    `;
  }
  if (summaryCards[1]) {
    summaryCards[1].innerHTML = `
      <div class="stat-label">Holdout &amp; C-Engine Parity</div>
      <div class="stat-val">292.11 Holdout &bull; 0-Err Parity</div>
      <div class="stat-sub">1/3 mid-map SP3&rarr;Exit clear (strictly separated from 0 full-start clears) &bull; STJr/SRB2 v2.2.15 GPL-2.0 code, 0 PK3 assets</div>
    `;
  }
  if (summaryCards[2]) {
    summaryCards[2].innerHTML = `
      <div class="stat-label">Full-Start Honesty &amp; A56 Calibration</div>
      <div class="stat-val" id="srb2ScopeGens">${ps.cumulative_generations || 406} Gens &bull; 0 Organic FS Clears</div>
      <div class="stat-sub">${((ps.cumulative_tics_simulated || 117301145) / 1e6).toFixed(2)}M tics &bull; Tuned calibration A56 (2/16 poses) labeled strictly pending independent ord:60 verification</div>
    `;
  }

  const infoNote = pane.querySelector('.info-note');
  if (infoNote) {
    infoNote.innerHTML = `<b>License &amp; Visualization Disclosure:</b> SRB2 engine source is <code>GPL-2.0</code> (<code>STJr/SRB2 v2.2.15</code>, commit <code>8701ef41</code>), which does <b>not</b> grant redistribution rights to proprietary SRB2/SEGA sprites, <code>zones.pk3</code> levels, textures, or music. This 3D web viewer uses 100% original procedural Three.js geometry, shaders, and an original stylized hedgehog-inspired character driven by bit-exact (<code>0 fixed_t error</code>) silent C-engine trajectory telemetry.`;
  }

  // Populate replay dropdown & quick buttons
  if (traceSel) {
    traceSel.innerHTML = replayEntries.map((r) => `<option value="${r.id}">${r.label}</option>`).join('');
  }
  const quickList = document.getElementById('srb2QuickList');
  if (quickList) {
    quickList.innerHTML = replayEntries.map((r) => {
      const cls = r.honesty && r.honesty.is_tuned_calibration ? 'calib-btn' : '';
      return `<button type="button" data-rep="${r.id}" class="${cls}">${r.short_label || r.label}</button>`;
    }).join('');
  }

  // Instantiate WebGL 3D Stage
  let stage3D = null;
  let webglOk = false;
  try {
    stage3D = createSRB2Stage3D(stageCanvas, manifest);
    webglOk = true;
  } catch (err) {
    console.warn('WebGL 3D stage fallback to 2D canvas:', err);
    stageCanvas.classList.add('hidden');
    legacyCanvas.classList.remove('hidden');
  }

  const replayCache = new Map();
  const ctrl = {
    manifest,
    activeId: replayEntries[0].id,
    replay: null,
    frameIdx: 0,
    subAccum: 0,
    playing: true,
    speed: 1.0,
    camMode: webglOk ? 'chase' : '2d',
    selectedGen: ps.max_generation_index || 403,
    reqToken: 0,
    lastTs: performance.now(),
    bannerRemainSec: 0,
  };

  function formatTime(tics) {
    const sec = Math.max(0, tics / 35);
    const m = Math.floor(sec / 60);
    const s = (sec % 60).toFixed(2).padStart(5, '0');
    return `${m}:${s}`;
  }

  function setCamMode(mode) {
    ctrl.camMode = (!webglOk && mode !== '2d') ? '2d' : mode;
    const is2D = ctrl.camMode === '2d';
    stageCanvas.classList.toggle('hidden', is2D);
    legacyCanvas.classList.toggle('hidden', !is2D);
    stageCanvas.classList.toggle('orbit-active', ctrl.camMode === 'orbit');
    camButtons.forEach(([id, m]) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('active', m === ctrl.camMode);
    });
    const vizPill = document.getElementById('srb2VizModePill');
    if (vizPill) {
      vizPill.textContent = is2D
        ? '2D Telemetry Map • Authentic C-Engine Trajectory (Zero Proprietary Assets)'
        : '3D Web Visualization • Authentic C-Engine Trajectory (Not Native Video)';
    }
    if (stage3D) stage3D.snapCamera();
    renderCurrent(0);
  }

  camButtons.forEach(([id, mode]) => {
    const el = document.getElementById(id);
    if (el) el.onclick = () => setCamMode(mode);
  });

  async function loadReplay(id) {
    const entry = replayEntries.find((r) => r.id === id) || replayEntries[0];
    if (!entry) return;
    const tok = ++ctrl.reqToken;
    let data = replayCache.get(entry.id);
    if (!data) {
      const res = await fetch('data/srb2_replays/' + encodeURIComponent(entry.file));
      if (!res.ok || tok !== ctrl.reqToken) return;
      data = await res.json();
      replayCache.set(entry.id, data);
    }
    if (tok !== ctrl.reqToken) return;
    ctrl.activeId = entry.id;
    ctrl.replay = data;
    ctrl.frameIdx = 0;
    ctrl.subAccum = 0;

    if (traceSel && traceSel.value !== entry.id) traceSel.value = entry.id;
    if (quickList) {
      quickList.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.rep === entry.id));
    }
    const unavail = document.getElementById('srb2UnavailOverlay');
    if (unavail) unavail.classList.add('hidden');

    const h = data.honesty || entry.honesty || {};
    if (statusBadge) {
      statusBadge.textContent = h.is_tuned_calibration ? 'TUNED CALIBRATION ONLY (PENDING ORD:60)' : 'AUTHENTIC C-ENGINE REPLAY';
      statusBadge.className = h.is_tuned_calibration ? 'badge b-val' : 'badge b-ckpt';
    }
    const linPill = document.getElementById('srb2LineagePill');
    if (linPill) {
      linPill.textContent = h.badge_text || 'Authentic C-Engine Trajectory';
      linPill.className = 'srb2-viz-pill ' + (h.is_tuned_calibration ? 'warn' : 'ok');
    }
    honestyBanner.className = 'srb2-honesty-banner' + (h.is_tuned_calibration ? ' calibration-warn' : '');
    honestyBanner.innerHTML = `
      <div><b>${h.is_tuned_calibration ? 'TUNED CALIBRATION NOTICE:' : 'Replay Provenance:'}</b> ${h.note || ''}</div>
      <span class="badge ${h.is_tuned_calibration ? 'b-val' : 'b-metrics'}">Seed 0x${(data.start_spec.seed >>> 0).toString(16)} &bull; 0 fixed_t Err</span>
    `;

    const maxF = Math.max(0, (data.frames ? data.frames.length : 1) - 1);
    const scrub = document.getElementById('srb2Scrubber');
    if (scrub) { scrub.max = maxF; scrub.value = 0; }

    // Populate clickable timeline event markers
    eventsStrip.innerHTML = '';
    (data.events || []).forEach((ev) => {
      const dot = document.createElement('div');
      dot.className = 'ev-dot';
      dot.style.left = `${(ev.frame / Math.max(1, maxF)) * 100}%`;
      dot.style.background =
        ev.type === 'level_exit' ? '#ec4899' :
        ev.type === 'starpost' ? '#4ade80' :
        ev.type === 'spring_launch' ? '#38bdf8' : '#facc15';
      dot.title = `${ev.type}${ev.starpost ? ' #' + ev.starpost : ''} @ ${ev.t_s}s (tic ${ev.tic})`;
      dot.onclick = () => {
        ctrl.frameIdx = ev.frame;
        ctrl.subAccum = 0;
        showBanner(ev);
        renderCurrent(0);
      };
      eventsStrip.appendChild(dot);
    });

    if (stage3D) stage3D.snapCamera();
    renderCurrent(0);
  }

  function showBanner(ev) {
    if (!ev) return;
    const h = (ctrl.replay && ctrl.replay.honesty) || {};
    if (ev.type === 'starpost') eventBanner.textContent = `STARPOST #${ev.starpost} ACTIVATED!`;
    else if (ev.type === 'level_exit') {
      eventBanner.textContent = h.is_tuned_calibration
        ? 'SECTOR 355 EXIT (TUNED CALIBRATION 2/16)'
        : (!h.is_full_start ? 'MID-MAP SP3→EXIT HOLD-OUT CLEAR (NOT FULL-START)' : 'SECTOR 355 EXIT CLEAR!');
    } else if (ev.type === 'spring_launch') eventBanner.textContent = 'SPRING LAUNCH!';
    else return;
    eventBanner.classList.add('show');
    ctrl.bannerRemainSec = 1.8;
  }

  function updateTelemetryUI(f, subAlpha) {
    const tic = Math.round(f[0]);
    const x = f[1], y = f[2], z = f[3], vx = f[4], vy = f[5], flz = f[8];
    const flags = f[9] | 0, rings = f[10] | 0, sp = f[11] | 0, prog = f[12];
    const spd = Math.hypot(vx, vy);
    const maxF = Math.max(0, ctrl.replay.frames.length - 1);

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    const scrub = document.getElementById('srb2Scrubber');
    if (scrub) { scrub.max = maxF; scrub.value = ctrl.frameIdx; }
    setTxt('srb2FrameLabel', `${ctrl.frameIdx} / ${maxF}`);
    setTxt('srb2TelKey', ctrl.replay.short_label || ctrl.activeId);
    setTxt('srb2TelTic', `${tic} (${(tic / 35).toFixed(2)}s)`);
    setTxt('srb2TelPos', `${x.toFixed(0)}, ${y.toFixed(0)}, ${z.toFixed(0)} (flz ${flz.toFixed(0)})`);
    setTxt('srb2TelProg', `${prog.toFixed(2)}%`);
    setTxt('srb2TelSp', `SP ${sp} • ${rings} rings${(flags & 32) ? ' • EXIT' : ''}`);

    setTxt('srb2HudRings', String(rings));
    setTxt('srb2HudTime', formatTime(tic));
    setTxt('srb2HudProg', `${prog.toFixed(1)}%`);
    setTxt('srb2HudSp', (flags & 32) ? 'GOAL!' : `SP ${sp}/3`);

    const gChip = document.getElementById('srb2ChipGround');
    if (gChip) {
      const uw = Boolean(flags & 8), gr = Boolean(flags & 1);
      gChip.textContent = uw ? 'UNDERWATER' : (gr ? 'GROUNDED' : 'AIRBORNE');
      gChip.className = 'srb2-chip' + (uw ? ' on-water' : (!gr ? ' on-jump' : ''));
    }
    const aChip = document.getElementById('srb2ChipAct');
    if (aChip) {
      const comp = Boolean(flags & 32), spn = Boolean(flags & 4), jmp = Boolean(flags & 2);
      aChip.textContent = comp ? 'EXIT SECTOR 355' : (spn ? 'SPIN / DASH' : (jmp ? 'CURL JUMP' : (spd > 1 ? 'SPRINT' : 'IDLE')));
      aChip.className = 'srb2-chip' + (comp ? ' on-clear' : (spn ? ' on-spin' : (jmp ? ' on-jump' : '')));
    }
    setTxt('srb2ChipSpd', `${spd.toFixed(1)} u/tic`);
    setTxt('srb2ChipAlt', `Z ${z.toFixed(0)} / FLZ ${flz.toFixed(0)}`);

    drawElevationChart(document.getElementById('srb2ElevCanvas'), ctrl.replay.frames, ctrl.frameIdx + subAlpha);
  }

  function renderCurrent(dt = 1 / 60) {
    if (pane.classList.contains('hidden') || !ctrl.replay || !ctrl.replay.frames.length) return;
    const frames = ctrl.replay.frames;
    const i0 = Math.max(0, Math.min(frames.length - 1, ctrl.frameIdx));
    const f0 = frames[i0];
    const f1 = frames[Math.min(frames.length - 1, i0 + 1)];
    const dtTics = Math.max(1, f1[0] - f0[0]);
    const frameDurSec = dtTics / 35;
    const subAlpha = Math.min(1, ctrl.subAccum / frameDurSec);

    updateTelemetryUI(f0, subAlpha);
    if (ctrl.camMode === '2d' || !stage3D) {
      draw2DOverview(legacyCanvas, ctrl.replay, i0);
    } else {
      stage3D.renderFrame(ctrl.replay, i0, subAlpha, ctrl.camMode, dt);
    }
  }

  // Wire timeline controls
  const playBtn = document.getElementById('srb2PlayBtn');
  if (playBtn) {
    playBtn.onclick = () => {
      ctrl.playing = !ctrl.playing;
      playBtn.textContent = ctrl.playing ? 'Pause' : 'Play';
      if (!ctrl.playing) renderCurrent(0);
    };
  }
  const prevBtn = document.getElementById('srb2PrevBtn');
  if (prevBtn) {
    prevBtn.onclick = () => {
      if (!ctrl.replay) return;
      ctrl.playing = false;
      ctrl.subAccum = 0;
      if (playBtn) playBtn.textContent = 'Play';
      const n = ctrl.replay.frames.length;
      ctrl.frameIdx = (ctrl.frameIdx - 1 + n) % n;
      renderCurrent(0);
    };
  }
  const nextBtn = document.getElementById('srb2NextBtn');
  if (nextBtn) {
    nextBtn.onclick = () => {
      if (!ctrl.replay) return;
      ctrl.playing = false;
      ctrl.subAccum = 0;
      if (playBtn) playBtn.textContent = 'Play';
      const n = ctrl.replay.frames.length;
      ctrl.frameIdx = (ctrl.frameIdx + 1) % n;
      renderCurrent(0);
    };
  }
  const scrubber = document.getElementById('srb2Scrubber');
  if (scrubber) {
    scrubber.oninput = (e) => {
      ctrl.frameIdx = parseInt(e.target.value, 10) || 0;
      ctrl.subAccum = 0;
      renderCurrent(0);
    };
  }
  if (speedSel) {
    speedSel.onchange = (e) => {
      ctrl.speed = parseFloat(e.target.value) || 1.0;
    };
  }
  if (traceSel) {
    traceSel.onchange = (e) => loadReplay(e.target.value);
  }
  if (quickList) {
    quickList.querySelectorAll('button').forEach((b) => {
      b.onclick = () => loadReplay(b.dataset.rep);
    });
  }

  // Generation History (Gen 0–403) sync
  const hist403 = manifest.generation_history_403 || [];
  const genSlider = document.getElementById('srb2GenSlider');
  const genBadge = document.getElementById('srb2GenBadge');
  const genTraceBadge = document.getElementById('srb2GenTraceBadge');
  const genGrid = document.getElementById('srb2GenGrid');
  const histTitle = document.getElementById('srb2HistTitle');
  const histCanvas = document.getElementById('srb2HistChart');

  function selectGen403(gv) {
    if (!hist403.length) return;
    const row = hist403.find((r) => r.g === gv) || hist403[hist403.length - 1];
    ctrl.selectedGen = row.g;
    if (genSlider) genSlider.value = row.g;
    if (genBadge) genBadge.textContent = `Gen ${row.g}`;
    if (genTraceBadge) {
      if (row.g === 403) {
        genTraceBadge.textContent = 'ORD:59 CHAMPION (ID=19066)';
        genTraceBadge.className = 'badge b-ckpt';
      } else if (row.g === 149) {
        genTraceBadge.textContent = 'ORD:9 CHAMPION (ID=7315)';
        genTraceBadge.className = 'badge b-ckpt';
      } else {
        genTraceBadge.textContent = 'GEN METRICS ARCHIVED';
        genTraceBadge.className = 'badge b-metrics';
      }
    }
    if (genGrid) {
      genGrid.innerHTML = [
        ['Gen Best / Ever', `${row.bf.toFixed(2)} / ${row.bef.toFixed(2)}`],
        ['Train MAP01', `${row.tp.toFixed(2)}% (SP ${row.sp}, 0 FS clears)`],
        ['Holdout MAP01', `${row.hp.toFixed(2)}% (${row.hc} mid-map clear)`],
        ['Topology', `${row.h} hid / ${row.c} edges`],
      ].map(([k, v]) => `<div class="mini-box"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');
    }
    drawHist403(histCanvas, hist403, row.g);
    if (row.g === 149 && ctrl.activeId !== 'ord9_champ_id7315_canon_train') {
      loadReplay('ord9_champ_id7315_canon_train');
    } else if (row.g === 403 && ctrl.activeId !== 'ord59_champ_id19066_canon_train') {
      loadReplay('ord59_champ_id19066_canon_train');
    }
  }

  if (hist403.length && genSlider) {
    const maxG = hist403[hist403.length - 1].g;
    genSlider.min = hist403[0].g;
    genSlider.max = maxG;
    genSlider.value = maxG;
    if (histTitle) histTitle.textContent = `SRB2 Generation History (Gen 0–${maxG} • ord:59)`;
    genSlider.oninput = (e) => selectGen403(parseInt(e.target.value, 10) || 0);
    const gPrev = document.getElementById('srb2PrevGenBtn');
    const gNext = document.getElementById('srb2NextGenBtn');
    if (gPrev) gPrev.onclick = () => selectGen403(Math.max(0, ctrl.selectedGen - 5));
    if (gNext) gNext.onclick = () => selectGen403(Math.min(maxG, ctrl.selectedGen + 5));
    const jumpBest = document.getElementById('srb2JumpBestBtn');
    if (jumpBest) jumpBest.onclick = () => { selectGen403(maxG); loadReplay('ord59_champ_id19066_canon_train'); };
  }

  // Register cleanly with Neon ord:19's plugin hook if present
  if (window.NEATS_SHOWCASE && typeof window.NEATS_SHOWCASE.registerRenderer === 'function') {
    window.NEATS_SHOWCASE.registerRenderer('srb2', () => {});
  }

  const tabSRB2Btn = document.getElementById('tabSRB2');
  if (tabSRB2Btn) {
    tabSRB2Btn.addEventListener('click', () => {
      requestAnimationFrame(() => {
        drawHist403(histCanvas, hist403, ctrl.selectedGen);
        if (stage3D) stage3D.snapCamera();
        renderCurrent(0);
      });
    });
  }
  window.addEventListener('resize', () => {
    if (!pane.classList.contains('hidden')) {
      drawHist403(histCanvas, hist403, ctrl.selectedGen);
      renderCurrent(0);
    }
  });

  // Smooth 60 Hz animation loop synced to exact 35 Hz C-engine frame tic deltas
  function loop(now) {
    const dt = Math.min(0.08, Math.max(0, (now - ctrl.lastTs) / 1000));
    ctrl.lastTs = now;
    if (!pane.classList.contains('hidden') && ctrl.replay && ctrl.replay.frames.length > 1) {
      if (ctrl.playing) {
        const scaledDt = Math.max(1 / 240, dt) * ctrl.speed;
        if (ctrl.bannerRemainSec > 0) {
          ctrl.bannerRemainSec = Math.max(0, ctrl.bannerRemainSec - scaledDt);
          if (ctrl.bannerRemainSec === 0) eventBanner.classList.remove('show');
        }
        ctrl.subAccum += dt * ctrl.speed;
        const frames = ctrl.replay.frames;
        while (true) {
          const f0 = frames[ctrl.frameIdx];
          const nextIdx = (ctrl.frameIdx + 1) % frames.length;
          const f1 = frames[nextIdx];
          const dtTics = nextIdx === 0 ? 6 : Math.max(1, f1[0] - f0[0]);
          const stepSec = dtTics / 35;
          if (ctrl.subAccum < stepSec) break;
          ctrl.subAccum -= stepSec;
          ctrl.frameIdx = nextIdx;
          if (nextIdx === 0 && stage3D) stage3D.snapCamera();
          const evHit = (ctrl.replay.events || []).find((ev) => ev.frame === ctrl.frameIdx && ev.type !== 'ring_pickup');
          if (evHit) showBanner(evHit);
        }
        renderCurrent(scaledDt);
      } else if (stage3D && stage3D.consumeOrbitDirty()) {
        renderCurrent(0);
      }
    }
    requestAnimationFrame(loop);
  }

  await loadReplay(replayEntries[0].id);
  selectGen403(ps.max_generation_index || 403);
  requestAnimationFrame(loop);

  window.SRB2_STAGE_3D = {
    ready: true,
    webglOk,
    getState: () => ({
      activeId: ctrl.activeId,
      frameIdx: ctrl.frameIdx,
      totalFrames: ctrl.replay ? ctrl.replay.frames.length : 0,
      tic: ctrl.replay && ctrl.replay.frames[ctrl.frameIdx] ? ctrl.replay.frames[ctrl.frameIdx][0] : 0,
      playing: ctrl.playing,
      speed: ctrl.speed,
      camMode: ctrl.camMode,
      renderCount: stage3D ? stage3D.getRenderCount() : 0,
    }),
    loadReplay,
    setCamMode,
    seekFrame(idx) {
      if (!ctrl.replay) return;
      ctrl.frameIdx = Math.max(0, Math.min(ctrl.replay.frames.length - 1, idx));
      ctrl.subAccum = 0;
      renderCurrent(0);
    },
  };
}

initSonic3DModule().catch((err) => console.error('SRB2 3D module init error:', err));
