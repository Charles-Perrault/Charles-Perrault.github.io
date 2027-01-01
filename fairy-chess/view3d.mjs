import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createPieceMesh, PIECE_MATERIALS } from "./vr/src/piece-factory.mjs";

const FINISH_PRESETS = {
  "ivory-brass": {
    white: { color: 0xfbf2de, emissive: 0x161008, roughness: 0.24, metalness: 0.06 },
    whiteSecondary: { color: 0xe4cca0, emissive: 0x0e0904, roughness: 0.30, metalness: 0.14 },
    whiteAccent: { color: 0xc99638, emissive: 0x1c1203, roughness: 0.22, metalness: 0.78 },
    black: { color: 0x261c17, emissive: 0x0b0705, roughness: 0.24, metalness: 0.26 },
    blackSecondary: { color: 0x4b382b, emissive: 0x120c07, roughness: 0.28, metalness: 0.34 },
    blackAccent: { color: 0xeec975, emissive: 0x281b05, roughness: 0.18, metalness: 0.84 }
  },
  "silver-gold": {
    white: { color: 0xe5ebf2, emissive: 0x11151b, roughness: 0.20, metalness: 0.72 },
    whiteSecondary: { color: 0xc5d0dc, emissive: 0x0b0e13, roughness: 0.24, metalness: 0.68 },
    whiteAccent: { color: 0xf5f9ff, emissive: 0x161b22, roughness: 0.16, metalness: 0.86 },
    black: { color: 0xc5973b, emissive: 0x1f1404, roughness: 0.22, metalness: 0.82 },
    blackSecondary: { color: 0x996d22, emissive: 0x160d03, roughness: 0.28, metalness: 0.76 },
    blackAccent: { color: 0xffe49c, emissive: 0x2b1d05, roughness: 0.16, metalness: 0.90 }
  }
};

