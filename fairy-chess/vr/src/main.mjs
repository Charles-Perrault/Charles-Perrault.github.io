import * as THREE from "three";
import { createGameController, LAYOUT_HINTS, FAIRY_LEGEND, squareName } from "./game-controller.mjs";
import { createVRTabletop } from "./vr-tabletop.mjs";
import { BUILTIN_PIECE_TYPES, createPieceMesh } from "./piece-factory.mjs";
import { renderPieceSprite, getSpriteCacheSize } from "./sprite-renderer.mjs";

const $ = id => document.getElementById(id);

let tabletop = null;
let controller = null;
let editingCustomType = null;
let viewMode = "3d"; // "3d" | "2d" | "gallery"

const PIECE_DESCRIPTIONS = Object.fromEntries([
  ["king", "Royal piece. Moves 1 square in any direction; castles."],
  ["queen", "Slides any distance orthogonally or diagonally."],
  ["rook", "Slides any distance orthogonally."],
  ["bishop", "Slides any distance diagonally."],
  ["knight", "Leaps in an L-shape (2×1)."],
  ["pawn", "Steps forward 1 (or 2 from home), captures diagonally."],
  ...FAIRY_LEGEND
]);

function render2DBoard(snapshot) {
  const boardEl = $("board-2d");
  const { position, selected, targets, lastMove, status } = snapshot;
  const height = position.height ?? position.size;
  const total = position.size * height;
  const flipped = Boolean(tabletop?.getCalibration().flipped);
  boardEl.style.setProperty("--cols", position.size);
  boardEl.style.setProperty("--rows", height);
  const targetMap = new Map(targets.map(m => [controller.getMoveTargetIndex(m), m]));
  const frag = document.createDocumentFragment();

  const selectedFootprint = new Set();
  if (selected !== null) {
    const sp = position.board[selected];
    if (sp?.type === "megaKnight") {
      for (const sq of snapshot.chess.megaFootprint(position, sp.anchor ?? selected)) selectedFootprint.add(sq);
    } else selectedFootprint.add(selected);
  }
  const lastFootprint = new Set();
  if (lastMove) {
    lastFootprint.add(lastMove.from);
    const lp = position.board[lastMove.to];
    if (lp?.type === "megaKnight") {
      for (const sq of snapshot.chess.megaFootprint(position, lp.anchor ?? lastMove.to)) lastFootprint.add(sq);
    } else lastFootprint.add(lastMove.to);
  }

  for (let slot = 0; slot < total; slot++) {
    const index = flipped ? (total - 1 - slot) : slot;
    const piece = position.board[index];
    const col = index % position.size;
    const row = Math.floor(index / position.size);
    const dispCol = slot % position.size;
    const dispRow = Math.floor(slot / position.size);
    const isDark = (height - row + col) % 2 === 1;
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = `sq2d ${isDark ? "dark" : "light"}`;
    cell.dataset.index = String(index);
    cell.dataset.square = squareName(index, position);
    if (selectedFootprint.has(index)) cell.classList.add("selected");
    if (index === status.checkSquare) cell.classList.add("check");
    if (lastFootprint.has(index)) cell.classList.add("last");
    if (targetMap.has(index)) {
      const mv = targetMap.get(index);
      if (mv.castle || mv.pass || mv.captureAt !== undefined) cell.classList.add("special");
      else if (piece) cell.classList.add("capture");
      else cell.classList.add("target");
    }
    if (piece) {
      const def = position.pieces[piece.type] || { mark: "?", name: piece.type };
      if (piece.type === "megaKnight") {
        cell.classList.add("mega-cell", `mega-${piece.side}`);
        const visualAnchor = flipped ? (piece.anchor ?? index) + position.size + 1 : (piece.anchor ?? index);
        if (index === visualAnchor) {
          const anchorPiece = position.board[piece.anchor ?? index];
          const img = document.createElement("img");
          img.className = "piece-sprite mega-sprite";
          img.src = renderPieceSprite(piece.type, piece.side, def);
          img.alt = `${piece.side} ${def.name}`;
          img.dataset.pieceType = piece.type;
          cell.append(img);
          const hp = document.createElement("span");
          hp.className = "mega-hp";
          hp.textContent = `${anchorPiece?.hp ?? 2}HP`;
          cell.append(hp);
        }
      } else {
        const img = document.createElement("img");
        img.className = "piece-sprite";
        img.src = renderPieceSprite(piece.type, piece.side, def);
        img.alt = `${piece.side} ${def.name}`;
        img.dataset.pieceType = piece.type;
        cell.append(img);
      }
    }
    if (dispCol === 0) {
      const r = document.createElement("span");
      r.className = "coord rank";
      r.textContent = String(height - row);
      cell.append(r);
    }
    if (dispRow === height - 1) {
      const f = document.createElement("span");
      f.className = "coord file";
      f.textContent = String.fromCharCode(97 + col);
      cell.append(f);
    }
    frag.append(cell);
  }
  boardEl.replaceChildren(frag);
}

