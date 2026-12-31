import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createPieceMesh, isBuiltinPieceType, getBuiltinPieceTemplate, getPieceMaterialMap } from "./piece-factory.mjs";

const CALIBRATION_KEY = "fairy-chess-vr-calibration-v1";

const DEFAULT_CALIBRATION = {
  mode: "seated",
  tableHeight: 0.74,
  tableDistance: 0.56,
  boardScale: 1.0,
  flipped: false,
  qualityProfile: "auto",
  slateDock: "side"
};

const QUEST2_FB_SCALE = 0.78;
const QUEST2_FOVEATION = 1.0;

const QUEST3_TIERS = {
  conservative: { label: "conservative", foveation: 0.85, shadowSize: 512, shadowType: THREE.BasicShadowMap, showRug: false, enableFog: false, fbScale: 0.85, pixelRatioCap: 1.0 },
  balanced: { label: "balanced", foveation: 0.50, shadowSize: 512, shadowType: THREE.PCFShadowMap, showRug: true, enableFog: true, fbScale: 1.0, pixelRatioCap: 1.5 },
  high: { label: "high", foveation: 0.25, shadowSize: 1024, shadowType: THREE.PCFShadowMap, showRug: true, enableFog: true, fbScale: 1.15, pixelRatioCap: 2.0 }
};

function detectDefaultXRProfile() {
  const ua = typeof navigator !== "undefined" ? (navigator.userAgent || "") : "";
  if (/Quest 3/i.test(ua)) return "quest3";
  if (/Quest 2|OculusBrowser/i.test(ua)) return "quest2";
  return "quest3";
}

function loadCalibration() {
  try {
    const raw = localStorage.getItem(CALIBRATION_KEY);
    if (raw) return { ...DEFAULT_CALIBRATION, ...JSON.parse(raw) };
  } catch {}
  return { ...DEFAULT_CALIBRATION };
}

function saveCalibration(cal) {
  try { localStorage.setItem(CALIBRATION_KEY, JSON.stringify(cal)); } catch {}
}