function makeBoardTexture(kind, isLight) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const ctx = c.getContext("2d");
  if (kind === "marble") {
    ctx.fillStyle = isLight ? "#ede8dc" : "#244637";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 24; i++) {
      ctx.strokeStyle = isLight ? "rgba(155,145,128,0.22)" : "rgba(182,216,196,0.18)";
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      let x = (i * 37) % 256, y = 0;
      ctx.moveTo(x, y);
      for (let s = 1; s <= 6; s++) {
        x += Math.sin(i * 1.7 + s) * 26;
        y = (s / 6) * 256;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = isLight ? "#e2c494" : "#6e3f1f";
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 3) {
      const wave = Math.sin(y * 0.14) * 0.5 + 0.5;
      ctx.fillStyle = isLight
        ? `rgba(140, 92, 42, ${0.06 + wave * 0.08})`
        : `rgba(38, 18, 8, ${0.10 + wave * 0.14})`;
      ctx.fillRect(0, y, 256, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function initFairyView3D({ host, statusEl, onSquareClick }) {
  if (!host) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "default" });
  } catch (err) {
    if (statusEl) statusEl.textContent = "WebGL unavailable — using 2D board.";
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  host.replaceChildren(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x21130b);
  scene.fog = new THREE.Fog(0x1b0f08, 18, 38);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minPolarAngle = 0.12;
  controls.minDistance = 4;
  controls.maxDistance = 30;

  // Rich Chessmaster-inspired study lighting
  const hemi = new THREE.HemisphereLight(0xfff1d6, 0x3b2314, 0.92);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffe7c2, 1.45);
  key.position.set(6, 13, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0005;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbcd3ff, 0.48);
  rim.position.set(-8, 7, -9);
  scene.add(rim);

  // Rich brown parlor table surface
  const tableMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(16, 16.4, 0.6, 48),
    new THREE.MeshStandardMaterial({ color: 0x341d11, roughness: 0.62, metalness: 0.08 })
  );
  tableMesh.position.y = -0.46;
  tableMesh.receiveShadow = true;
  scene.add(tableMesh);

  const boardGroup = new THREE.Group();
  const pieceGroup = new THREE.Group();
  const highlightGroup = new THREE.Group();
  scene.add(boardGroup, highlightGroup, pieceGroup);

  const boardTex = {
    wood: { light: makeBoardTexture("wood", true), dark: makeBoardTexture("wood", false) },
    marble: { light: makeBoardTexture("marble", true), dark: makeBoardTexture("marble", false) }
  };
  const lightMat = new THREE.MeshStandardMaterial({ map: boardTex.wood.light, roughness: 0.42, metalness: 0.06 });
  const darkMat = new THREE.MeshStandardMaterial({ map: boardTex.wood.dark, roughness: 0.42, metalness: 0.06 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x4b2a16, roughness: 0.36, metalness: 0.14 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc99c4c, roughness: 0.24, metalness: 0.82 });

  let currentBoardMaterial = "wood";
  let currentFinish = "ivory-brass";
  let currentCamPreset = "white";
  let boardSize = 0;
  let boardHeight = 0;
  let squareSize = 1;
  let squareMeshes = [];
  let active = false;
  let lastSnapshot = null;
  let rafId = 0;

  // Hover reticle (anti-z-fighting via polygonOffset + depthWrite: false)
  const hoverRing = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.47, 24),
    new THREE.MeshBasicMaterial({
      color: 0xf6d57c,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    })
  );
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.renderOrder = 4;
  hoverRing.visible = false;
  scene.add(hoverRing);

  function sqToWorld(col, row, w, h) {
    const x = (col - (w - 1) / 2) * squareSize;
    const z = (row - (h - 1) / 2) * squareSize;
    return { x, z };
  }

  function rebuildBoard(w, h) {
    while (boardGroup.children.length) {
      const child = boardGroup.children.pop();
      if (child.geometry) child.geometry.dispose();
    }
    squareMeshes = [];
    boardSize = w;
    boardHeight = h;
    const maxDim = Math.max(w, h);
    squareSize = Math.min(1.0, 9.2 / maxDim);
    const boardW = w * squareSize;
    const boardH = h * squareSize;

    // Mahogany plinth + brass lip strictly below y = 0
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.72, 0.24, boardH + 0.72), frameMat);
    plinth.position.y = -0.14;
    plinth.receiveShadow = true;
    boardGroup.add(plinth);

    const brass = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.14, 0.04, boardH + 0.14), brassMat);
    brass.position.y = -0.025;
    boardGroup.add(brass);

    const sqGeo = new THREE.BoxGeometry(squareSize, 0.04, squareSize);
    for (let row = 0; row < h; row++) {
      for (let col = 0; col < w; col++) {
        const idx = row * w + col;
        const isDark = ((h - row + col) % 2) !== 0;
        const mesh = new THREE.Mesh(sqGeo, isDark ? darkMat : lightMat);
        const { x, z } = sqToWorld(col, row, w, h);
        mesh.position.set(x, -0.02, z);
        mesh.receiveShadow = true;
        mesh.userData = { squareIndex: idx };
        boardGroup.add(mesh);
        squareMeshes.push(mesh);
      }
    }
    hoverRing.scale.setScalar(squareSize);
    applyCameraPreset(currentCamPreset);
  }

  function applyCameraPreset(preset) {
    currentCamPreset = preset;
    const span = Math.max(boardSize || 8, boardHeight || 8) * squareSize;
    const dist = Math.max(7.2, span * 1.18);
    controls.target.set(0, 0.2, 0);
    if (preset === "white") camera.position.set(0, dist * 0.72, dist * 0.84);
    else if (preset === "black") camera.position.set(0, dist * 0.72, -dist * 0.84);
    else if (preset === "iso") camera.position.set(dist * 0.68, dist * 0.74, dist * 0.68);
    else if (preset === "top") camera.position.set(0, dist * 1.18, 0.01);
    controls.update();
  }

  function setBoardMaterial(kind) {
    currentBoardMaterial = kind === "marble" ? "marble" : "wood";
    const set = boardTex[currentBoardMaterial];
    lightMat.map = set.light;
    darkMat.map = set.dark;
    lightMat.roughness = currentBoardMaterial === "marble" ? 0.22 : 0.42;
    darkMat.roughness = currentBoardMaterial === "marble" ? 0.22 : 0.42;
    lightMat.needsUpdate = darkMat.needsUpdate = true;
  }

  function setPieceFinish(finish) {
    currentFinish = FINISH_PRESETS[finish] ? finish : "ivory-brass";
    const cfg = FINISH_PRESETS[currentFinish];
    for (const [k, vals] of Object.entries(cfg)) {
      const mat = PIECE_MATERIALS[k];
      if (!mat) continue;
      mat.color.setHex(vals.color);
      mat.emissive.setHex(vals.emissive);
      mat.roughness = vals.roughness;
      mat.metalness = vals.metalness;
      mat.needsUpdate = true;
    }
  }

  function addHighlight(index, colorHex, opacity, isRing = false, yOffset = 0.005) {
    const col = index % boardSize;
    const row = Math.floor(index / boardSize);
    const { x, z } = sqToWorld(col, row, boardSize, boardHeight);
    const geo = isRing
      ? new THREE.RingGeometry(squareSize * 0.28, squareSize * 0.44, 24)
      : new THREE.PlaneGeometry(squareSize * 0.92, squareSize * 0.92);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, yOffset, z);
    mesh.renderOrder = isRing ? 3 : 2;
    highlightGroup.add(mesh);
  }

  function sync(snapshot) {
    lastSnapshot = snapshot;
    if (!snapshot?.position) return;
    const { position, selected, targets, inspected, inspectTargets, latest, check } = snapshot;
    const w = position.size, h = position.height;
    if (w !== boardSize || h !== boardHeight) rebuildBoard(w, h);

    while (highlightGroup.children.length) {
      const c = highlightGroup.children.pop();
      c.geometry?.dispose(); c.material?.dispose();
    }
    while (pieceGroup.children.length) pieceGroup.children.pop();

    if (latest) {
      if (latest.from >= 0) addHighlight(latest.from, 0xd8a845, 0.34, false, 0.004);
      if (latest.to >= 0) addHighlight(latest.to, 0xf2c968, 0.42, false, 0.004);
    }
    if (selected !== null && selected >= 0) addHighlight(selected, 0xffe066, 0.52, false, 0.005);
    if (inspected !== null && inspected >= 0) addHighlight(inspected, 0x7cb8ff, 0.45, false, 0.005);
    if (check >= 0) addHighlight(check, 0xd93829, 0.62, false, 0.006);
    for (const m of targets || []) {
      const sq = m.castle?.byRook ? m.castle.from : m.to;
      const isCap = Boolean(position.board[sq] || m.captures);
      addHighlight(sq, isCap ? 0xe05242 : 0x8ad667, isCap ? 0.85 : 0.78, true, 0.007);
    }
    for (const m of inspectTargets || []) {
      const sq = m.castle?.byRook ? m.castle.from : m.to;
      addHighlight(sq, 0x76b8f5, 0.65, true, 0.007);
    }

    const renderedAnchors = new Set();
    position.board.forEach((piece, index) => {
      if (!piece) return;
      const anchor = piece.anchor ?? index;
      if (piece.type === "megaKnight") {
        if (renderedAnchors.has(anchor)) return;
        renderedAnchors.add(anchor);
      }
      const def = position.pieces[piece.type] || { mark: "?", name: piece.type, value: 300, rules: [] };
      const mesh = createPieceMesh(piece.type, piece.side, def);
      const isMega = piece.type === "megaKnight";
      const col = anchor % w;
      const row = Math.floor(anchor / w);
      const pos = sqToWorld(isMega ? col + 0.5 : col, isMega ? row + 0.5 : row, w, h);
      const scale = squareSize * (isMega ? 1.55 : 0.86);
      mesh.scale.setScalar(scale);
      // Lift 0.001 above board surface to eliminate base Z-fighting
      mesh.position.set(pos.x, 0.001, pos.z);
      mesh.traverse(obj => { obj.userData.squareIndex = anchor; });
      pieceGroup.add(mesh);
    });
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPt = null;

  function pickSquare(e) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return -1;
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects([...pieceGroup.children, ...squareMeshes], true);
    for (const hit of hits) {
      let cur = hit.object;
      while (cur) {
        if (typeof cur.userData?.squareIndex === "number") return cur.userData.squareIndex;
        cur = cur.parent;
      }
    }
    return -1;
  }

  renderer.domElement.addEventListener("pointerdown", e => {
    downPt = { x: e.clientX, y: e.clientY };
  });
  renderer.domElement.addEventListener("pointermove", e => {
    if (!active) return;
    const idx = pickSquare(e);
    if (idx >= 0 && boardSize > 0) {
      const { x, z } = sqToWorld(idx % boardSize, Math.floor(idx / boardSize), boardSize, boardHeight);
      hoverRing.position.set(x, 0.008, z);
      hoverRing.visible = true;
    } else {
      hoverRing.visible = false;
    }
  });
  renderer.domElement.addEventListener("pointerup", e => {
    if (!downPt) return;
    const moved = Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y);
    downPt = null;
    if (moved > 7) return;
    const idx = pickSquare(e);
    if (idx >= 0 && typeof onSquareClick === "function") onSquareClick(idx);
  });

  function resize() {
    const w = host.clientWidth || 560;
    const h = host.clientHeight || 560;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function tick() {
    if (!active) { rafId = 0; return; }
    controls.update();
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);
  }

  function setActive(flag) {
    active = Boolean(flag);
    if (active) {
      resize();
      if (lastSnapshot) sync(lastSnapshot);
      if (!rafId) rafId = requestAnimationFrame(tick);
    }
  }

  window.addEventListener("resize", () => { if (active) resize(); });
  setPieceFinish("ivory-brass");
  setBoardMaterial("wood");

  return { sync, setActive, applyCameraPreset, setBoardMaterial, setPieceFinish, resize };
}