function renderPieceGallery(snapshot) {
  const grid = $("gallery-grid");
  const pieces = snapshot.position.pieces;
  const orderedTypes = [
    ...BUILTIN_PIECE_TYPES.filter(t => pieces[t]),
    ...Object.keys(pieces).filter(t => !BUILTIN_PIECE_TYPES.includes(t))
  ];
  $("gallery-count").textContent = `${BUILTIN_PIECE_TYPES.length} built-in + ${orderedTypes.length - BUILTIN_PIECE_TYPES.length} custom`;
  const frag = document.createDocumentFragment();
  for (const type of orderedTypes) {
    const def = pieces[type];
    const card = document.createElement("article");
    card.className = "gallery-card";
    card.dataset.pieceType = type;

    const sprites = document.createElement("div");
    sprites.className = "gallery-sprites";
    for (const [side, cls] of [["white", "white-bg"], ["black", "black-bg"]]) {
      const sw = document.createElement("div");
      sw.className = `gallery-swatch ${cls}`;
      const img = document.createElement("img");
      img.src = renderPieceSprite(type, side, def);
      img.alt = `${side} ${def.name}`;
      sw.append(img);
      sprites.append(sw);
    }

    const titleRow = document.createElement("div");
    titleRow.className = "gallery-card-title";
    const strong = document.createElement("strong");
    strong.textContent = def.name;
    const tag = document.createElement("span");
    tag.textContent = `${def.mark} · ${type.startsWith("custom-") ? "Custom" : (def.royal ? "Royal" : (def.value / 100).toFixed(1))}`;
    titleRow.append(strong, tag);

    const desc = document.createElement("p");
    desc.textContent = PIECE_DESCRIPTIONS[type] || `Custom fairy piece (${def.rules?.length || 0} rules).`;

    card.append(sprites, titleRow, desc);
    frag.append(card);
  }
  grid.replaceChildren(frag);
}

function setViewMode(mode) {
  viewMode = mode;
  $("view-3d-btn").setAttribute("aria-pressed", String(mode === "3d"));
  $("view-2d-btn").setAttribute("aria-pressed", String(mode === "2d"));
  $("view-gallery-btn").setAttribute("aria-pressed", String(mode === "gallery"));
  $("viewport").hidden = mode !== "3d";
  $("board-2d-wrap").hidden = mode !== "2d";
  $("gallery-wrap").hidden = mode !== "gallery";
  $("camera-bar").hidden = mode !== "3d";
  const snap = controller.getSnapshot();
  if (mode === "2d") render2DBoard(snap);
  if (mode === "gallery") renderPieceGallery(snap);
}