function makeWoodTexture(baseHex, grainHex, light = false) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = grainHex;
  ctx.globalAlpha = light ? 0.14 : 0.22;
  for (let i = 0; i < 42; i++) {
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    const y = (i / 42) * 256;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + Math.sin(i) * 8, 170, y - Math.cos(i) * 8, 256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createVRTabletop(container, gameController, callbacks = {}) {
  const calibration = loadCalibration();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x11161d);
  const sceneFog = new THREE.Fog(0x11161d, 6, 16);
  scene.fog = sceneFog;

  const camera = new THREE.PerspectiveCamera(
    46,
    Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
    0.08,
    28
  );
  camera.position.set(0, 1.56, 0.92);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.xr.enabled = true;
  container.appendChild(renderer.domElement);

  function markShadowDirty() {
    renderer.shadowMap.needsUpdate = true;
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 0.35;
  controls.maxDistance = 3.2;
  controls.maxPolarAngle = Math.PI * 0.48;

  // Lighting — warm parlor lamp overhead + cool silhouette rim + hemisphere bounce (2 directional lights for lower fragment cost)
  scene.add(new THREE.HemisphereLight(0xeaf2ff, 0x3b3125, 1.15));
  const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.55);
  keyLight.position.set(1.2, 3.0, 1.1);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(512, 512);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 6.5;
  keyLight.shadow.camera.left = -0.85;
  keyLight.shadow.camera.right = 0.85;
  keyLight.shadow.camera.top = 0.85;
  keyLight.shadow.camera.bottom = -0.85;
  keyLight.shadow.bias = -0.0006;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x9cc4f5, 0.85);
  rimLight.position.set(-1.6, 1.9, -1.5);
  scene.add(rimLight);

  // Room floor + subtle circular rug for spatial grounding in VR (matte Lambert for low fragment overhead)
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(7, 32),
    new THREE.MeshLambertMaterial({ color: 0x171d26 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const rug = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 2.2, 32),
    new THREE.MeshLambertMaterial({
      color: 0x202a38,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = 0.006;
  rug.renderOrder = 1;
  scene.add(rug);

  // Table rig — moves vertically & forward/back for Seated/Standing VR calibration
  const tableRig = new THREE.Group();
  tableRig.name = "table-rig";
  scene.add(tableRig);

  const walnutTex = makeWoodTexture("#3b281c", "#1f120b");
  const lightSquareTex = makeWoodTexture("#e5d2ad", "#c7ab7c", true);
  const darkSquareTex = makeWoodTexture("#694b38", "#3e291d", false);

  const tableMat = new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.50, metalness: 0.08 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc59d56, roughness: 0.30, metalness: 0.68 });
  const lightSquareMat = new THREE.MeshStandardMaterial({ map: lightSquareTex, roughness: 0.52, metalness: 0.04 });
  const darkSquareMat = new THREE.MeshStandardMaterial({ map: darkSquareTex, roughness: 0.56, metalness: 0.06 });
  const highlightMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.66,
    side: THREE.FrontSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });

  // Physical tabletop slab + pedestal (top face at y = 0.000, trim strictly below slab)
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.044, 1.16), tableMat);
  tableTop.position.y = -0.022;
  tableTop.receiveShadow = true;
  tableTop.castShadow = true;
  tableRig.add(tableTop);

  const tableTrim = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.012, 1.18), brassMat);
  tableTrim.position.y = -0.050;
  tableRig.add(tableTrim);

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.16, 1.25, 24),
    new THREE.MeshStandardMaterial({ color: 0x231b15, roughness: 0.6, metalness: 0.15 })
  );
  pedestal.position.y = -0.65;
  tableRig.add(pedestal);

  // Board assembly (rotates 180deg when flipped, scales with calibration.boardScale)
  const boardGroup = new THREE.Group();
  boardGroup.name = "board-group";
  tableRig.add(boardGroup);

  const squaresGroup = new THREE.Group();
  const highlightsGroup = new THREE.Group();
  const piecesGroup = new THREE.Group();
  const capturedGroup = new THREE.Group();
  const vrPromotionGroup = new THREE.Group();
  boardGroup.add(squaresGroup, highlightsGroup, piecesGroup, capturedGroup);
  // Keep vrPromotionGroup on tableRig (outside boardGroup flip rotation) so buttons never invert when flipped
  tableRig.add(vrPromotionGroup);

  let frameMesh = null;
  let boardPlaneMesh = null;
  let lightSquaresInst = null;
  let darkSquaresInst = null;
  let highlightInst = null;
  let builtBoardKey = "";
  let lastPiecesSig = "";
  let lastCapturedSig = "";
  let lastSlateSig = "";
  let handDropRecoveries = 0;
  let lastStereoEyeCount = 1;
  const lastHeadWorldPos = new THREE.Vector3();
  let adaptiveFramesSinceCheck = 0;
  let sessionLockedFramebufferScale = null;
  let lastQuest3Tier = "balanced";
  let instancedPieceBatchingEnabled = true;
  const qualityState = {
    requestedProfile: calibration.qualityProfile || "auto",
    activeProfile: "desktop",
    tier: "balanced",
    targetHz: 72,
    appliedTargetHz: null,
    framebufferScale: 1.0,
    appliedFramebufferScale: null,
    targetFramebufferScale: 1.0,
    nextSessionFramebufferScale: 1.0,
    framebufferScaleStatus: "not_in_session",
    foveation: 0.0,
    appliedFoveation: null,
    shadowSize: 512,
    shadowType: "PCF",
    showRug: true,
    enableFog: true,
    fallbackActive: false,
    adaptiveStepDowns: 0,
    adaptiveStepUps: 0
  };

  function applyShadowSettings(size, type) {
    const changedSize = keyLight.shadow.mapSize.width !== size || keyLight.shadow.mapSize.height !== size;
    const changedType = renderer.shadowMap.type !== type;
    if (changedSize) {
      keyLight.shadow.mapSize.set(size, size);
      if (keyLight.shadow.map) {
        keyLight.shadow.map.dispose();
        keyLight.shadow.map = null;
      }
    }
    if (changedType) {
      renderer.shadowMap.type = type;
    }
    if (changedSize || changedType) markShadowDirty();
  }

  function syncFramebufferScaleTelemetry(desiredScale) {
    qualityState.targetFramebufferScale = desiredScale;
    qualityState.nextSessionFramebufferScale = desiredScale;
    if (activeXRSession && sessionLockedFramebufferScale !== null) {
      // THREE.WebXRManager & WebXR XRWebGLLayer lock framebuffer dimensions at session start.
      // Never call setFramebufferScaleFactor while presenting or claim an unapplied scale.
      qualityState.appliedFramebufferScale = sessionLockedFramebufferScale;
      qualityState.framebufferScale = sessionLockedFramebufferScale;
      qualityState.framebufferScaleStatus =
        Math.abs(desiredScale - sessionLockedFramebufferScale) >= 1e-4
          ? "deferred_to_next_session"
          : "applied_at_session_start";
    } else {
      qualityState.appliedFramebufferScale = null;
      qualityState.framebufferScale = desiredScale;
      qualityState.framebufferScaleStatus = "not_in_session";
    }
  }

  function applyQualityProfile(profile = qualityState.requestedProfile, tierOverride = null) {
    qualityState.requestedProfile = profile;
    calibration.qualityProfile = profile;
    saveCalibration(calibration);
    const resolved = profile === "auto"
      ? (activeXRSession ? detectDefaultXRProfile() : "desktop")
      : profile;
    qualityState.activeProfile = resolved;

    if (resolved === "quest2") {
      qualityState.tier = "conservative";
      qualityState.targetHz = 72;
      qualityState.foveation = QUEST2_FOVEATION;
      qualityState.shadowSize = 512;
      qualityState.shadowType = "Basic";
      qualityState.showRug = false;
      qualityState.enableFog = false;
      qualityState.fallbackActive = false;
      if (!activeXRSession) renderer.xr.setFramebufferScaleFactor?.(QUEST2_FB_SCALE);
      syncFramebufferScaleTelemetry(QUEST2_FB_SCALE);
      renderer.xr.setFoveation?.(QUEST2_FOVEATION);
      qualityState.appliedFoveation = activeXRSession
        ? (activeXRSession.renderState?.baseLayer?.fixedFoveation ?? renderer.xr.getFoveation?.() ?? QUEST2_FOVEATION)
        : null;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));
      applyShadowSettings(512, THREE.BasicShadowMap);
      rug.visible = false;
      scene.fog = null;
    } else if (resolved === "quest3") {
      const nextTier = tierOverride || (lastQuest3Tier in QUEST3_TIERS ? lastQuest3Tier : "balanced");
      lastQuest3Tier = nextTier;
      const cfg = QUEST3_TIERS[nextTier];
      qualityState.tier = cfg.label;
      qualityState.targetHz = 90;
      qualityState.foveation = cfg.foveation;
      qualityState.shadowSize = cfg.shadowSize;
      qualityState.shadowType = cfg.shadowType === THREE.BasicShadowMap ? "Basic" : "PCF";
      qualityState.showRug = cfg.showRug;
      qualityState.enableFog = cfg.enableFog;
      qualityState.fallbackActive = cfg.label === "conservative";
      if (!activeXRSession) renderer.xr.setFramebufferScaleFactor?.(cfg.fbScale);
      syncFramebufferScaleTelemetry(cfg.fbScale);
      renderer.xr.setFoveation?.(cfg.foveation);
      qualityState.appliedFoveation = activeXRSession
        ? (activeXRSession.renderState?.baseLayer?.fixedFoveation ?? renderer.xr.getFoveation?.() ?? cfg.foveation)
        : null;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.pixelRatioCap));
      applyShadowSettings(cfg.shadowSize, cfg.shadowType);
      rug.visible = cfg.showRug;
      scene.fog = cfg.enableFog ? sceneFog : null;
    } else {
      qualityState.tier = "desktop";
      qualityState.targetHz = 60;
      qualityState.foveation = 0.0;
      qualityState.appliedFoveation = null;
      qualityState.shadowSize = 512;
      qualityState.shadowType = "PCF";
      qualityState.showRug = true;
      qualityState.enableFog = true;
      qualityState.fallbackActive = false;
      syncFramebufferScaleTelemetry(1.0);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
      applyShadowSettings(512, THREE.PCFShadowMap);
      rug.visible = true;
      scene.fog = sceneFog;
    }
    callbacks.onQualityChange?.({ ...qualityState });
    return { ...qualityState };
  }

  function evaluateAdaptiveQuality(overrideAvgMs = null) {
    if (qualityState.activeProfile !== "quest3") return { ...qualityState };
    const perf = getPerfMetrics();
    const avgMs = overrideAvgMs !== null ? overrideAvgMs : perf.pacedAvgFrameMs;
    if (!avgMs || avgMs <= 0) return { ...qualityState };
    // When driven by automatic loop telemetry (overrideAvgMs === null), do not mistake steady 60Hz
    // host monitor vsync (~16.7 ms interval with <4 ms render work) for 90Hz GPU overload.
    if (overrideAvgMs === null && avgMs > 12.5 && perf.avgRenderWorkMs < 4.0) {
      return { ...qualityState };
    }
    const order = ["conservative", "balanced", "high"];
    const idx = order.indexOf(qualityState.tier);
    if (avgMs > 12.5 && idx > 0) {
      qualityState.adaptiveStepDowns++;
      return applyQualityProfile(qualityState.requestedProfile, order[idx - 1]);
    }
    if (avgMs < 8.0 && idx < order.length - 1) {
      qualityState.adaptiveStepUps++;
      return applyQualityProfile(qualityState.requestedProfile, order[idx + 1]);
    }
    return { ...qualityState };
  }

  function recoverLostHand(hand, handIndex) {
    handRayVisuals[handIndex].visible = false;
    const hadPinch = Boolean(hand.userData.pinching);
    const hadDrag = dragState?.source === hand.userData.sourceId;
    if (!hadPinch && !hadDrag) return false;
    hand.userData.pinching = false;
    if (hadDrag) {
      const { fromIndex } = dragState;
      dragState = null;
      hoverRing.visible = false;
      const entry = pieceEntries.get(fromIndex);
      if (entry) setPiecePosition(entry, entry.restPos.x, entry.restPos.y, entry.restPos.z);
      gameController.dropPick(fromIndex, null);
      markShadowDirty();
    }
    setHoveredVRButton(null);
    handDropRecoveries++;
    return true;
  }
  let hoveredVRButton = null;
  let pieceEntries = new Map(); // index -> { mesh, piece, restPos }
  let boardMetrics = { size: 12, height: 12, sq: 0.06, widthM: 0.72, depthM: 0.72, surfaceY: 0.02 };

  // Hover reticle on board (depthWrite: false + polygonOffset to eliminate Z-fighting)
  const hoverRing = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.46, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffd166,
      side: THREE.FrontSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    })
  );
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.renderOrder = 3;
  hoverRing.visible = false;
  boardGroup.add(hoverRing);

  // Diegetic In-VR Options & Status Panel (strictly above/beside board — ZERO intersection)
  const vrSlateGroup = new THREE.Group();
  vrSlateGroup.name = "vr-options-slate";
  tableRig.add(vrSlateGroup);

  const slateCanvas = document.createElement("canvas");
  slateCanvas.width = 640;
  slateCanvas.height = 360;
  const slateCtx = slateCanvas.getContext("2d");
  const slateTex = new THREE.CanvasTexture(slateCanvas);
  slateTex.colorSpace = THREE.SRGBColorSpace;
  const slateMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.44, 0.245),
    new THREE.MeshBasicMaterial({ map: slateTex })
  );
  slateMesh.position.set(0, 0.135, 0.006);
  vrSlateGroup.add(slateMesh);

  const slateBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.56, 0.014),
    new THREE.MeshStandardMaterial({ color: 0x101824, roughness: 0.42, metalness: 0.22 })
  );
  slateBack.position.set(0, -0.005, -0.008);
  vrSlateGroup.add(slateBack);

  const VR_LAYOUT_CATALOG = [
    { id: "fairy", label: "Fairy 12×12" },
    { id: "classic", label: "Classic 8×8" },
    { id: "960", label: "Chess960" },
    { id: "fairy960", label: "Fairy Random" },
    { id: "duel", label: "Maharaja Duel" },
    { id: "maharaja", label: "Maharaja 8×8" },
    { id: "twins", label: "Twin Maharajas" },
    { id: "almost", label: "Almost Chess" },
    { id: "grand", label: "Grand 10×10" },
    { id: "big", label: "Big 16×16" },
    { id: "crossing", label: "Crossing 8×8" },
    { id: "citadel", label: "Citadel 24×24" },
    { id: "vanguard-duel", label: "Vanguard Duel" }
  ];
  let activeVRLayoutIdx = 0;

  const vrButtons = [];
  // 4 columns x 5 rows strictly inside the slate backing plate (y in [-0.245, -0.025])
  const vrButtonDefs = [
    { id: "layoutPrev", label: "Layout <", x: -0.168, y: -0.028 },
    { id: "layoutNext", label: "Layout >", x: -0.056, y: -0.028 },
    { id: "mode", label: "Play Mode", x: 0.056, y: -0.028 },
    { id: "skill", label: "AI Skill", x: 0.168, y: -0.028 },
    { id: "model", label: "AI Model", x: -0.168, y: -0.082 },
    { id: "pause", label: "Pause AI", x: -0.056, y: -0.082 },
    { id: "undo", label: "Undo", x: 0.056, y: -0.082 },
    { id: "restart", label: "New Game", x: 0.168, y: -0.082 },
    { id: "seated", label: "Seated", x: -0.168, y: -0.136 },
    { id: "standing", label: "Standing", x: -0.056, y: -0.136 },
    { id: "auto", label: "Auto H", x: 0.056, y: -0.136 },
    { id: "flip", label: "Flip Side", x: 0.168, y: -0.136 },
    { id: "hdown", label: "H -", x: -0.168, y: -0.190 },
    { id: "hup", label: "H +", x: -0.056, y: -0.190 },
    { id: "sdown", label: "Scale -", x: 0.056, y: -0.190 },
    { id: "sup", label: "Scale +", x: 0.168, y: -0.190 },
    { id: "vgduel", label: "VG Duel", x: -0.112, y: -0.244, w: 0.145 },
    { id: "dock", label: "Move UI", x: 0.028, y: -0.244, w: 0.125 },
    { id: "exitvr", label: "Exit VR", x: 0.158, y: -0.244, w: 0.120 }
  ];

  function makeButtonMesh(label, width = 0.108, height = 0.046, bg = "#1d2c40", fg = "#ffffff", border = "#7cc0ff", sublabel = "") {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 108;
    const ctx = c.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 108);
    ctx.strokeStyle = border;
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, 246, 98);
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (sublabel) {
      ctx.font = "800 34px system-ui, sans-serif";
      ctx.fillText(label, 128, 40);
      ctx.fillStyle = "#ffd166";
      ctx.font = "700 22px system-ui, sans-serif";
      ctx.fillText(sublabel, 128, 78);
    } else {
      ctx.font = "800 34px system-ui, sans-serif";
      ctx.fillText(label, 128, 56);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: tex }));
  }

  for (const def of vrButtonDefs) {
    const btn = makeButtonMesh(def.label, def.w || 0.104, 0.046);
    btn.position.set(def.x, def.y, 0.008);
    btn.userData = { vrAction: def.id };
    vrSlateGroup.add(btn);
    vrButtons.push(btn);
  }

  function positionVRSlate() {
    const halfW = (boardMetrics.widthM * calibration.boardScale) * 0.5;
    const halfD = (boardMetrics.depthM * calibration.boardScale) * 0.5;
    if (calibration.slateDock === "above") {
      // Floating cleanly above the far edge of the board — zero intersection with pieces or board
      vrSlateGroup.position.set(0, 0.56, -(halfD + 0.18));
      vrSlateGroup.rotation.set(-0.16, 0, 0);
    } else {
      // Side-docked cleanly outside the board + captured tray, elevated well above the tabletop
      // Lowest point of slateBack is local y = -0.285 -> world tableRig y = +0.195 (~16.6 cm above board surface with tilt)
      const sideX = Math.max(0.72, halfW + 0.36);
      vrSlateGroup.position.set(sideX, 0.48, -0.06);
      vrSlateGroup.rotation.set(-0.08, -0.38, 0);
    }
    vrSlateGroup.updateMatrixWorld(true);
  }

  let vrPromoButtons = [];

  // Interaction state (Desktop + VR)
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let dragState = null; // { source: 'desktop'|'xr0'|'xr1'|'hand0'|'hand1', fromIndex, mesh, startX, startY, moved, hoverIndex }
  let activeXRSession = null;
  let xrSupported = false;
  let lastSnapshot = null;

  function squareCenterLocal(index, metrics = boardMetrics) {
    const col = index % metrics.size;
    const row = Math.floor(index / metrics.size);
    const x = (col - (metrics.size - 1) / 2) * metrics.sq;
    const z = (row - (metrics.height - 1) / 2) * metrics.sq;
    return new THREE.Vector3(x, metrics.surfaceY, z);
  }

  function localPointToIndex(localPt, metrics = boardMetrics) {
    const col = Math.floor(localPt.x / metrics.sq + metrics.size / 2);
    const row = Math.floor(localPt.z / metrics.sq + metrics.height / 2);
    if (col < 0 || col >= metrics.size || row < 0 || row >= metrics.height) return null;
    return row * metrics.size + col;
  }

  const _instDummy = new THREE.Object3D();
  const _instColor = new THREE.Color();

  function rebuildBoardGeometry(size, height) {
    if (lightSquaresInst) { squaresGroup.remove(lightSquaresInst); lightSquaresInst.geometry.dispose(); lightSquaresInst = null; }
    if (darkSquaresInst) { squaresGroup.remove(darkSquaresInst); darkSquaresInst.geometry.dispose(); darkSquaresInst = null; }
    if (highlightInst) { highlightsGroup.remove(highlightInst); highlightInst.geometry.dispose(); highlightInst = null; }
    if (frameMesh) { boardGroup.remove(frameMesh); frameMesh.geometry.dispose(); frameMesh = null; }
    if (boardPlaneMesh) { boardGroup.remove(boardPlaneMesh); boardPlaneMesh.geometry.dispose(); boardPlaneMesh = null; }

    const maxDim = Math.max(size, height);
    const targetSpan = maxDim <= 8 ? 0.64 : maxDim <= 12 ? 0.74 : maxDim <= 16 ? 0.82 : 0.90;
    const sq = targetSpan / maxDim;
    const widthM = size * sq;
    const depthM = height * sq;
    // Strict vertical layering to eliminate ALL coplanar Z-fighting:
    // tableTop: [-0.044, 0.000] | frame: [0.000, 0.016] | tiles: [0.016, 0.022] | highlights: 0.025 | hover: 0.027
    const surfaceY = 0.022;
    boardMetrics = { size, height, sq, widthM, depthM, surfaceY };
    builtBoardKey = `${size}x${height}`;
    lastPiecesSig = "";

    // Board frame strictly below tile top face (top at y = 0.016 < 0.022)
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(widthM + 0.07, 0.016, depthM + 0.07),
      tableMat
    );
    frame.position.y = 0.008;
    frame.receiveShadow = true;
    frame.castShadow = true;
    boardGroup.add(frame);
    frameMesh = frame;

    // Invisible raycast plane covering the board surface
    boardPlaneMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(widthM, depthM),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    boardPlaneMesh.rotation.x = -Math.PI / 2;
    boardPlaneMesh.position.y = surfaceY;
    boardGroup.add(boardPlaneMesh);

    // Batched InstancedMesh for all light and dark squares (2 draw calls total, top at y = 0.022, bottom at 0.016)
    const totalSquares = size * height;
    const lightIndices = [];
    const darkIndices = [];
    for (let index = 0; index < totalSquares; index++) {
      const col = index % size;
      const row = Math.floor(index / size);
      if ((height - row + col) % 2 === 1) darkIndices.push(index);
      else lightIndices.push(index);
    }
    const sqGeom = new THREE.BoxGeometry(sq * 0.992, 0.006, sq * 0.992);
    lightSquaresInst = new THREE.InstancedMesh(sqGeom, lightSquareMat, lightIndices.length);
    lightSquaresInst.receiveShadow = true;
    lightIndices.forEach((index, i) => {
      const pos = squareCenterLocal(index);
      _instDummy.position.set(pos.x, surfaceY - 0.003, pos.z);
      _instDummy.rotation.set(0, 0, 0);
      _instDummy.scale.set(1, 1, 1);
      _instDummy.updateMatrix();
      lightSquaresInst.setMatrixAt(i, _instDummy.matrix);
    });
    lightSquaresInst.instanceMatrix.needsUpdate = true;
    squaresGroup.add(lightSquaresInst);

    darkSquaresInst = new THREE.InstancedMesh(sqGeom.clone(), darkSquareMat, darkIndices.length);
    darkSquaresInst.receiveShadow = true;
    darkIndices.forEach((index, i) => {
      const pos = squareCenterLocal(index);
      _instDummy.position.set(pos.x, surfaceY - 0.003, pos.z);
      _instDummy.rotation.set(0, 0, 0);
      _instDummy.scale.set(1, 1, 1);
      _instDummy.updateMatrix();
      darkSquaresInst.setMatrixAt(i, _instDummy.matrix);
    });
    darkSquaresInst.instanceMatrix.needsUpdate = true;
    squaresGroup.add(darkSquaresInst);

    // Single batched InstancedMesh for all dynamic highlights (depthWrite: false + polygonOffset)
    const hlGeom = new THREE.PlaneGeometry(sq * 0.88, sq * 0.88);
    hlGeom.rotateX(-Math.PI / 2);
    highlightInst = new THREE.InstancedMesh(hlGeom, highlightMat, totalSquares);
    highlightInst.renderOrder = 2;
    highlightInst.count = 0;
    highlightInst.visible = false;
    highlightsGroup.add(highlightInst);

    hoverRing.scale.setScalar(sq);
    positionVRSlate();
    markShadowDirty();
  }

  function updateVRSlate(snapshot) {
    const { size, height = size } = snapshot.position;
    const recent = snapshot.history.slice(-2);
    const layoutLabel = VR_LAYOUT_CATALOG[activeVRLayoutIdx]?.label || `${size}×${height}`;
    const activeSkill = snapshot.opponent === "white" ? snapshot.whiteSkill : snapshot.blackSkill;
    const sig = [
      size, height, layoutLabel, snapshot.opponent, activeSkill, snapshot.model, snapshot.enginesPaused,
      calibration.mode, calibration.tableHeight.toFixed(2), calibration.boardScale.toFixed(2), calibration.slateDock,
      snapshot.status.headline, snapshot.status.detail, snapshot.evalDisplay.whiteShare.toFixed(1),
      snapshot.evalDisplay.leader || "", snapshot.evalDisplay.label,
      snapshot.history.length, recent.map(r => r.notation).join("|")
    ].join("~");
    if (sig === lastSlateSig) return;
    lastSlateSig = sig;

    const ctx = slateCtx;
    ctx.fillStyle = "#0b1118";
    ctx.fillRect(0, 0, 640, 360);
    ctx.strokeStyle = "#6ea8fe";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 632, 352);

    ctx.fillStyle = "#ffd166";
    ctx.font = "800 32px system-ui, sans-serif";
    ctx.fillText(`FAIRY CHESS VR  ·  ${layoutLabel}`, 24, 44);

    ctx.fillStyle = "#bdd0e6";
    ctx.font = "600 21px system-ui, sans-serif";
    const modeLabel = snapshot.opponent === "black" ? "vs Black AI"
      : snapshot.opponent === "white" ? "vs White AI"
      : snapshot.opponent === "none" ? "2-Player"
      : (snapshot.enginesPaused ? "AI vs AI (Paused)" : "AI vs AI");
    ctx.fillText(`${size}×${height} | ${modeLabel} | AI: ${activeSkill}/${snapshot.model}`, 24, 78);
    ctx.fillText(`${calibration.mode.toUpperCase()} ${(calibration.tableHeight * 100).toFixed(0)}cm | Scale ${calibration.boardScale.toFixed(2)}× | Dock: ${calibration.slateDock.toUpperCase()}`, 24, 108);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 34px system-ui, sans-serif";
    ctx.fillText(snapshot.status.headline, 24, 154);

    ctx.fillStyle = "#d2e0ef";
    ctx.font = "500 21px system-ui, sans-serif";
    ctx.fillText(snapshot.status.detail.slice(0, 48), 24, 188);

    // High-contrast Eval bar
    const share = Math.max(0, Math.min(100, snapshot.evalDisplay.whiteShare));
    ctx.fillStyle = "#1c2530";
    ctx.fillRect(24, 210, 592, 34);
    ctx.fillStyle = "#fbf3e0";
    ctx.fillRect(24, 210, 592 * (share / 100), 34);
    ctx.strokeStyle = "#9cb6d6";
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 210, 592, 34);
    ctx.fillStyle = share > 48 ? "#101720" : "#ffffff";
    ctx.font = "800 22px system-ui, sans-serif";
    const evalTxt = `Eval: ${snapshot.evalDisplay.leader ? snapshot.evalDisplay.leader[0].toUpperCase() + "+" : ""}${snapshot.evalDisplay.label}`;
    ctx.fillText(evalTxt, 36, 235);

    // Recent moves
    ctx.fillStyle = "#9db7d4";
    ctx.font = "700 20px system-ui, sans-serif";
    ctx.fillText("Recent:", 24, 280);
    ctx.fillStyle = "#f2f7fc";
    ctx.font = "600 21px system-ui, sans-serif";
    if (!recent.length) {
      ctx.fillText("(No moves yet)", 110, 280);
    } else {
      recent.forEach((h, i) => ctx.fillText(`${snapshot.history.length - recent.length + i + 1}. ${h.notation}`, 110, 280 + i * 32));
    }
    slateTex.needsUpdate = true;
  }

  function rebuildVRPromotionPicker(snapshot) {
    while (vrPromotionGroup.children.length) {
      const child = vrPromotionGroup.children[0];
      vrPromotionGroup.remove(child);
      child.geometry?.dispose();
      child.material?.map?.dispose();
      child.material?.dispose();
    }
    vrPromoButtons = [];
    if (!snapshot.pendingPromotionMoves || !activeXRSession) return;
    const moves = snapshot.pendingPromotionMoves;
    boardGroup.updateMatrixWorld(true);
    tableRig.updateMatrixWorld(true);
    const anchorWorld = boardGroup.localToWorld(squareCenterLocal(moves[0].to));
    const anchorRig = tableRig.worldToLocal(anchorWorld.clone());

    const maxPerRow = 4;
    const btnW = 0.118;
    const btnH = 0.064;
    const stepX = 0.130;
    const stepY = 0.076;
    const rowCount = Math.ceil(moves.length / maxPerRow);
    const viewerWorld = activeXRSession && lastHeadWorldPos.lengthSq() > 0.01
      ? lastHeadWorldPos
      : camera.position;

    moves.forEach((move, idx) => {
      const type = move.promotion || "pawn";
      const def = snapshot.position.pieces[type];
      const mark = type === "pawn" ? "KEEP" : (def?.mark || type.slice(0, 2).toUpperCase());
      const sub = type === "pawn" ? "Pawn" : (def?.name || type).slice(0, 10);
      const btn = makeButtonMesh(mark, btnW, btnH, "#241c0d", "#ffffff", "#ffd166", sub);

      const row = Math.floor(idx / maxPerRow);
      const col = idx % maxPerRow;
      const colsInRow = Math.min(maxPerRow, moves.length - row * maxPerRow);
      const rowHalfSpan = ((colsInRow - 1) * stepX + btnW) * 0.5;
      // Keep right edge strictly clear of vrSlateGroup (left edge ~0.39 m) and left edge within tabletop
      const minCenterX = -0.46 + rowHalfSpan;
      const maxCenterX = 0.34 - rowHalfSpan;
      const centerX = Math.max(minCenterX, Math.min(maxCenterX, anchorRig.x));
      const x = centerX + (col - (colsInRow - 1) / 2) * stepX;
      const y = anchorRig.y + 0.16 + (rowCount - 1 - row) * stepY;
      const z = Math.max(-0.42, Math.min(0.36, anchorRig.z));

      btn.position.set(x, y, z);
      btn.userData = { vrPromotionMove: move };
      vrPromotionGroup.add(btn);
      btn.updateMatrixWorld(true);
      btn.lookAt(viewerWorld);
      btn.updateMatrixWorld(true);
      vrPromoButtons.push(btn);
    });
  }

  function setPiecePosition(entry, x, y, z) {
    if (!entry) return;
    entry.mesh.position.set(x, y, z);
    if (entry.instances) {
      _instDummy.position.set(x, y, z);
      _instDummy.rotation.set(0, entry.rotY, 0);
      _instDummy.scale.setScalar(entry.scale);
      _instDummy.updateMatrix();
      for (const inst of entry.instances) {
        inst.setMatrixAt(entry.instIdx, _instDummy.matrix);
        inst.instanceMatrix.needsUpdate = true;
      }
    }
  }

  function syncSnapshot(snapshot) {
    lastSnapshot = snapshot;
    const { position, selected, targets, lastMove, status, captured } = snapshot;
    const height = position.height ?? position.size;
    if (builtBoardKey !== `${position.size}x${height}`) {
      rebuildBoardGeometry(position.size, height);
    }

    // Diff board pieces & batch identical built-in pieces across the board with InstancedMesh per (type, side, slot)
    const piecesSig = `${builtBoardKey}|` + position.board.map(p => (p && p.anchor === undefined ? `${p.side[0]}${p.type}${p.hp ?? ""}` : "")).join(",");
    if (piecesSig !== lastPiecesSig) {
      lastPiecesSig = piecesSig;
      while (piecesGroup.children.length) piecesGroup.remove(piecesGroup.children[0]);
      pieceEntries.clear();
      const pieceScale = boardMetrics.sq * 0.94;
      const builtinGroups = new Map();

      position.board.forEach((piece, index) => {
        if (!piece || piece.anchor !== undefined) return;
        const pos = squareCenterLocal(index);
        const isMega = piece.type === "megaKnight";
        if (isMega) {
          pos.x += boardMetrics.sq * 0.5;
          pos.z += boardMetrics.sq * 0.5;
        }
        const scale = isMega ? boardMetrics.sq * 1.88 : pieceScale;
        const rotY = piece.side === "white" ? Math.PI / 2 : -Math.PI / 2;

        if (instancedPieceBatchingEnabled && isBuiltinPieceType(piece.type)) {
          const key = `${piece.type}|${piece.side}`;
          if (!builtinGroups.has(key)) builtinGroups.set(key, { type: piece.type, side: piece.side, items: [] });
          builtinGroups.get(key).items.push({ index, piece, pos, scale, rotY });
        } else {
          const def = position.pieces[piece.type] || { mark: "?", name: piece.type };
          const mesh = createPieceMesh(piece.type, piece.side, def);
          mesh.scale.setScalar(scale);
          mesh.position.copy(pos);
          mesh.userData = { squareIndex: index, piece };
          piecesGroup.add(mesh);
          pieceEntries.set(index, { mesh, piece, restPos: pos.clone(), scale, rotY, instances: null, instIdx: -1 });
        }
      });

      for (const { type, side, items } of builtinGroups.values()) {
        const tpl = getBuiltinPieceTemplate(type);
        const matMap = getPieceMaterialMap(side);
        const instMeshes = [];
        for (const { slot, geom } of tpl.slots) {
          const inst = new THREE.InstancedMesh(geom, matMap[slot], items.length);
          inst.castShadow = slot !== "felt";
          inst.receiveShadow = false;
          inst.frustumCulled = false;
          items.forEach((item, i) => {
            _instDummy.position.copy(item.pos);
            _instDummy.rotation.set(0, item.rotY, 0);
            _instDummy.scale.setScalar(item.scale);
            _instDummy.updateMatrix();
            inst.setMatrixAt(i, _instDummy.matrix);
          });
          inst.instanceMatrix.needsUpdate = true;
          piecesGroup.add(inst);
          instMeshes.push(inst);
        }
        items.forEach((item, i) => {
          const proxy = { position: item.pos.clone() };
          pieceEntries.set(item.index, {
            mesh: proxy,
            piece: item.piece,
            restPos: item.pos.clone(),
            scale: item.scale,
            rotY: item.rotY,
            instances: instMeshes,
            instIdx: i
          });
        });
      }
      markShadowDirty();
    }

    // Diff captured trays beside the board
    const capSig = `${builtBoardKey}|${(captured.white || []).join(",")}|${(captured.black || []).join(",")}`;
    if (capSig !== lastCapturedSig) {
      lastCapturedSig = capSig;
      while (capturedGroup.children.length) capturedGroup.remove(capturedGroup.children[0]);
      const trayScale = Math.min(boardMetrics.sq * 0.62, 0.042);
      for (const side of ["white", "black"]) {
        const list = captured[side] || [];
        const xBase = side === "white" ? -(boardMetrics.widthM / 2 + 0.09) : (boardMetrics.widthM / 2 + 0.09);
        list.slice(-16).forEach((type, i) => {
          const m = createPieceMesh(type, side, position.pieces[type]);
          const row = i % 8;
          const col = Math.floor(i / 8);
          m.scale.setScalar(trayScale);
          m.position.set(xBase + (side === "white" ? -col : col) * 0.048, boardMetrics.surfaceY - 0.01, (row - 3.5) * 0.056);
          capturedGroup.add(m);
        });
      }
      markShadowDirty();
    }

    // Update batched highlight InstancedMesh (0-1 draw call)
    const targetMap = new Map(targets.map(m => [gameController.getMoveTargetIndex(m), m]));
    let hlCount = 0;
    const total = position.size * height;
    for (let i = 0; i < total; i++) {
      let colorHex = null;
      if (i === status.checkSquare) colorHex = 0xff3358;
      else if (i === selected) colorHex = 0xffd166;
      else if (targetMap.has(i)) {
        const mv = targetMap.get(i);
        const hasPiece = Boolean(position.board[i]);
        if (mv.castle || mv.pass || mv.captureAt !== undefined) colorHex = 0xc084fc;
        else if (hasPiece) colorHex = 0xff5a5f;
        else colorHex = 0x2de3a0;
      } else if (lastMove && (i === lastMove.from || i === lastMove.to)) {
        colorHex = 0xf4a261;
      }
      if (colorHex !== null) {
        const pos = squareCenterLocal(i);
        _instDummy.position.set(pos.x, boardMetrics.surfaceY + 0.003, pos.z);
        _instDummy.rotation.set(0, 0, 0);
        _instDummy.scale.set(1, 1, 1);
        _instDummy.updateMatrix();
        highlightInst.setMatrixAt(hlCount, _instDummy.matrix);
        _instColor.setHex(colorHex);
        highlightInst.setColorAt(hlCount, _instColor);
        hlCount++;
      }
    }
    highlightInst.count = hlCount;
    highlightInst.visible = hlCount > 0;
    if (hlCount > 0) {
      highlightInst.instanceMatrix.needsUpdate = true;
      if (highlightInst.instanceColor) highlightInst.instanceColor.needsUpdate = true;
    }

    updateVRSlate(snapshot);
    rebuildVRPromotionPicker(snapshot);
  }

  function applyCalibration() {
    tableRig.position.set(0, calibration.tableHeight, -calibration.tableDistance);
    boardGroup.scale.setScalar(calibration.boardScale);
    boardGroup.rotation.y = calibration.flipped ? Math.PI : 0;
    controls.target.set(0, calibration.tableHeight + 0.02, -calibration.tableDistance);
    controls.update();
    positionVRSlate();
    saveCalibration(calibration);
    markShadowDirty();
    if (lastSnapshot) {
      updateVRSlate(lastSnapshot);
      rebuildVRPromotionPicker(lastSnapshot);
    }
    callbacks.onCalibrationChange?.({ ...calibration });
  }

  function setCalibration(patch) {
    Object.assign(calibration, patch);
    calibration.tableHeight = Math.max(0.50, Math.min(1.30, Number(calibration.tableHeight) || 0.74));
    calibration.tableDistance = Math.max(0.30, Math.min(1.00, Number(calibration.tableDistance) || 0.56));
    calibration.boardScale = Math.max(0.65, Math.min(1.45, Number(calibration.boardScale) || 1.0));
    applyCalibration();
  }

  function setCameraPreset(preset) {
    const t = new THREE.Vector3(0, calibration.tableHeight + 0.02, -calibration.tableDistance);
    if (preset === "white") camera.position.set(0, t.y + 0.78, t.z + 0.88);
    else if (preset === "black") camera.position.set(0, t.y + 0.78, t.z - 0.88);
    else if (preset === "top") camera.position.set(0, t.y + 1.18, t.z + 0.08);
    else camera.position.set(0.76, t.y + 0.74, t.z + 0.76);
    controls.target.copy(t);
    controls.update();
  }

  function autoCalibrateFromHeadset() {
    const xrCam = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
    const worldPos = new THREE.Vector3();
    xrCam.getWorldPosition(worldPos);
    const headY = worldPos.y > 0.6 ? worldPos.y : 1.22;
    const nextHeight = Math.max(0.55, Math.min(1.25, headY - 0.46));
    setCalibration({ mode: headY > 1.42 ? "standing" : "seated", tableHeight: Number(nextHeight.toFixed(2)) });
  }

  function applyVRLayoutByIndex(idx) {
    activeVRLayoutIdx = ((idx % VR_LAYOUT_CATALOG.length) + VR_LAYOUT_CATALOG.length) % VR_LAYOUT_CATALOG.length;
    const item = VR_LAYOUT_CATALOG[activeVRLayoutIdx];
    if (item.id === "vanguard-duel") {
      gameController.loadVanguardShowcase(true);
    } else {
      const w = item.id === "fairy960" ? 10 : undefined;
      gameController.loadLayout(item.id, w, w, true);
    }
  }

  function handleVRAction(actionId) {
    if (actionId === "undo") gameController.undo();
    else if (actionId === "restart") gameController.restart();
    else if (actionId === "layoutPrev") applyVRLayoutByIndex(activeVRLayoutIdx - 1);
    else if (actionId === "layoutNext") applyVRLayoutByIndex(activeVRLayoutIdx + 1);
    else if (actionId === "mode") {
      const order = ["black", "none", "white", "both"];
      const cur = gameController.getSnapshot().opponent;
      const next = order[(order.indexOf(cur) + 1) % order.length];
      gameController.setOpponent(next);
    }
    else if (actionId === "skill") {
      const skills = ["beginner", "quick", "club", "strong", "deep"];
      const snap = gameController.getSnapshot();
      const cur = snap.opponent === "white" ? snap.whiteSkill : snap.blackSkill;
      const next = skills[(skills.indexOf(cur) + 1) % skills.length];
      gameController.setSkill("white", next);
      gameController.setSkill("black", next);
    }
    else if (actionId === "model") {
      const snap = gameController.getSnapshot();
      if (snap.trainedAvailable) gameController.setModel(snap.model === "trained" ? "original" : "trained");
    }
    else if (actionId === "pause") gameController.togglePause();
    else if (actionId === "flip") setCalibration({ flipped: !calibration.flipped });
    else if (actionId === "seated") setCalibration({ mode: "seated", tableHeight: 0.74, tableDistance: 0.54 });
    else if (actionId === "standing") setCalibration({ mode: "standing", tableHeight: 0.98, tableDistance: 0.56 });
    else if (actionId === "auto") autoCalibrateFromHeadset();
    else if (actionId === "hup") setCalibration({ mode: "custom", tableHeight: Number((calibration.tableHeight + 0.04).toFixed(2)) });
    else if (actionId === "hdown") setCalibration({ mode: "custom", tableHeight: Number((calibration.tableHeight - 0.04).toFixed(2)) });
    else if (actionId === "sup") setCalibration({ boardScale: Number((calibration.boardScale + 0.10).toFixed(2)) });
    else if (actionId === "sdown") setCalibration({ boardScale: Number((calibration.boardScale - 0.10).toFixed(2)) });
    else if (actionId === "dock") setCalibration({ slateDock: calibration.slateDock === "side" ? "above" : "side" });
    else if (actionId === "vgduel") {
      activeVRLayoutIdx = VR_LAYOUT_CATALOG.findIndex(x => x.id === "vanguard-duel");
      gameController.loadVanguardShowcase(true);
    }
    else if (actionId === "exitvr") exitVR();
  }

  // --- Desktop Pointer Pick-and-Place & Click-to-Move ---
  function raycastBoardFromClient(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    if (!boardPlaneMesh) return null;
    const hits = raycaster.intersectObject(boardPlaneMesh, false);
    if (!hits.length) return null;
    const localPt = boardGroup.worldToLocal(hits[0].point.clone());
    return { localPt, index: localPointToIndex(localPt) };
  }

  renderer.domElement.addEventListener("pointerdown", ev => {
    if (ev.button !== 0 || activeXRSession) return;
    const hit = raycastBoardFromClient(ev.clientX, ev.clientY);
    if (!hit || hit.index === null) return;
    const snap = gameController.getSnapshot();
    if (snap.isSetup) {
      gameController.selectSquare(hit.index);
      return;
    }
    // If clicking a legal target of already-selected piece, move immediately
    if (snap.selected !== null && snap.targets.some(m => gameController.getMoveTargetIndex(m) === hit.index)) {
      gameController.selectSquare(hit.index);
      return;
    }
    const picked = gameController.beginPick(hit.index);
    if (picked) {
      const entry = pieceEntries.get(picked.fromIndex);
      if (entry) {
        controls.enabled = false;
        dragState = {
          source: "desktop",
          fromIndex: picked.fromIndex,
          entry,
          mesh: entry.mesh,
          startX: ev.clientX,
          startY: ev.clientY,
          moved: false,
          hoverIndex: picked.fromIndex
        };
        setPiecePosition(entry, entry.restPos.x, boardMetrics.surfaceY + 0.065, entry.restPos.z);
        markShadowDirty();
      }
    } else {
      gameController.selectSquare(hit.index);
    }
  });

  window.addEventListener("pointermove", ev => {
    if (!dragState || dragState.source !== "desktop") return;
    const hit = raycastBoardFromClient(ev.clientX, ev.clientY);
    if (Math.hypot(ev.clientX - dragState.startX, ev.clientY - dragState.startY) > 5) {
      dragState.moved = true;
    }
    if (hit) {
      setPiecePosition(dragState.entry, hit.localPt.x, boardMetrics.surfaceY + 0.075, hit.localPt.z);
      dragState.hoverIndex = hit.index;
      markShadowDirty();
      if (hit.index !== null) {
        const c = squareCenterLocal(hit.index);
        hoverRing.position.set(c.x, boardMetrics.surfaceY + 0.004, c.z);
        hoverRing.visible = true;
      } else hoverRing.visible = false;
    }
  });

  window.addEventListener("pointerup", () => {
    if (!dragState || dragState.source !== "desktop") return;
    const { fromIndex, hoverIndex, moved, entry } = dragState;
    dragState = null;
    hoverRing.visible = false;
    controls.enabled = true;
    if (!moved) {
      if (entry) setPiecePosition(entry, entry.restPos.x, entry.restPos.y, entry.restPos.z);
      markShadowDirty();
      return;
    } // keep selected for click-to-move
    gameController.dropPick(fromIndex, hoverIndex);
    markShadowDirty();
  });

  // --- Native WebXR Controllers & Hand Tracking ---
  const xrControllers = [];
  const xrHands = [];
  const tempMatrix = new THREE.Matrix4();

  function setRayFromObject(obj) {
    tempMatrix.identity().extractRotation(obj.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(obj.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
  }

  function raycastBoardFromRay() {
    if (!boardPlaneMesh) return null;
    const hits = raycaster.intersectObject(boardPlaneMesh, false);
    if (!hits.length) return null;
    const localPt = boardGroup.worldToLocal(hits[0].point.clone());
    return { localPt, index: localPointToIndex(localPt) };
  }

  function activateRaySelectStart(sourceId, controllerObj = null, directBoardIndex = null) {
    // 1. Check floating 3D VR promotion buttons
    if (vrPromoButtons.length) {
      const pHits = raycaster.intersectObjects(vrPromoButtons, false);
      if (pHits.length) {
        const move = pHits[0].object.userData.vrPromotionMove;
        gameController.choosePromotion(move);
        return { kind: "promotion", promotion: move.promotion || "pawn", sourceId };
      }
    }
    // 2. Check 3D VR side slate buttons
    const bHits = raycaster.intersectObjects(vrButtons, false);
    if (bHits.length) {
      const action = bHits[0].object.userData.vrAction;
      handleVRAction(action);
      return { kind: "slate", action, sourceId };
    }
    // 3. Check board pick or click (prefer direct proximity square for close bare-hand pinch, else raycast)
    const hit = directBoardIndex !== null
      ? { index: directBoardIndex, localPt: squareCenterLocal(directBoardIndex) }
      : raycastBoardFromRay();
    if (!hit || hit.index === null) return { kind: "miss", sourceId };
    const snap = gameController.getSnapshot();
    if (snap.selected !== null && snap.targets.some(m => gameController.getMoveTargetIndex(m) === hit.index)) {
      const res = gameController.selectSquare(hit.index);
      return { kind: "board-click-move", result: res, sourceId };
    }
    const picked = gameController.beginPick(hit.index);
    if (picked) {
      const entry = pieceEntries.get(picked.fromIndex);
      if (entry) {
        dragState = {
          source: sourceId,
          controllerObj,
          fromIndex: picked.fromIndex,
          entry,
          mesh: entry.mesh,
          hoverIndex: picked.fromIndex
        };
        setPiecePosition(entry, entry.restPos.x, boardMetrics.surfaceY + 0.08, entry.restPos.z);
        markShadowDirty();
        return { kind: "board-pick", fromIndex: picked.fromIndex, sourceId };
      }
    }
    const res = gameController.selectSquare(hit.index);
    return { kind: "board-select", result: res, sourceId };
  }

  function onXRSelectStart(sourceId, controllerObj) {
    setRayFromObject(controllerObj);
    return activateRaySelectStart(sourceId, controllerObj, null);
  }

  function onXRSelectEnd(sourceId) {
    if (!dragState || dragState.source !== sourceId) return { kind: "idle", sourceId };
    const { fromIndex, hoverIndex } = dragState;
    dragState = null;
    hoverRing.visible = false;
    const result = gameController.dropPick(fromIndex, hoverIndex);
    markShadowDirty();
    return { kind: "board-drop", fromIndex, hoverIndex, result, sourceId };
  }

  const handRayVisuals = [];
  for (let i = 0; i < 2; i++) {
    const ctrl = renderer.xr.getController(i);
    const laser = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1.6)]),
      new THREE.LineBasicMaterial({ color: 0x6ea8fe, transparent: true, opacity: 0.85 })
    );
    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd166 })
    );
    ctrl.add(laser, tip);
    const sourceId = `xr${i}`;
    ctrl.addEventListener("selectstart", () => onXRSelectStart(sourceId, ctrl));
    ctrl.addEventListener("selectend", () => onXRSelectEnd(sourceId));
    ctrl.addEventListener("squeezestart", () => onXRSelectStart(sourceId, ctrl));
    ctrl.addEventListener("squeezeend", () => onXRSelectEnd(sourceId));
    scene.add(ctrl);
    xrControllers.push(ctrl);

    const hand = renderer.xr.getHand(i);
    hand.userData = { pinching: false, sourceId: `hand${i}`, lastHit: null };
    scene.add(hand);
    xrHands.push(hand);

    const rayGeom = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]);
    const rayLine = new THREE.Line(
      rayGeom,
      new THREE.LineBasicMaterial({ color: 0x38d39f, transparent: true, opacity: 0.8 })
    );
    rayLine.visible = false;
    scene.add(rayLine);
    handRayVisuals.push(rayLine);
  }

  // Preallocated scratch vectors to avoid per-frame GC allocations in the XR loop
  const _vThumb = new THREE.Vector3();
  const _vIndex = new THREE.Vector3();
  const _vOrigin = new THREE.Vector3();
  const _vWrist = new THREE.Vector3();
  const _vHead = new THREE.Vector3();
  const _vDir = new THREE.Vector3();
  const _vEnd = new THREE.Vector3();
  const _vLocal = new THREE.Vector3();
  const _handRayResult = { origin: _vOrigin, dir: _vDir, dist: 0 };

  function setHoveredVRButton(btn) {
    if (hoveredVRButton === btn) return;
    if (hoveredVRButton) {
      hoveredVRButton.scale.setScalar(1.0);
      hoveredVRButton.material?.color?.setHex(0xffffff);
    }
    hoveredVRButton = btn || null;
    if (hoveredVRButton) {
      hoveredVRButton.scale.setScalar(1.07);
      hoveredVRButton.material?.color?.setHex(0xfff0b3);
    }
  }

  function computeHandPinchRay(hand) {
    const thumb = hand.joints?.["thumb-tip"];
    const index = hand.joints?.["index-finger-tip"];
    if (!thumb || !index || !thumb.visible || !index.visible) return null;
    thumb.getWorldPosition(_vThumb);
    index.getWorldPosition(_vIndex);
    const dist = _vThumb.distanceTo(_vIndex);
    _vOrigin.copy(_vThumb).lerp(_vIndex, 0.5);
    const wrist = hand.joints?.["wrist"] || hand.joints?.["index-finger-metacarpal"];
    if (wrist && wrist.visible) {
      wrist.getWorldPosition(_vWrist);
      _vDir.subVectors(_vIndex, _vWrist);
    } else {
      (renderer.xr.isPresenting ? renderer.xr.getCamera() : camera).getWorldPosition(_vHead);
      _vDir.subVectors(_vOrigin, _vHead);
    }
    if (_vDir.lengthSq() < 1e-6) _vDir.set(0, 0, -1);
    else _vDir.normalize();
    _handRayResult.dist = dist;
    return _handRayResult;
  }

  function updateXRDragAndHands() {
    let nextHoverBtn = null;
    // Update controller ray drag & UI hover feedback
    if (dragState && dragState.source.startsWith("xr") && dragState.controllerObj) {
      setRayFromObject(dragState.controllerObj);
      const hit = raycastBoardFromRay();
      if (hit) {
        setPiecePosition(dragState.entry, hit.localPt.x, boardMetrics.surfaceY + 0.085, hit.localPt.z);
        dragState.hoverIndex = hit.index;
        markShadowDirty();
        if (hit.index !== null) {
          const c = squareCenterLocal(hit.index);
          hoverRing.position.set(c.x, boardMetrics.surfaceY + 0.004, c.z);
          hoverRing.visible = true;
        } else hoverRing.visible = false;
      }
    } else {
      for (const ctrl of xrControllers) {
        if (!ctrl.visible) continue;
        setRayFromObject(ctrl);
        if (vrPromoButtons.length) {
          const pHits = raycaster.intersectObjects(vrPromoButtons, false);
          if (pHits.length) { nextHoverBtn = pHits[0].object; break; }
        }
        const bHits = raycaster.intersectObjects(vrButtons, false);
        if (bHits.length) { nextHoverBtn = bHits[0].object; break; }
      }
    }
    // Bare-hand WebXR pinch-ray interaction (board pick-and-place + 3D side slate + floating promotion picker)
    xrHands.forEach((hand, i) => {
      const rayInfo = computeHandPinchRay(hand);
      const rayLine = handRayVisuals[i];
      if (!rayInfo) {
        recoverLostHand(hand, i);
        return;
      }
      const { origin, dir, dist } = rayInfo;
      _vEnd.copy(origin).addScaledVector(dir, 1.4);
      const posAttr = rayLine.geometry.attributes.position;
      posAttr.setXYZ(0, origin.x, origin.y, origin.z);
      posAttr.setXYZ(1, _vEnd.x, _vEnd.y, _vEnd.z);
      posAttr.needsUpdate = true;
      rayLine.visible = true;

      raycaster.ray.origin.copy(origin);
      raycaster.ray.direction.copy(dir);

      if (!nextHoverBtn) {
        if (vrPromoButtons.length) {
          const pHits = raycaster.intersectObjects(vrPromoButtons, false);
          if (pHits.length) nextHoverBtn = pHits[0].object;
        }
        if (!nextHoverBtn) {
          const bHits = raycaster.intersectObjects(vrButtons, false);
          if (bHits.length) nextHoverBtn = bHits[0].object;
        }
      }

      _vLocal.copy(origin);
      boardGroup.worldToLocal(_vLocal);
      const closeToBoard = Math.abs(_vLocal.y - boardMetrics.surfaceY) < 0.14;
      const directSq = closeToBoard ? localPointToIndex(_vLocal) : null;

      if (!hand.userData.pinching && dist < 0.024) {
        hand.userData.pinching = true;
        hand.userData.lastHit = activateRaySelectStart(hand.userData.sourceId, null, directSq);
      } else if (hand.userData.pinching && dist < 0.036 && dragState?.source === hand.userData.sourceId) {
        const hit = directSq !== null ? { localPt: _vLocal, index: directSq } : raycastBoardFromRay();
        if (hit) {
          setPiecePosition(
            dragState.entry,
            hit.localPt.x,
            closeToBoard ? Math.max(boardMetrics.surfaceY + 0.04, _vLocal.y) : boardMetrics.surfaceY + 0.085,
            hit.localPt.z
          );
          dragState.hoverIndex = hit.index;
          markShadowDirty();
          if (hit.index !== null) {
            const c = squareCenterLocal(hit.index);
            hoverRing.position.set(c.x, boardMetrics.surfaceY + 0.004, c.z);
            hoverRing.visible = true;
          } else hoverRing.visible = false;
        }
      } else if (hand.userData.pinching && dist >= 0.036) {
        hand.userData.pinching = false;
        if (dragState?.source === hand.userData.sourceId) {
          hand.userData.lastHit = onXRSelectEnd(hand.userData.sourceId);
        }
      }
    });
    setHoveredVRButton(nextHoverBtn);
  }

  async function checkXRSupport() {
    if (navigator.xr && typeof navigator.xr.isSessionSupported === "function") {
      try {
        xrSupported = await navigator.xr.isSessionSupported("immersive-vr");
      } catch {
        xrSupported = false;
      }
    } else {
      xrSupported = false;
    }
    callbacks.onXRStateChange?.({ supported: xrSupported, active: Boolean(activeXRSession) });
    return xrSupported;
  }

  async function enterVR() {
    if (!navigator.xr) throw new Error("WebXR not available in this browser.");
    if (activeXRSession) return activeXRSession;
    const preProfile = qualityState.requestedProfile === "auto" ? detectDefaultXRProfile() : qualityState.requestedProfile;
    const q3Tier = lastQuest3Tier in QUEST3_TIERS ? lastQuest3Tier : "balanced";
    const initialScale = preProfile === "quest2"
      ? QUEST2_FB_SCALE
      : (preProfile === "quest3" ? QUEST3_TIERS[q3Tier].fbScale : 1.0);
    const initialFoveation = preProfile === "quest2"
      ? QUEST2_FOVEATION
      : (preProfile === "quest3" ? QUEST3_TIERS[q3Tier].foveation : 0.0);

    // Apply exact session-start framebuffer scale & foveation BEFORE setSession constructs XRWebGLLayer
    renderer.xr.setReferenceSpaceType?.("local-floor");
    renderer.xr.setFramebufferScaleFactor?.(initialScale);
    renderer.xr.setFoveation?.(initialFoveation);

    const session = await navigator.xr.requestSession("immersive-vr", {
      optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking"]
    });
    await renderer.xr.setSession(session);
    activeXRSession = session;
    sessionLockedFramebufferScale = initialScale;
    adaptiveFramesSinceCheck = 0;
    resetPerfMetrics();

    qualityState.appliedTargetHz = null;
    if (typeof session.updateTargetFrameRate === "function" && session.supportedFrameRates?.length) {
      try {
        const rates = Array.from(session.supportedFrameRates);
        const desiredHz = preProfile === "quest2" ? 72 : 90;
        const bestHz = rates.includes(desiredHz) ? desiredHz : (rates.includes(72) ? 72 : rates[0]);
        await session.updateTargetFrameRate(bestHz);
        qualityState.appliedTargetHz = bestHz;
      } catch {}
    }

    session.addEventListener("end", () => {
      xrHands.forEach((h, idx) => recoverLostHand(h, idx));
      activeXRSession = null;
      sessionLockedFramebufferScale = null;
      qualityState.appliedTargetHz = null;
      dragState = null;
      hoverRing.visible = false;
      setHoveredVRButton(null);
      applyQualityProfile(qualityState.requestedProfile);
      callbacks.onXRStateChange?.({ supported: xrSupported, active: false });
      if (lastSnapshot) rebuildVRPromotionPicker(lastSnapshot);
    });
    applyQualityProfile(qualityState.requestedProfile, preProfile === "quest3" ? q3Tier : null);
    callbacks.onXRStateChange?.({ supported: xrSupported, active: true });
    if (lastSnapshot) rebuildVRPromotionPicker(lastSnapshot);
    return session;
  }

  async function exitVR() {
    if (activeXRSession) await activeXRSession.end();
  }

  // Programmatic XR helpers exercising real Three.js raycasting, Touch controllers, and XRHand pinch-ray pipeline
  function getWorldTargetForSpec(spec) {
    scene.updateMatrixWorld(true);
    if (spec.kind === "slate") {
      const btn = vrButtons.find(b => b.userData.vrAction === spec.action);
      if (!btn) throw new Error(`Unknown VR slate button: ${spec.action}`);
      const pos = new THREE.Vector3();
      btn.getWorldPosition(pos);
      const normal = new THREE.Vector3(0, 0, 1).transformDirection(btn.matrixWorld).normalize();
      return { pos, origin: pos.clone().addScaledVector(normal, 0.35) };
    }
    if (spec.kind === "promotion") {
      const btn = vrPromoButtons.find(b => (b.userData.vrPromotionMove?.promotion || "pawn") === spec.promotion) || vrPromoButtons[0];
      if (!btn) throw new Error(`No floating VR promotion button available for ${spec.promotion}`);
      const pos = new THREE.Vector3();
      btn.getWorldPosition(pos);
      const normal = new THREE.Vector3(0, 0, 1).transformDirection(btn.matrixWorld).normalize();
      return { pos, origin: pos.clone().addScaledVector(normal, 0.30) };
    }
    if (spec.kind === "square") {
      const local = squareCenterLocal(spec.index);
      const pos = boardGroup.localToWorld(local.clone());
      return { pos, origin: pos.clone().add(new THREE.Vector3(0, 0.36, 0.24)) };
    }
    throw new Error(`Unsupported target spec: ${JSON.stringify(spec)}`);
  }

  function aimControllerAt(ctrl, origin, pos) {
    ctrl.position.copy(origin);
    tempMatrix.lookAt(origin, pos, new THREE.Vector3(0, 1, 0));
    ctrl.quaternion.setFromRotationMatrix(tempMatrix);
    ctrl.updateMatrix();
    ctrl.updateMatrixWorld(true);
  }

  function simulateTouchRayClick(spec) {
    if (!activeXRSession) throw new Error("No active immersive-vr session.");
    const { pos, origin } = getWorldTargetForSpec(spec);
    const ctrl = xrControllers[0];
    aimControllerAt(ctrl, origin, pos);
    const startRes = onXRSelectStart("xr0", ctrl);
    const endRes = onXRSelectEnd("xr0");
    return { startRes, endRes };
  }

  function setSyntheticHandPose(handIndex, origin, targetPos, pinchDist) {
    const hand = xrHands[handIndex];
    hand.joints ||= {};
    const ensureJoint = name => {
      if (!hand.joints[name]) {
        const j = new THREE.Object3D();
        j.visible = true;
        hand.add(j);
        hand.joints[name] = j;
      }
      hand.joints[name].visible = true;
      return hand.joints[name];
    };
    const dir = targetPos.clone().sub(origin).normalize();
    const side = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    const wrist = ensureJoint("wrist");
    const indexTip = ensureJoint("index-finger-tip");
    const thumbTip = ensureJoint("thumb-tip");
    wrist.position.copy(origin).addScaledVector(dir, -0.14);
    indexTip.position.copy(origin).addScaledVector(side, pinchDist * 0.5);
    thumbTip.position.copy(origin).addScaledVector(side, -pinchDist * 0.5);
    wrist.updateMatrix();
    indexTip.updateMatrix();
    thumbTip.updateMatrix();
    hand.updateMatrix();
    hand.updateMatrixWorld(true);
  }

  function clearSyntheticHand(handIndex) {
    const hand = xrHands[handIndex];
    if (hand.joints) {
      for (const j of Object.values(hand.joints)) j.visible = false;
    }
    hand.userData.pinching = false;
    handRayVisuals[handIndex].visible = false;
  }

  function simulateXRHandPinchAction(spec, handIndex = 0) {
    if (!activeXRSession) throw new Error("No active immersive-vr session.");
    const { pos, origin } = getWorldTargetForSpec(spec);
    // 1. Engage pinch (dist = 0.014 < 0.024)
    setSyntheticHandPose(handIndex, origin, pos, 0.014);
    updateXRDragAndHands();
    const hit = xrHands[handIndex].userData.lastHit;
    // 2. Release pinch (dist = 0.055 >= 0.036)
    setSyntheticHandPose(handIndex, origin, pos, 0.055);
    updateXRDragAndHands();
    clearSyntheticHand(handIndex);
    return hit;
  }

  function simulateXRHandPickAndPlace(fromIndex, toIndex, handIndex = 0) {
    if (!activeXRSession) throw new Error("No active immersive-vr session.");
    const fromTarget = getWorldTargetForSpec({ kind: "square", index: fromIndex });
    const toTarget = getWorldTargetForSpec({ kind: "square", index: toIndex });
    // 1. Pinch over source square
    setSyntheticHandPose(handIndex, fromTarget.origin, fromTarget.pos, 0.014);
    updateXRDragAndHands();
    const pickHit = xrHands[handIndex].userData.lastHit;
    // 2. Carry while pinched to destination square
    setSyntheticHandPose(handIndex, toTarget.origin, toTarget.pos, 0.018);
    updateXRDragAndHands();
    // 3. Release pinch over destination square
    setSyntheticHandPose(handIndex, toTarget.origin, toTarget.pos, 0.055);
    updateXRDragAndHands();
    const dropHit = xrHands[handIndex].userData.lastHit;
    clearSyntheticHand(handIndex);
    return { pickHit, dropHit };
  }

  function simulateXRPickAndPlace(fromIndex, toIndex) {
    if (!activeXRSession) throw new Error("No active immersive-vr session.");
    const fromTarget = getWorldTargetForSpec({ kind: "square", index: fromIndex });
    const toTarget = getWorldTargetForSpec({ kind: "square", index: toIndex });
    const ctrl = xrControllers[0];
    aimControllerAt(ctrl, fromTarget.origin, fromTarget.pos);
    const startRes = onXRSelectStart("xr0", ctrl);
    if (startRes.kind !== "board-pick") return { ok: false, reason: startRes.kind, startRes };
    aimControllerAt(ctrl, toTarget.origin, toTarget.pos);
    updateXRDragAndHands();
    const endRes = onXRSelectEnd("xr0");
    return { ok: endRes.result?.action === "moved" || endRes.result?.action === "promotion", result: endRes.result, startRes, endRes };
  }

  // Rolling lab frame-time telemetry (explicitly distinct from physical Quest hardware)
  const frameSamples = [];
  const renderWorkSamples = [];
  let lastFrameTs = null;

  function getPerfMetrics() {
    if (!frameSamples.length) {
      return {
        sampleCount: 0,
        pacedAvgFrameMs: 0,
        pacedP95FrameMs: 0,
        pacedCadenceHz: 0,
        targetQuestFrameRateHz: activeXRSession ? qualityState.targetHz : null,
        appliedTargetFrameRateHz: qualityState.appliedTargetHz,
        avgRenderWorkMs: 0,
        p95RenderWorkMs: 0,
        xrPresenting: Boolean(activeXRSession)
      };
    }
    const sorted = [...frameSamples].sort((a, b) => a - b);
    const sum = frameSamples.reduce((acc, v) => acc + v, 0);
    const avg = sum / frameSamples.length;
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
    const rSorted = [...renderWorkSamples].sort((a, b) => a - b);
    const rAvg = rSorted.length ? renderWorkSamples.reduce((a, v) => a + v, 0) / rSorted.length : 0;
    const rP95 = rSorted.length ? rSorted[Math.min(rSorted.length - 1, Math.floor(rSorted.length * 0.95))] : 0;
    return {
      sampleCount: frameSamples.length,
      pacedAvgFrameMs: Number(avg.toFixed(2)),
      pacedP95FrameMs: Number(p95.toFixed(2)),
      pacedCadenceHz: avg > 0 ? Number((1000 / avg).toFixed(1)) : 0,
      targetQuestFrameRateHz: activeXRSession ? qualityState.targetHz : null,
      appliedTargetFrameRateHz: qualityState.appliedTargetHz,
      avgRenderWorkMs: Number(rAvg.toFixed(3)),
      p95RenderWorkMs: Number(rP95.toFixed(3)),
      xrPresenting: Boolean(activeXRSession)
    };
  }

  function measureSyncRenderWork(iterations = 24) {
    const gl = renderer.getContext();
    renderer.render(scene, camera);
    gl?.finish?.();
    const samples = [];
    for (let i = 0; i < iterations; i++) {
      const t0 = performance.now();
      renderer.render(scene, camera);
      gl?.finish?.();
      samples.push(performance.now() - t0);
    }
    samples.sort((a, b) => a - b);
    const avg = samples.reduce((acc, v) => acc + v, 0) / Math.max(1, samples.length);
    const p50 = samples[Math.floor(samples.length * 0.5)] || 0;
    const p95 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))] || 0;
    return {
      iterations: samples.length,
      avgRenderWorkMs: Number(avg.toFixed(3)),
      p50RenderWorkMs: Number(p50.toFixed(3)),
      p95RenderWorkMs: Number(p95.toFixed(3)),
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      instancedPieceBatching: instancedPieceBatchingEnabled
    };
  }

  function setInstancedPieceBatching(enabled) {
    instancedPieceBatchingEnabled = Boolean(enabled);
    lastPiecesSig = "";
    if (lastSnapshot) syncSnapshot(lastSnapshot);
    return instancedPieceBatchingEnabled;
  }

  function resetPerfMetrics() {
    frameSamples.length = 0;
    renderWorkSamples.length = 0;
    lastFrameTs = null;
  }

  function simulateXRHandDropMidDrag(fromIndex, midIndex, handIndex = 0) {
    if (!activeXRSession) throw new Error("No active immersive-vr session.");
    const fromTarget = getWorldTargetForSpec({ kind: "square", index: fromIndex });
    const midTarget = getWorldTargetForSpec({ kind: "square", index: midIndex });
    setSyntheticHandPose(handIndex, fromTarget.origin, fromTarget.pos, 0.014);
    updateXRDragAndHands();
    const picked = xrHands[handIndex].userData.lastHit;
    setSyntheticHandPose(handIndex, midTarget.origin, midTarget.pos, 0.016);
    updateXRDragAndHands();
    const draggingBeforeDrop = Boolean(dragState && dragState.source === `hand${handIndex}`);
    // Simulate abrupt WebXR hand-tracking loss (joints hidden while pinched)
    const hand = xrHands[handIndex];
    if (hand.joints) {
      for (const j of Object.values(hand.joints)) j.visible = false;
    }
    updateXRDragAndHands();
    const entry = pieceEntries.get(fromIndex);
    const snappedBack = Boolean(entry && entry.mesh.position.distanceTo(entry.restPos) < 1e-4);
    return {
      picked,
      draggingBeforeDrop,
      draggingAfterDrop: Boolean(dragState),
      pinchingAfterDrop: Boolean(hand.userData.pinching),
      snappedBack,
      handDropRecoveries
    };
  }

  function getGPUInfo() {
    const gl = renderer.getContext();
    const ext = gl?.getExtension?.("WEBGL_debug_renderer_info");
    return {
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl?.getParameter?.(gl.RENDERER),
      vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl?.getParameter?.(gl.VENDOR)
    };
  }

  function getMemoryStats() {
    const jsMem = performance.memory ? {
      usedJSHeapMB: Number((performance.memory.usedJSHeapSize / 1048576).toFixed(2)),
      totalJSHeapMB: Number((performance.memory.totalJSHeapSize / 1048576).toFixed(2))
    } : null;
    return {
      jsHeap: jsMem,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures
    };
  }

  // Resize observer
  const onResize = () => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener("resize", onResize);

  applyCalibration();
  applyQualityProfile(calibration.qualityProfile || "auto");
  setCameraPreset("white");
  checkXRSupport();

  renderer.setAnimationLoop(() => {
    const now = performance.now();
    if (lastFrameTs !== null) {
      const dt = now - lastFrameTs;
      if (dt > 0 && dt < 2000) {
        frameSamples.push(dt);
        if (frameSamples.length > 90) frameSamples.shift();
      }
    }
    lastFrameTs = now;
    if (!renderer.xr.isPresenting) {
      controls.update();
      lastStereoEyeCount = 1;
    } else {
      updateXRDragAndHands();
    }
    const workStart = performance.now();
    renderer.render(scene, camera);
    const workMs = performance.now() - workStart;
    renderWorkSamples.push(workMs);
    if (renderWorkSamples.length > 90) renderWorkSamples.shift();
    if (renderer.xr.isPresenting) {
      const xrCam = renderer.xr.getCamera();
      lastStereoEyeCount = xrCam?.cameras?.length || 1;
      if (xrCam?.position) lastHeadWorldPos.copy(xrCam.position);
      adaptiveFramesSinceCheck++;
      if (qualityState.activeProfile === "quest3" && adaptiveFramesSinceCheck >= 45 && frameSamples.length >= 20) {
        adaptiveFramesSinceCheck = 0;
        evaluateAdaptiveQuality();
      }
    }
  });

  return {
    syncSnapshot,
    getCalibration: () => ({ ...calibration }),
    setCalibration,
    autoCalibrateFromHeadset,
    setCameraPreset,
    checkXRSupport,
    enterVR,
    exitVR,
    handleVRAction,
    setQualityProfile: (profile, tierOverride = null) => applyQualityProfile(profile, tierOverride),
    getQualityState: () => ({ ...qualityState }),
    evaluateAdaptiveQuality,
    measureSyncRenderWork,
    setInstancedPieceBatching,
    renderer,
    simulateXRPickAndPlace,
    simulateTouchRayClick,
    simulateXRHandPinchAction,
    simulateXRHandPickAndPlace,
    simulateXRHandDropMidDrag,
    getPerfMetrics,
    resetPerfMetrics,
    getGPUInfo,
    getMemoryStats,
    getStereoState: () => ({
      eyeCount: lastStereoEyeCount,
      headPose: {
        x: Number(lastHeadWorldPos.x.toFixed(3)),
        y: Number(lastHeadWorldPos.y.toFixed(3)),
        z: Number(lastHeadWorldPos.z.toFixed(3))
      },
      handDropRecoveries,
      dragging: Boolean(dragState)
    }),
    getRenderStats: () => ({
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      shadowAutoUpdate: renderer.shadowMap.autoUpdate,
      shadowMapWidth: keyLight.shadow.mapSize.width,
      shadowMapHeight: keyLight.shadow.mapSize.height
    }),
    getVRButtonIds: () => vrButtons.map(b => b.userData.vrAction),
    getVRLayoutCatalog: () => VR_LAYOUT_CATALOG.map(x => ({ ...x })),
    getSceneGeometryAudit: () => {
      scene.updateMatrixWorld(true);
      const boardBox = new THREE.Box3().setFromObject(boardGroup);
      const slateBox = new THREE.Box3().setFromObject(vrSlateGroup);
      const frameTopY = frameMesh ? frameMesh.position.y + 0.008 : null;
      const tileTopY = boardMetrics.surfaceY;
      const tileBottomY = boardMetrics.surfaceY - 0.006;
      return {
        cameraNear: camera.near,
        cameraFar: camera.far,
        frameTopY: Number(frameTopY.toFixed(4)),
        tileBottomY: Number(tileBottomY.toFixed(4)),
        tileTopY: Number(tileTopY.toFixed(4)),
        highlightY: Number((tileTopY + 0.003).toFixed(4)),
        highlightDepthWrite: highlightMat.depthWrite,
        highlightPolygonOffset: highlightMat.polygonOffset,
        hoverDepthWrite: hoverRing.material.depthWrite,
        slateDock: calibration.slateDock,
        slateIntersectsBoard: slateBox.intersectsBox(boardBox),
        slateMinYAboveBoardTopM: Number((slateBox.min.y - boardBox.max.y).toFixed(4)),
        slateMinYAboveTileSurfaceM: Number((slateBox.min.y - (tableRig.position.y + boardMetrics.surfaceY * calibration.boardScale)).toFixed(4)),
        slateMinXGapToBoardM: Number((slateBox.min.x - boardBox.max.x).toFixed(4))
      };
    },
    getVRPromotionButtonCount: () => vrPromoButtons.length,
    getVRPromotionLayout: () => {
      scene.updateMatrixWorld(true);
      const n = new THREE.Vector3();
      const p = new THREE.Vector3();
      return vrPromoButtons.map(b => {
        b.getWorldPosition(p);
        n.set(0, 0, 1).transformDirection(b.matrixWorld).normalize();
        return {
          promotion: b.userData.vrPromotionMove?.promotion || "pawn",
          worldX: Number(p.x.toFixed(3)),
          worldY: Number(p.y.toFixed(3)),
          worldZ: Number(p.z.toFixed(3)),
          normalZ: Number(n.z.toFixed(3))
        };
      });
    },
    getXRState: () => ({ supported: xrSupported, active: Boolean(activeXRSession) }),
    getBoardMetrics: () => ({ ...boardMetrics }),
    getPieceCount: () => pieceEntries.size
  };
}
