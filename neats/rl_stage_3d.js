import * as THREE from '../games/tony-eagle/style/vendor/three.module.js';

const S = 0.01; // 100 RocketSim uu = 1 Three.js unit

function rsTo3(p, out = new THREE.Vector3()) {
  return out.set(p[0] * S, p[2] * S, -p[1] * S);
}

function makeTurfTexture(ex, ey, cb, gw) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 1024;
  const g = c.getContext('2d');
  // Base mowed grass stripes
  const stripes = 14;
  const sh = c.height / stripes;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 === 0 ? '#1f6f3b' : '#1a6133';
    g.fillRect(0, i * sh, c.width, sh + 1);
  }
  // Subtle longitudinal cross-mow & turf micro-grain
  for (let i = 0; i < 10; i++) {
    g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.025)';
    g.fillRect((c.width / 10) * i, 0, c.width / 10, c.height);
  }
  for (let i = 0; i < 5500; i++) {
    const x = (i * 733) % 1024, y = (i * 419) % 1024;
    g.fillStyle = (i & 1) ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.035)';
    g.fillRect(x, y, 2, 2);
  }
  // Subtle team half-field tint near goals
  const blueGrad = g.createLinearGradient(0, c.height * 0.65, 0, c.height);
  blueGrad.addColorStop(0, 'rgba(37,99,235,0)');
  blueGrad.addColorStop(1, 'rgba(37,99,235,0.16)');
  g.fillStyle = blueGrad; g.fillRect(0, c.height * 0.65, c.width, c.height * 0.35);
  const orgGrad = g.createLinearGradient(0, c.height * 0.35, 0, 0);
  orgGrad.addColorStop(0, 'rgba(234,88,12,0)');
  orgGrad.addColorStop(1, 'rgba(234,88,12,0.16)');
  g.fillStyle = orgGrad; g.fillRect(0, 0, c.width, c.height * 0.35);

  // Map world (x in [-ex, ex], y in [-ey, ey]) -> texture (u in [0,1024], v in [0,1024])
  // Note: Three.js PlaneGeometry rotated -PI/2 around X has +Z at v=1 (bottom), -Z at v=0 (top)
  // In our mapping: tz = -ry * S, so Blue (ry=-ey) is at tz=+ey*S (bottom, v=1024), Orange (ry=+ey) is at tz=-ey*S (top, v=0)
  const tx = (x) => ((x + ex) / (2 * ex)) * c.width;
  const ty = (y) => ((ey - y) / (2 * ey)) * c.height;

  g.strokeStyle = 'rgba(241,245,249,0.88)';
  g.lineWidth = 5;
  // Outer octagonal field boundary
  const perim = [
    [ex - cb, -ey], [ex, -ey + cb], [ex, ey - cb], [ex - cb, ey],
    [-ex + cb, ey], [-ex, ey - cb], [-ex, -ey + cb], [-ex + cb, -ey],
  ];
  g.beginPath();
  perim.forEach((p, idx) => idx ? g.lineTo(tx(p[0]), ty(p[1])) : g.moveTo(tx(p[0]), ty(p[1])));
  g.closePath(); g.stroke();

  // Midfield line
  g.beginPath(); g.moveTo(tx(-ex), ty(0)); g.lineTo(tx(ex), ty(0)); g.stroke();
  // Center circle & spot
  const rx = (1024 / (2 * ex)) * 1024;
  const ry = (1024 / (2 * ey)) * 1024;
  g.beginPath(); g.ellipse(tx(0), ty(0), rx, ry, 0, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(241,245,249,0.9)';
  g.beginPath(); g.ellipse(tx(0), ty(0), 10, 10, 0, 0, Math.PI * 2); g.fill();

  // Penalty & goal boxes
  [-1, 1].forEach((s) => {
    const yEdge = s * ey;
    const yPen = s * (ey - 1350);
    const yGoal = s * (ey - 560);
    g.strokeStyle = s < 0 ? 'rgba(147,197,253,0.85)' : 'rgba(253,186,116,0.85)';
    g.lineWidth = 4.5;
    g.strokeRect(tx(-1700), Math.min(ty(yEdge), ty(yPen)), tx(1700) - tx(-1700), Math.abs(ty(yPen) - ty(yEdge)));
    g.strokeRect(tx(-gw), Math.min(ty(yEdge), ty(yGoal)), tx(gw) - tx(-gw), Math.abs(ty(yGoal) - ty(yEdge)));
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeHexGlassTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(12, 24, 46, 0.22)';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(125, 211, 252, 0.28)';
  g.lineWidth = 2;
  const r = 24, dx = r * 1.5, dy = r * Math.sqrt(3);
  for (let row = -1; row < 12; row++) {
    for (let col = -1; col < 12; col++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 ? dy * 0.5 : 0);
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath(); g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGoalNetTexture(tintHex) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = tintHex;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(241, 245, 249, 0.55)';
  g.lineWidth = 2;
  for (let i = 0; i <= 128; i += 16) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBallTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#e2e8f0';
  g.fillRect(0, 0, 512, 256);
  // Geodesic panel grid & dark pentagon-style patches
  g.strokeStyle = '#475569';
  g.lineWidth = 3;
  for (let y = 32; y < 256; y += 64) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke();
  }
  for (let x = 0; x < 512; x += 64) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke();
  }
  const patches = [
    [64, 64], [192, 64], [320, 64], [448, 64],
    [128, 128], [256, 128], [384, 128], [0, 128], [512, 128],
    [64, 192], [192, 192], [320, 192], [448, 192],
  ];
  patches.forEach(([px, py]) => {
    g.fillStyle = '#1e293b';
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const x = px + 22 * Math.cos(a), y = py + 20 * Math.sin(a);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath(); g.fill();
    g.strokeStyle = '#94a3b8'; g.lineWidth = 2.5; g.stroke();
    // Inner subtle glowing tech dot
    g.fillStyle = '#38bdf8';
    g.beginPath(); g.arc(px, py, 3.2, 0, Math.PI * 2); g.fill();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBattleCar(primaryHex, accentHex, glowHex) {
  // Local coords: +X = Right, +Y = Up, -Z = Front, +Z = Rear
  // RocketSim car hitbox ~ 118 x 84 x 36 uu => 1.18 x 0.84 x 0.36 Three units
  const root = new THREE.Group();

  const paintMat = new THREE.MeshStandardMaterial({ color: primaryHex, metalness: 0.58, roughness: 0.24 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, metalness: 0.45, roughness: 0.32 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.5, roughness: 0.55 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.9, roughness: 0.1 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0b0f17, metalness: 0.1, roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: accentHex, metalness: 0.78, roughness: 0.25 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });

  // Lower carbon chassis tub
  const tub = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 1.24), darkMat);
  tub.position.set(0, 0.02, 0.02);
  tub.castShadow = true; tub.receiveShadow = true;
  root.add(tub);

  // Main painted body wedge
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 1.16), paintMat);
  body.position.set(0, 0.14, 0.02);
  body.castShadow = true; body.receiveShadow = true;
  root.add(body);

  // Sloped front nose hood
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.11, 0.46), paintMat);
  nose.position.set(0, 0.15, -0.46);
  nose.rotation.x = 0.22;
  nose.castShadow = true;
  root.add(nose);

  // Front bumper splitter
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.07, 0.14), darkMat);
  bumper.position.set(0, 0.03, -0.64);
  root.add(bumper);

  // Racing stripe along hood & roof
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.86), accentMat);
  stripe.position.set(0, 0.225, -0.14);
  root.add(stripe);

  // Cabin canopy & sloped windshield
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.20, 0.56), glassMat);
  cabin.position.set(0, 0.29, 0.08);
  cabin.castShadow = true;
  root.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.40), accentMat);
  roof.position.set(0, 0.40, 0.12);
  roof.castShadow = true;
  root.add(roof);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.28), glassMat);
  windshield.position.set(0, 0.27, -0.18);
  windshield.rotation.x = -0.62;
  root.add(windshield);

  // Side pods
  [-1, 1].forEach((s) => {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.66), paintMat);
    pod.position.set(s * 0.40, 0.10, 0.02);
    pod.castShadow = true;
    root.add(pod);
  });

  // Rear spoiler wing + struts
  [-0.24, 0.24].forEach((sx) => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.08), darkMat);
    strut.position.set(sx, 0.30, 0.54);
    strut.rotation.x = -0.22;
    root.add(strut);
  });
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.045, 0.18), accentMat);
  wing.position.set(0, 0.39, 0.57);
  wing.rotation.x = 0.16;
  wing.castShadow = true;
  root.add(wing);
  [-0.42, 0.42].forEach((sx) => {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.22), darkMat);
    plate.position.set(sx, 0.38, 0.57);
    root.add(plate);
  });

  // Headlights & taillights
  [-0.24, 0.24].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.045, 0.03), headMat);
    hl.position.set(lx, 0.13, -0.66);
    root.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.03), tailMat);
    tl.position.set(lx, 0.16, 0.61);
    root.add(tl);
  });

  // Twin exhaust pipes
  [-0.14, 0.14].forEach((ex) => {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.14, 10), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.09, 0.64);
    root.add(pipe);
  });

  // 4 detailed wheels with tires, rims, hubcaps & suspension struts
  const wheels = [];
  const wheelSpecs = [
    [-0.44, -0.02, -0.40, 0.16, 0.13],
    [0.44, -0.02, -0.40, 0.16, 0.13],
    [-0.46, -0.01, 0.38, 0.18, 0.15],
    [0.46, -0.01, 0.38, 0.18, 0.15],
  ];
  wheelSpecs.forEach(([wx, wy, wz, wr, ww]) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, ww, 18), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wg.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(wr * 0.62, wr * 0.62, ww + 0.01, 14), rimMat);
    rim.rotation.z = Math.PI / 2;
    wg.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(wr * 0.24, wr * 0.24, ww + 0.02, 10), chromeMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);
    // Spoke crossbars so wheel spin is visible
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.025, wr * 1.1, 0.028), chromeMat);
    wg.add(spoke);
    root.add(wg);
    wheels.push(wg);
    // Suspension axle link
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 6), darkMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(wx * 0.72, wy + 0.03, wz);
    root.add(axle);
  });

  // Boost flame group (hidden unless real replay signals boost)
  const boostGroup = new THREE.Group();
  boostGroup.visible = false;
  const outerFlameMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85 });
  const innerFlameMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.95 });
  [-0.14, 0.14].forEach((bx) => {
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.95, 10), outerFlameMat);
    outer.rotation.x = Math.PI / 2;
    outer.position.set(bx, 0.09, 1.16);
    boostGroup.add(outer);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.62, 8), innerFlameMat);
    inner.rotation.x = Math.PI / 2;
    inner.position.set(bx, 0.09, 1.0);
    boostGroup.add(inner);
  });
  const boostLight = new THREE.PointLight(0xff8c1a, 2.2, 6.5);
  boostLight.position.set(0, 0.15, 0.95);
  boostGroup.add(boostLight);
  root.add(boostGroup);

  // Ground marker ring for airborne readability
  const ringMat = new THREE.MeshBasicMaterial({ color: glowHex, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
  const groundRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.56, 24), ringMat);
  groundRing.rotation.x = -Math.PI / 2;

  return { root, wheels, boostGroup, groundRing };
}