function renderHUD(snapshot) {
  const { position, isSetup, status, evalDisplay, history, opponent, model, trainedAvailable } = snapshot;
  const height = position.height ?? position.size;
  $("board-size-tag").textContent = `${position.size} × ${height}`;

  // Tabs
  $("play-tab").setAttribute("aria-pressed", String(!isSetup));
  $("setup-tab").setAttribute("aria-pressed", String(isSetup));
  $("play-panel").hidden = isSetup;
  $("setup-panel").hidden = !isSetup;

  // Status
  $("status-headline").textContent = status.headline;
  $("status-detail").textContent = status.detail;
  $("turn-dot").classList.toggle("black", position.turn === "black");

  // Eval bar
  const evalBar = $("eval-bar");
  evalBar.style.setProperty("--white-share", `${evalDisplay.whiteShare.toFixed(1)}%`);
  evalBar.dataset.source = evalDisplay.source;
  $("eval-label").textContent = evalDisplay.winner
    ? `${evalDisplay.winner === "white" ? "W" : "B"} Mate`
    : `${evalDisplay.leader ? (evalDisplay.leader === "white" ? "+" : "-") : ""}${evalDisplay.label}`;

  // Controls
  $("undo-btn").disabled = history.length === 0;
  const both = opponent === "both";
  $("pause-btn").hidden = !both;
  $("pause-btn").disabled = !status.canMove;
  $("pause-btn").textContent = snapshot.enginesPaused ? "Resume engines" : "Pause engines";
  $("engine-settings").hidden = opponent === "none";
  $("white-skill-field").hidden = !(opponent === "white" || both);
  $("black-skill-field").hidden = !(opponent === "black" || both);
  $("engine-model").value = model;
  $("engine-model").querySelector('option[value="trained"]').disabled = !trainedAvailable;

  // Move list
  $("empty-moves").hidden = history.length > 0;
  const list = $("move-list");
  if (list.children.length !== history.length) {
    list.replaceChildren(...history.map(item => {
      const li = document.createElement("li");
      li.textContent = item.notation;
      return li;
    }));
    if (list.lastElementChild) list.scrollTop = list.scrollHeight;
  }

  // Setup panel palette (using 3D-rendered bespoke sprites)
  if (isSetup) {
    $("setup-width").value = position.size;
    $("setup-height").value = height;
    $("first-turn").value = position.turn;
    $("white-palette").setAttribute("aria-pressed", String(snapshot.paletteSide === "white"));
    $("black-palette").setAttribute("aria-pressed", String(snapshot.paletteSide === "black"));
    const palette = $("palette");
    const choices = [...Object.entries(position.pieces), ["erase", { name: "Eraser", mark: "⌫" }]];
    palette.replaceChildren(...choices.map(([type, def]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.type = type;
      btn.setAttribute("aria-pressed", String(type === snapshot.paletteType));
      btn.title = def.name;
      if (type === "erase") {
        btn.textContent = "⌫";
      } else {
        const img = document.createElement("img");
        img.src = renderPieceSprite(type, snapshot.paletteSide, def);
        img.alt = def.name;
        btn.append(img);
      }
      return btn;
    }));
    $("edit-custom-btn").hidden = !snapshot.paletteType.startsWith("custom-");
    $("setup-message").textContent = status.setupError || "Ready to play. Click squares on the 3D or 2D board to place or remove pieces.";
  }

  // Sync 2D board / gallery if visible
  if (viewMode === "2d") render2DBoard(snapshot);
  if (viewMode === "gallery") renderPieceGallery(snapshot);

  // Desktop promotion modal
  const promoDialog = $("promotion-dialog");
  const xrActive = tabletop?.getXRState().active;
  if (snapshot.pendingPromotionMoves && !xrActive) {
    $("promotion-choices").replaceChildren(...snapshot.pendingPromotionMoves.map(move => {
      const type = move.promotion || "pawn";
      const def = position.pieces[type];
      const btn = document.createElement("button");
      btn.type = "button";
      const img = document.createElement("img");
      img.src = renderPieceSprite(type, position.turn, def);
      img.style.width = "32px";
      img.style.height = "32px";
      btn.append(img, document.createTextNode(type === "pawn" ? " Keep pawn" : ` ${def.name}`));
      btn.addEventListener("click", () => {
        promoDialog.close();
        controller.choosePromotion(move);
      });
      return btn;
    }));
    if (!promoDialog.open) promoDialog.showModal();
  } else if (promoDialog.open) {
    promoDialog.close();
  }
}

function updateCalibrationUI(cal) {
  $("vr-height-slider").value = cal.tableHeight;
  $("vr-height-val").textContent = `${Math.round(cal.tableHeight * 100)} cm`;
  $("vr-scale-slider").value = cal.boardScale;
  $("vr-scale-val").textContent = `${cal.boardScale.toFixed(2)}×`;
  $("cal-seated").setAttribute("aria-pressed", String(cal.mode === "seated"));
  $("cal-standing").setAttribute("aria-pressed", String(cal.mode === "standing"));
  if (viewMode === "2d" && controller) render2DBoard(controller.getSnapshot());
}

function updateXRUI({ supported, active }) {
  const btn = $("vr-toggle-btn");
  const badge = $("xr-status-badge");
  if (active) {
    btn.textContent = "Exit VR Session";
    btn.disabled = false;
    btn.classList.add("active");
    badge.textContent = "WebXR Active";
    badge.dataset.state = "active";
  } else if (supported) {
    btn.textContent = "Enter VR Tabletop";
    btn.disabled = false;
    btn.classList.remove("active");
    badge.textContent = "WebXR Ready";
    badge.dataset.state = "ready";
  } else {
    btn.textContent = "Enter VR (No Headset Detected)";
    btn.disabled = true;
    btn.classList.remove("active");
    badge.textContent = "Desktop 3D Mode";
    badge.dataset.state = "desktop";
  }
}

function addRuleRow({ dx = 0, dy = 1, type = "leap", mode = "both" } = {}) {
  const row = document.createElement("div");
  row.className = "rule-row";
  row.innerHTML =
    '<select aria-label="Movement"><option value="leap">Leap</option><option value="slide">Slide</option><option value="hop">Hop</option></select>' +
    '<input type="number" aria-label="Right offset" min="-23" max="23" required>' +
    '<input type="number" aria-label="Forward offset" min="-23" max="23" required>' +
    '<select aria-label="Use for"><option value="both">Both</option><option value="quiet">Move only</option><option value="capture">Capture only</option></select>' +
    '<button type="button" aria-label="Remove rule">×</button>';
  const [movement, right, forward, use, remove] = row.children;
  movement.value = type;
  right.value = dx;
  forward.value = dy;
  use.value = mode;
  remove.addEventListener("click", () => row.remove());
  $("custom-rules").append(row);
}

function openCustomPieceDialog(type) {
  editingCustomType = type;
  const snap = controller.getSnapshot();
  const piece = type ? snap.position.pieces[type] : null;
  $("piece-dialog-title").textContent = piece ? "Edit custom piece" : "Create custom piece";
  $("piece-name").value = piece?.name || "";
  $("piece-mark").value = piece?.mark || "";
  $("piece-value").value = piece ? Math.round(piece.value / 100) : 3;
  $("piece-error").textContent = "";
  $("custom-rules").replaceChildren();
  for (const rule of piece?.rules || [undefined]) addRuleRow(rule);
  $("piece-dialog").showModal();
}

function auditPieces() {
  const pieces = controller.getSnapshot().position.pieces;
  const report = [];
  const signatures = new Set();
  for (const type of BUILTIN_PIECE_TYPES) {
    const def = pieces[type];
    const mesh = createPieceMesh(type, "white", def);
    let meshCount = 0;
    let vertexCount = 0;
    mesh.traverse(obj => {
      if (obj.isMesh && obj.geometry?.attributes?.position) {
        meshCount++;
        vertexCount += obj.geometry.attributes.position.count;
      }
    });
    const box = new THREE.Box3().setFromObject(mesh);
    const sz = box.getSize(new THREE.Vector3());
    const sig = `${meshCount}:${vertexCount}:${sz.x.toFixed(2)}:${sz.y.toFixed(2)}:${sz.z.toFixed(2)}`;
    signatures.add(sig);
    const whiteSprite = renderPieceSprite(type, "white", def);
    const blackSprite = renderPieceSprite(type, "black", def);
    report.push({
      type,
      name: def.name,
      mark: def.mark,
      isBespoke: mesh.userData.isBespoke,
      usesLetterBadge: mesh.userData.usesLetterBadge,
      meshCount,
      vertexCount,
      height: Number(sz.y.toFixed(3)),
      whiteSpriteBytes: whiteSprite.length,
      blackSpriteBytes: blackSprite.length
    });
  }
  return {
    builtinCount: report.length,
    allBespoke: report.every(r => r.isBespoke),
    zeroLetterBadgesOnBuiltins: report.every(r => !r.usesLetterBadge),
    uniqueGeometrySignatures: signatures.size,
    allSpritesRendered: report.every(r => r.whiteSpriteBytes > 1000 && r.blackSpriteBytes > 1000),
    spriteCacheSize: getSpriteCacheSize(),
    pieces: report
  };
}