function basisQuatFromCar(car, outQ = new THREE.Quaternion()) {
  const f3 = rsTo3(car.f || [0, 1, 0], new THREE.Vector3()).normalize();
  const u3 = rsTo3(car.u || [0, 0, 1], new THREE.Vector3()).normalize();
  const negF = f3.clone().negate();
  const r3 = new THREE.Vector3().crossVectors(u3, negF);
  if (r3.lengthSq() < 1e-6) r3.set(1, 0, 0);
  else r3.normalize();
  const orthoU = new THREE.Vector3().crossVectors(negF, r3).normalize();
  const m = new THREE.Matrix4().makeBasis(r3, orthoU, negF);
  return outQ.setFromRotationMatrix(m);
}

export function createRLStage3D(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x071020);
  scene.fog = new THREE.FogExp2(0x081326, 0.0042);

  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.5, 420);
  camera.position.set(-54, 24, 0);

  // Stadium lighting
  const hemi = new THREE.HemisphereLight(0xcbe8ff, 0x163820, 0.95);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff6e5, 1.95);
  sun.position.set(-38, 66, 28);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 170;
  sun.shadow.camera.left = -62;
  sun.shadow.camera.right = 62;
  sun.shadow.camera.top = 62;
  sun.shadow.camera.bottom = -62;
  sun.shadow.bias = -0.0004;
  scene.add(sun);

  const blueRim = new THREE.PointLight(0x3b82f6, 14, 75, 1.4);
  blueRim.position.set(0, 16, 48);
  scene.add(blueRim);

  const orangeRim = new THREE.PointLight(0xf97316, 14, 75, 1.4);
  orangeRim.position.set(0, 16, -48);
  scene.add(orangeRim);

  // Night sky dome
  const skyGeo = new THREE.SphereGeometry(210, 24, 16);
  const skyMat = new THREE.MeshBasicMaterial({ color: 0x0b1930, side: THREE.BackSide });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  let arenaGroup = null;
  let arenaKey = '';
  let padMeshes = [];

  function buildArena(ar) {
    const key = `${ar.extent_x}_${ar.extent_y}_${ar.corner_bevel}_${ar.goal_half_width}_${(ar.boost_pads || []).length}`;
    if (key === arenaKey && arenaGroup) return;
    arenaKey = key;
    if (arenaGroup) scene.remove(arenaGroup);
    arenaGroup = new THREE.Group();
    padMeshes = [];

    const ex = (ar.extent_x || 4096) * S;
    const ey = (ar.extent_y || 5120) * S;
    const cb = (ar.corner_bevel || 1152) * S;
    const gw = (ar.goal_half_width || 892.755) * S;
    const gh = (ar.goal_height || 642.775) * S;
    const gd = (ar.goal_depth || 880) * S;
    const wallH = (ar.height || 2048) * S;

    // Textured stadium turf
    const turfTex = makeTurfTexture(ar.extent_x || 4096, ar.extent_y || 5120, ar.corner_bevel || 1152, ar.goal_half_width || 892.755);
    const turfMat = new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.86, metalness: 0.04 });
    const turf = new THREE.Mesh(new THREE.PlaneGeometry(ex * 2, ey * 2), turfMat);
    turf.rotation.x = -Math.PI / 2;
    turf.receiveShadow = true;
    arenaGroup.add(turf);

    // Outer concrete stadium apron
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x0e1726, roughness: 0.92, metalness: 0.1 });
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(ex * 4.5, ey * 4.2), apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.08;
    arenaGroup.add(apron);

    // Perimeter segments in RocketSim (x, y) -> Three (x, -y)
    const perim = [
      [ex - cb, -ey], [ex, -ey + cb], [ex, ey - cb], [ex - cb, ey],
      [-ex + cb, ey], [-ex, ey - cb], [-ex, -ey + cb], [-ex + cb, -ey],
    ];
    const hexTex = makeHexGlassTexture();
    const lowerWallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.45, roughness: 0.55 });
    const trimBlueMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x1d4ed8, emissiveIntensity: 0.55, roughness: 0.3 });
    const trimOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xc2410c, emissiveIntensity: 0.55, roughness: 0.3 });
    const trimMidMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, emissive: 0x38bdf8, emissiveIntensity: 0.25, roughness: 0.35 });

    function addWallSegment(ax, az, bx, bz, hLow, hTotal, tint) {
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) return;
      const ang = Math.atan2(dx, dz);
      const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
      // Lower solid kickboard + beveled curb
      const low = new THREE.Mesh(new THREE.BoxGeometry(0.45, hLow, len), lowerWallMat);
      low.position.set(mx, hLow * 0.5, mz);
      low.rotation.y = ang;
      low.receiveShadow = true;
      arenaGroup.add(low);
      // Glowing trim strip
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.28, len), tint);
      trim.position.set(mx, hLow + 0.14, mz);
      trim.rotation.y = ang;
      arenaGroup.add(trim);
      // Translucent hex stadium glass wall above kickboard
      const gTex = hexTex.clone();
      gTex.needsUpdate = true;
      gTex.repeat.set(Math.max(1, len / 10), Math.max(1, (hTotal - hLow) / 8));
      const glassMat = new THREE.MeshStandardMaterial({
        map: gTex, color: 0x7dd3fc, transparent: true, opacity: 0.22,
        roughness: 0.25, metalness: 0.3, side: THREE.DoubleSide, depthWrite: false,
      });
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(len, hTotal - hLow), glassMat);
      glass.position.set(mx, hLow + (hTotal - hLow) * 0.5, mz);
      glass.rotation.y = ang + Math.PI / 2;
      arenaGroup.add(glass);
    }

    for (let i = 0; i < perim.length; i++) {
      const a = perim[i], b = perim[(i + 1) % perim.length];
      const ax = a[0], az = -a[1], bx = b[0], bz = -b[1];
      const isGoalBack = Math.abs(az - bz) < 0.01 && Math.abs(Math.abs(az) - ey) < 0.05;
      const tint = (az + bz) > 2 ? trimBlueMat : ((az + bz) < -2 ? trimOrangeMat : trimMidMat);
      if (isGoalBack) {
        // Split around goal opening [-gw, gw]
        const xMin = Math.min(ax, bx), xMax = Math.max(ax, bx);
        addWallSegment(xMin, az, -gw, az, 2.2, wallH, tint);
        addWallSegment(gw, az, xMax, az, 2.2, wallH, tint);
        // Wall section above crossbar
        const aboveMat = new THREE.MeshStandardMaterial({
          color: 0x7dd3fc, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false,
        });
        const above = new THREE.Mesh(new THREE.PlaneGeometry(gw * 2, wallH - gh), aboveMat);
        above.position.set(0, gh + (wallH - gh) * 0.5, az);
        arenaGroup.add(above);
      } else {
        addWallSegment(ax, az, bx, bz, 2.2, wallH, tint);
      }
    }

    // Blue (+Z) and Orange (-Z) Goals with nets, floor, posts & team glow
    [
      { signZ: 1, col: 0x3b82f6, emissive: 0x2563eb, tint: 'rgba(30,64,175,0.28)' },
      { signZ: -1, col: 0xf97316, emissive: 0xea580c, tint: 'rgba(154,52,18,0.28)' },
    ].forEach(({ signZ, col, emissive, tint }) => {
      const z0 = signZ * ey;
      const z1 = signZ * (ey + gd);
      const zm = (z0 + z1) * 0.5;
      const netTex = makeGoalNetTexture(tint);
      const netMat = new THREE.MeshStandardMaterial({
        map: netTex, transparent: true, opacity: 0.62, side: THREE.DoubleSide, roughness: 0.5,
      });
      const postMat = new THREE.MeshStandardMaterial({ color: col, emissive, emissiveIntensity: 0.7, metalness: 0.6, roughness: 0.25 });
      // Goal floor
      const gFloor = new THREE.Mesh(new THREE.PlaneGeometry(gw * 2, gd), new THREE.MeshStandardMaterial({ color: 0x16243a, roughness: 0.85 }));
      gFloor.rotation.x = -Math.PI / 2;
      gFloor.position.set(0, 0.02, zm);
      gFloor.receiveShadow = true;
      arenaGroup.add(gFloor);
      // Back, top, left, right nets
      const back = new THREE.Mesh(new THREE.PlaneGeometry(gw * 2, gh), netMat);
      back.position.set(0, gh * 0.5, z1);
      arenaGroup.add(back);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(gw * 2, gd), netMat);
      top.rotation.x = Math.PI / 2;
      top.position.set(0, gh, zm);
      arenaGroup.add(top);
      [-gw, gw].forEach((gx) => {
        const side = new THREE.Mesh(new THREE.PlaneGeometry(gd, gh), netMat);
        side.rotation.y = Math.PI / 2;
        side.position.set(gx, gh * 0.5, zm);
        arenaGroup.add(side);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, gh, 12), postMat);
        post.position.set(gx, gh * 0.5, z0);
        arenaGroup.add(post);
      });
      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, gw * 2 + 0.6, 12), postMat);
      crossbar.rotation.z = Math.PI / 2;
      crossbar.position.set(0, gh, z0);
      arenaGroup.add(crossbar);
    });

    // Stadium outer stands & 4 floodlight towers
    const standMat = new THREE.MeshStandardMaterial({ color: 0x111c30, roughness: 0.85, metalness: 0.15 });
    const lightGlowMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 });
    [-1, 1].forEach((sx) => {
      const tier1 = new THREE.Mesh(new THREE.BoxGeometry(10, 6, ey * 1.9), standMat);
      tier1.position.set(sx * (ex + 8), 3, 0);
      arenaGroup.add(tier1);
      const tier2 = new THREE.Mesh(new THREE.BoxGeometry(12, 10, ey * 1.85), standMat);
      tier2.position.set(sx * (ex + 17), 8, 0);
      arenaGroup.add(tier2);
      [-1, 1].forEach((sz) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 36, 10), towerMat);
        pole.position.set(sx * (ex + 12), 18, sz * (ey * 0.78));
        arenaGroup.add(pole);
        const bank = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.2, 2.4), lightGlowMat);
        bank.position.set(sx * (ex + 10.5), 35.5, sz * (ey * 0.78));
        bank.lookAt(0, 0, 0);
        arenaGroup.add(bank);
      });
    });

    // 34 Boost pads (small & corner/mid big orbs)
    const basePadMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
    const orbMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.85, roughness: 0.2, metalness: 0.3 });
    (ar.boost_pads || []).forEach((pad) => {
      const pg = new THREE.Group();
      pg.position.set(pad.x * S, 0.04, -pad.y * S);
      const rBase = pad.big ? 1.15 : 0.68;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(rBase, rBase * 1.1, 0.14, 16), basePadMat);
      pg.add(base);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(pad.big ? 0.56 : 0.26, 14, 12), orbMat);
      orb.position.y = pad.big ? 0.72 : 0.32;
      pg.add(orb);
      arenaGroup.add(pg);
      padMeshes.push({ orb, big: Boolean(pad.big) });
    });

    scene.add(arenaGroup);
  }

  // Soccer ball + ground shadow + aerial height indicator
  const ballTex = makeBallTexture();
  const ballMat = new THREE.MeshStandardMaterial({ map: ballTex, metalness: 0.32, roughness: 0.36 });
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.9275, 28, 20), ballMat);
  ballMesh.castShadow = true; ballMesh.receiveShadow = true;
  scene.add(ballMesh);

  const ballShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 24),
    new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.45 })
  );
  ballShadow.rotation.x = -Math.PI / 2;
  ballShadow.position.y = 0.04;
  scene.add(ballShadow);

  const ballRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.12, 28),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
  );
  ballRing.rotation.x = -Math.PI / 2;
  ballRing.position.y = 0.05;
  scene.add(ballRing);

  // Blue & Orange Battle-Cars
  const blueCar = createBattleCar(0x2563eb, 0x60a5fa, 0x3b82f6);
  const orangeCar = createBattleCar(0xea580c, 0xfb923c, 0xf97316);
  scene.add(blueCar.root, blueCar.groundRing, orangeCar.root, orangeCar.groundRing);

  // Smooth camera state
  const smoothCamPos = new THREE.Vector3(-54, 24, 0);
  const smoothCamTgt = new THREE.Vector3(0, 2, 0);
  let lastCamMode = '';
  let camInitialized = false;
  let spinPhase = 0;

  const vA = new THREE.Vector3(), vB = new THREE.Vector3();
  const qA = new THREE.Quaternion(), qB = new THREE.Quaternion();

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

  function updateCar(carObj, c0, c1, alpha, dt) {
    rsTo3(c0.p, vA); rsTo3(c1.p, vB);
    const jump = vA.distanceTo(vB) > 10;
    const a = jump ? 0 : alpha;
    carObj.root.position.lerpVectors(vA, vB, a);
    basisQuatFromCar(c0, qA); basisQuatFromCar(c1, qB);
    carObj.root.quaternion.slerpQuaternions(qA, qB, a);

    // Wheel rotation from real speed
    const spd = Math.hypot(c0.v[0], c0.v[1], c0.v[2]) * S;
    const dRot = spd * dt * 2.4;
    carObj.wheels.forEach((wg) => { wg.rotation.x -= dRot; });

    // Boost flame strictly from real replay control & boost > 0
    const boosting = Boolean(c0.ctrl && c0.ctrl[6] && c0.boost > 0);
    carObj.boostGroup.visible = boosting;
    if (boosting) {
      const pulse = 0.85 + 0.3 * Math.sin(spinPhase * 28);
      carObj.boostGroup.scale.set(1, 1, pulse);
    }

    // Ground indicator ring when airborne
    const alt = Math.max(0, carObj.root.position.y - 0.17);
    carObj.groundRing.position.set(carObj.root.position.x, 0.05, carObj.root.position.z);
    carObj.groundRing.visible = alt > 0.35;
    const rs = 1 + Math.min(1.5, alt * 0.08);
    carObj.groundRing.scale.set(rs, rs, 1);
  }

  function render(replay, frameIdx, subAlpha, camMode, dt = 1 / 60) {
    if (!replay || !replay.frames || !replay.frames.length) return;
    if (!resizeIfNeeded()) return;
    buildArena(replay.arena || {});

    const frames = replay.frames;
    const i0 = Math.max(0, Math.min(frames.length - 1, frameIdx));
    const i1 = Math.min(frames.length - 1, i0 + 1);
    const f0 = frames[i0], f1 = frames[i1];
    const a = Math.max(0, Math.min(1, subAlpha || 0));

    // Ball interpolation & rolling rotation
    rsTo3(f0.ball.p, vA); rsTo3(f1.ball.p, vB);
    const ballJump = vA.distanceTo(vB) > 12;
    ballMesh.position.lerpVectors(vA, vB, ballJump ? 0 : a);
    const brad = ((replay.arena && replay.arena.ball_radius) || 91.25) * S;
    ballMesh.scale.setScalar(brad / 0.9275);
    const bvx = f0.ball.v[0] * S, bvz = -f0.ball.v[1] * S;
    ballMesh.rotation.z -= bvx * dt * 0.9;
    ballMesh.rotation.x += bvz * dt * 0.9;

    // Ball ground shadow & ring
    ballShadow.position.set(ballMesh.position.x, 0.04, ballMesh.position.z);
    ballRing.position.set(ballMesh.position.x, 0.05, ballMesh.position.z);
    const bAlt = Math.max(0, ballMesh.position.y - brad);
    const shScale = Math.max(0.45, 1 - bAlt * 0.035);
    ballShadow.scale.set(shScale, shScale, 1);
    ballRing.scale.set(1 + bAlt * 0.05, 1 + bAlt * 0.05, 1);
    ballRing.material.opacity = Math.min(0.85, 0.35 + bAlt * 0.04);

    // Cars
    spinPhase += dt;
    updateCar(blueCar, f0.blue, f1.blue, a, dt);
    updateCar(orangeCar, f0.orange, f1.orange, a, dt);

    // Boost pads (64-bit safe BigInt mask for all 34 pads)
    const padsMask = BigInt(f0.pads ?? 0);
    for (let i = 0; i < padMeshes.length; i++) {
      const active = Boolean((padsMask >> BigInt(i)) & 1n);
      const pm = padMeshes[i];
      pm.orb.visible = active;
      if (active && pm.big) {
        pm.orb.position.y = 0.72 + Math.sin(spinPhase * 3.5 + i) * 0.14;
      }
    }

    // Camera targets
    const bp = ballMesh.position;
    const cp = blueCar.root.position;
    const desiredPos = new THREE.Vector3();
    const desiredTgt = new THREE.Vector3();

    if (camMode === 'top') {
      camera.up.set(-1, 0, 0);
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
      const reqY = Math.max(52 / tanHalf, (66 / tanHalf) / Math.max(0.45, camera.aspect));
      desiredPos.set(0, reqY, 0);
      desiredTgt.set(0, 0, 0);
    } else if (camMode === 'blue') {
      camera.up.set(0, 1, 0);
      const dx = bp.x - cp.x, dz = bp.z - cp.z;
      const dl = Math.hypot(dx, dz) || 1;
      desiredPos.set(cp.x - (dx / dl) * 7.8, Math.max(2.6, cp.y + 3.1), cp.z - (dz / dl) * 7.8);
      desiredTgt.set(cp.x * 0.35 + bp.x * 0.65, Math.max(1.0, bp.y * 0.65 + 0.6), cp.z * 0.35 + bp.z * 0.65);
    } else {
      camera.up.set(0, 1, 0);
      // Dynamic stadium broadcast camera
      desiredPos.set(-48, 22, bp.z * 0.42);
      desiredTgt.set(bp.x * 0.45, Math.max(1.5, bp.y * 0.45 + 1.2), bp.z * 0.62);
    }

    const snap = !camInitialized || lastCamMode !== camMode || ballJump || dt === 0;
    if (snap) {
      smoothCamPos.copy(desiredPos);
      smoothCamTgt.copy(desiredTgt);
      camInitialized = true;
      lastCamMode = camMode;
    } else {
      const k = 1 - Math.exp(-8.5 * Math.max(0.008, dt));
      smoothCamPos.lerp(desiredPos, k);
      smoothCamTgt.lerp(desiredTgt, k);
    }
    camera.position.copy(smoothCamPos);
    camera.lookAt(smoothCamTgt);
    renderer.render(scene, camera);
  }

  return { render, resize: resizeIfNeeded };
}

window.createRLStage3D = createRLStage3D;