function boot() {
  controller = createGameController(snapshot => {
    tabletop?.syncSnapshot(snapshot);
    renderHUD(snapshot);
  });

  tabletop = createVRTabletop($("viewport"), controller, {
    onCalibrationChange: updateCalibrationUI,
    onXRStateChange: updateXRUI,
    onQualityChange: q => {
      const sel = $("vr-quality-profile");
      if (sel && sel.value !== q.requestedProfile) sel.value = q.requestedProfile;
    }
  });

  const initial = controller.getSnapshot();
  tabletop.syncSnapshot(initial);
  renderHUD(initial);
  updateCalibrationUI(tabletop.getCalibration());

  // Populate legend
  $("fairy-legend").replaceChildren(...FAIRY_LEGEND.map(([type, desc]) => {
    const div = document.createElement("div");
    div.className = "legend-item";
    const def = initial.position.pieces[type];
    div.innerHTML = `<strong>${def?.name || type} (${def?.mark || "?"})</strong>: ${desc}`;
    return div;
  }));

  // View mode buttons
  $("view-3d-btn").addEventListener("click", () => setViewMode("3d"));
  $("view-2d-btn").addEventListener("click", () => setViewMode("2d"));
  $("view-gallery-btn").addEventListener("click", () => setViewMode("gallery"));

  // 2D board click handler
  $("board-2d").addEventListener("click", ev => {
    const cell = ev.target.closest(".sq2d");
    if (!cell) return;
    controller.selectSquare(Number(cell.dataset.index));
  });

  // Wire Play / Setup tabs
  $("play-tab").addEventListener("click", () => controller.exitSetup());
  $("setup-tab").addEventListener("click", () => controller.enterSetup());
  $("play-position-btn").addEventListener("click", () => {
    const err = controller.playDraft();
    if (err) $("setup-message").textContent = err;
  });

  // Quick layout selector in Play tab
  $("quick-layout").addEventListener("change", ev => {
    const layout = ev.target.value;
    if (layout === "vanguard-duel") {
      controller.loadVanguardShowcase(true);
      return;
    }
    const w = layout === "fairy960" ? 10 : undefined;
    controller.loadLayout(layout, w, w, true);
  });

  // Game settings
  $("opponent").addEventListener("change", ev => controller.setOpponent(ev.target.value));
  $("white-skill").addEventListener("change", ev => controller.setSkill("white", ev.target.value));
  $("black-skill").addEventListener("change", ev => controller.setSkill("black", ev.target.value));
  $("engine-model").addEventListener("change", ev => controller.setModel(ev.target.value));
  $("engine-speed").addEventListener("change", ev => controller.setEngineSpeed(ev.target.value));
  $("undo-btn").addEventListener("click", () => controller.undo());
  $("restart-btn").addEventListener("click", () => controller.restart());
  $("pause-btn").addEventListener("click", () => controller.togglePause());

  // Setup panel
  $("resize-form").addEventListener("submit", ev => {
    ev.preventDefault();
    const lost = controller.resizeDraft($("setup-width").valueAsNumber, $("setup-height").valueAsNumber);
    if (lost > 0) {
      const err = controller.getSnapshot().status.setupError;
      $("setup-message").textContent = `Resize removed ${lost} ${lost === 1 ? "piece" : "pieces"}. ${err || "Ready to play."}`;
    }
  });
  $("first-turn").addEventListener("change", ev => controller.setDraftTurn(ev.target.value));
  $("white-palette").addEventListener("click", () => controller.setPalette("white", null));
  $("black-palette").addEventListener("click", () => controller.setPalette("black", null));
  $("palette").addEventListener("click", ev => {
    const btn = ev.target.closest("button");
    if (btn) controller.setPalette(null, btn.dataset.type);
  });
  $("setup-layout").addEventListener("change", ev => {
    $("layout-hint").textContent = LAYOUT_HINTS[ev.target.value] || "";
  });
  $("load-layout-btn").addEventListener("click", () => {
    const layout = $("setup-layout").value;
    if (layout === "vanguard-duel") {
      controller.loadVanguardShowcase(false);
      return;
    }
    controller.loadLayout(layout, $("setup-width").valueAsNumber, $("setup-height").valueAsNumber, false);
  });
  $("clear-board-btn").addEventListener("click", () => controller.clearDraft());

  // Custom piece dialog
  $("custom-piece-btn").addEventListener("click", () => openCustomPieceDialog(null));
  $("edit-custom-btn").addEventListener("click", () => openCustomPieceDialog(controller.getSnapshot().paletteType));
  $("close-piece-dialog").addEventListener("click", () => $("piece-dialog").close());
  $("add-rule-btn").addEventListener("click", () => addRuleRow());
  $("piece-form").addEventListener("submit", ev => {
    ev.preventDefault();
    const rules = [...$("custom-rules").children].map(row => {
      const [movement, right, forward, use] = row.children;
      return { type: movement.value, dx: right.valueAsNumber, dy: forward.valueAsNumber, mode: use.value };
    });
    try {
      controller.saveCustomPiece(
        editingCustomType,
        $("piece-name").value,
        $("piece-mark").value,
        $("piece-value").valueAsNumber,
        rules
      );
      $("piece-dialog").close();
    } catch (err) {
      $("piece-error").textContent = err.message;
    }
  });

  // Camera & VR Calibration controls
  $("cam-white").addEventListener("click", () => tabletop.setCameraPreset("white"));
  $("cam-black").addEventListener("click", () => tabletop.setCameraPreset("black"));
  $("cam-iso").addEventListener("click", () => tabletop.setCameraPreset("iso"));
  $("cam-top").addEventListener("click", () => tabletop.setCameraPreset("top"));
  $("cal-seated").addEventListener("click", () => tabletop.handleVRAction("seated"));
  $("cal-standing").addEventListener("click", () => tabletop.handleVRAction("standing"));
  $("cal-auto").addEventListener("click", () => tabletop.handleVRAction("auto"));
  $("cal-flip").addEventListener("click", () => tabletop.handleVRAction("flip"));
  $("vr-height-slider").addEventListener("input", ev => {
    tabletop.setCalibration({ mode: "custom", tableHeight: Number(ev.target.value) });
  });
  $("vr-scale-slider").addEventListener("input", ev => {
    tabletop.setCalibration({ boardScale: Number(ev.target.value) });
  });
  $("vr-quality-profile").addEventListener("change", ev => {
    tabletop.setQualityProfile(ev.target.value);
  });

  // Native WebXR toggle
  $("vr-toggle-btn").addEventListener("click", async () => {
    try {
      if (tabletop.getXRState().active) await tabletop.exitVR();
      else {
        setViewMode("3d");
        await tabletop.enterVR();
      }
    } catch (err) {
      $("status-detail").textContent = `WebXR error: ${err.message}`;
    }
  });

  // Expose clean read/test interface
  window.__FAIRY_VR__ = {
    controller,
    tabletop,
    setViewMode,
    auditPieces,
    getState: () => {
      const s = controller.getSnapshot();
      return {
        viewMode,
        size: s.position.size,
        height: s.position.height ?? s.position.size,
        turn: s.position.turn,
        isSetup: s.isSetup,
        historyCount: s.history.length,
        lastNotation: s.history.at(-1)?.notation || null,
        status: s.status,
        evalDisplay: s.evalDisplay,
        pieceCount: tabletop.getPieceCount(),
        xr: tabletop.getXRState(),
        calibration: tabletop.getCalibration(),
        boardMetrics: tabletop.getBoardMetrics()
      };
    }
  };
}

window.addEventListener("DOMContentLoaded", boot);
