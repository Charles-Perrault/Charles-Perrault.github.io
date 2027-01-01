"use strict";

const chess = globalThis.FairyChess;
const trained = globalThis.FairyTrainedWeights ? chess.withWeights(...globalThis.FairyTrainedWeights) : null;
const tierEngines = globalThis.FairyTierModels ? chess.createTierEngines(globalThis.FairyTierModels) : null;
const modelPreference = "fairy-chess-engine-model";
const showMovesPreference = "fairy-chess-show-engine-moves";
function engineForModel(name) {
  if (tierEngines?.[name]) return tierEngines[name];
  return name === "trained" && trained ? trained : chess;
}
let model = trained ? "trained" : "original";
let showEngineMoves = false;
try {
  const saved = localStorage.getItem(modelPreference);
  if (saved === "original" || tierEngines?.[saved]) model = saved;
  showEngineMoves = localStorage.getItem(showMovesPreference) === "1";
} catch {}
let activeEngine = engineForModel(model);
const $ = id => document.getElementById(id);
const board = $("board");
const history = [];
const ratingTarget = 1000;
const ratingWarmup = 12;
const ratingStorageKey = "fairy-chess-paired-games-v1";
const customStorageKey = "fairy-chess-custom-pieces-v1";
function loadSaved(key) {
  try { return JSON.parse(localStorage.getItem(key)) || {}; }
  catch { return {}; }
}
function save(key, data) {
  try { localStorage.setItem(key, JSON.stringify(data)); } catch {}
}
const ratingData = loadSaved(ratingStorageKey);
const initial = chess.starter();
for (const [type, raw] of Object.entries(loadSaved(customStorageKey))) {
  if (!/^custom-\d+$/.test(type) || !raw) continue;
  try {
    initial.pieces[type] = { ...chess.definePiece(raw.name, raw.mark, raw.value / 100, raw.rules), autoValue: raw.autoValue === true };
  } catch {}
}
let start = chess.revalue(initial);
let game = structuredClone(start);
let positions = new Map([[chess.positionKey(game), 1]]);
let draft = null;
let selected = null;
let targets = [];
let inspected = null;
let inspectTargets = [];
let showUnblocked = false;
let computerTimer;
let computerWorker;
let computerWatchdog;
let cancelComputer;
let workerUrl;
let workerUnavailable = false;
let engineDepth = null;
let evaluation = null;
let engineMove = null;
let evalUnavailable = false;
let enginesPaused = false;
let paletteSide = "white";
let paletteType = "pawn";
let editingType = null;
let customValueEdited = false;
let nextType = 1 + Math.max(0,...Object.keys(start.pieces).filter(k=>k.startsWith("custom-")).map(k=>Number(k.slice(7))));
let ratingFocus = "megaKnight";
let ratingsPaused = false, ratingBusy = false, ratingUnavailable = false, ratingWorker, ratingTimer;
function ratingKey(piece, position) {
  return JSON.stringify([position.size,position.height,["Mega Knight","Rose"].includes(piece.name) ? piece.name : "",
    [...new Set(piece.rules.map(rule=>[rule.dx,rule.dy,rule.type,rule.mode].join(":")))].sort()]);
}
function ratingStats(piece, position = draft || game) {
  return ratingData[ratingKey(piece,position)];
}
function livePoints(piece, position = draft || game) {
  if (!piece.estimated) return piece.value;
  const data = ratingStats(piece,position);
  return (data?.games >= 4 ? data.value : null) ?? piece.value;
}
function currentRatingChoices(position) {
  return Object.entries(position.pieces).filter(([type,piece]) =>
    piece.estimated && !piece.royal && (!type.startsWith("custom-") || piece.autoValue));
}
function renderRatings() {
  const position = draft || game;
  const selector = $("rating-focus");
  const eligible = currentRatingChoices(position);
  if (!eligible.length) return;
  if (!eligible.some(([type])=>type === ratingFocus)) ratingFocus = eligible[0][0];
  const list = eligible.map(([type,piece])=>[type,piece.name]);
  const signature = JSON.stringify(list);
  if (selector.dataset.options !== signature) {
    selector.replaceChildren(...list.map(([type,name])=>new Option(name,type)));
    selector.dataset.options = signature;
  }
  selector.value = ratingFocus;
  const piece = position.pieces[ratingFocus], data = ratingStats(piece,position);
  const games = data?.games || 0;
  $("rating-summary").textContent = piece.name + " · ~" + formatPointsNumber(livePoints(piece,position) / 100) +
    " · " + games + "/" + ratingTarget + " games";
  $("rating-detail").textContent = ratingUnavailable ? "Background games are unavailable in this browser." :
    games < 4 ? "Starting value from sampled moves. The rating changes once paired games come in." :
    (data.finished || 0) + " games ended. " + (data.capped || 0) +
    " reached the move limit; those count less and are scored by position.";
  $("rating-pause").textContent = ratingsPaused ? "Resume games" : "Pause games";
  const names = { pawn:"Pawn", knight:"Knight", bishop:"Bishop", rook:"Rook", queen:"Queen" };
  $("rating-matchups").textContent = Object.entries(data?.buckets || {}).map(([key,row]) =>
    names[key] + " " + Math.round(100 * row.weightedScore / row.weight) + "% (" + (row.games || 0) + ")"
  ).join(" · ");
}
function queueRating(delay = 120) {
  clearTimeout(ratingTimer);
  if (ratingsPaused || ratingUnavailable || document.hidden || ratingBusy) return;
  ratingTimer = setTimeout(rateNextPair,delay);
}
function rateNextPair() {
  if (ratingsPaused || document.hidden || ratingBusy) return;
  const pos = draft || game;
  const eligible = currentRatingChoices(pos).filter(([,piece]) => (ratingStats(piece,pos)?.tries || 0) < 640);
  const count = ([_type,piece])=>ratingStats(piece,pos)?.games || 0;
  const waiting = eligible.filter(entry=>count(entry)<ratingWarmup).sort((a,b)=>count(a)-count(b));
  const focus = eligible.find(([type])=>type === ratingFocus);
  // Give every piece an initial sample, while a newly picked piece gets the next four games.
  const picked = focus && (count(focus)<4 || (!waiting.length && count(focus)<ratingTarget)) ? focus : waiting[0];
  if (!picked) return;
  const [type,piece] = picked, key = ratingKey(piece,pos);
  const work = ratingData[key] ||= { games:0, finished:0, capped:0, tries:0, buckets:{}, value:piece.value, prior:piece.value };
  const referenceMap = { pawn:100, knight:320, bishop:340, rook:510, queen:950 };
  const ladder = Object.keys(referenceMap);
  const nearest = ladder.slice().sort((a,b)=>Math.abs(referenceMap[a]-work.value)-Math.abs(referenceMap[b]-work.value));
  const ref = work.tries < 5 || work.tries % 11 === 0 ? ladder[work.tries % ladder.length] :
    nearest[work.tries % 4 === 0 ? 2 : work.tries % 4 === 1 ? 1 : 0];
  if (work.tries > 640) return;
  try {
    ratingWorker ||= new Worker("piece-rating-worker.js?v=sim-points-2");
    ratingBusy = true;
    ratingWorker.onerror = () => {
      ratingUnavailable = true; ratingBusy = false; renderRatings();
    };
    ratingWorker.onmessage = ({data}) => {
      ratingBusy = false;
      const result = data.result;
      if (!result) { ratingUnavailable = true; renderRatings(); return; }
      if (result.games) {
        const bucket = work.buckets[ref] ||= { reference:referenceMap[ref], weightedScore:0, weight:0, games:0 };
        bucket.weightedScore += result.weightedScore;
        bucket.weight += result.weight;
        bucket.games = (bucket.games || 0) + result.games;
        work.games += result.games; work.finished += result.finished; work.capped += result.capped;
        work.value = chess.ratingFromResults(work.prior ?? piece.value,Object.values(work.buckets));
        if (work.games % 8 === 0) save(ratingStorageKey,ratingData);
      }
      renderRatings();
      if (result.games && performance.now() - lastRatingPaint > 900) {
        lastRatingPaint = performance.now();
        if (draft && !$("piece-dialog").open) renderPalette();
        renderLegend();
        renderInspector();
      }
      queueRating(180);
    };
    const seed = Math.imul(++work.tries,0x9e3779b1);
    ratingWorker.postMessage({ type,piece,reference:ref,seed,size:pos.size,height:pos.height });
  } catch {
    ratingBusy = false; ratingUnavailable = true; renderRatings();
  }
}
let lastRatingPaint = -Infinity;
function applySavedRatings(position) {
  for (const [type,piece] of currentRatingChoices(position)) {
    const value = livePoints(piece,position);
    if (value !== piece.value) position.pieces[type] = { ...piece,value };
  }
  return position;
}

const layoutHints = {
  fairy960: "Set width and height from 4 to 24, then roll a mirrored back rank with one king per side. Dabbaba, Alfil, Grasshopper and Maharajas are excluded.",
  "960": "Shuffle the orthodox back rank with opposite-color bishops and a king between its rooks.",
  duel: "A 6×6 handicap. In the initial 48-game self-play test, both sides won 16, two drew, and 14 reached the 90-ply cutoff.",
  twins: "A published balance-oriented variant. White has a classic army. Black has two Grand Maharajas and wins by capturing the king.",
  grand: "Freeling’s 10×10 layout has separate rook and pawn ranks, early promotion, and no castling.",
  big: "Betza’s 16×16 layout has 64 pieces and a circular-moving Rose.",
  crossing: "An original open layout with Roses, Nightriders and Grasshoppers.",
  citadel: "An original 24×24 layout with 96 pieces."
};

function icon(position, type, side) {
  const img = document.createElement("img");
  img.className = "piece";
  img.src = globalThis.FairyPieceArt.source(type, side, position.pieces[type].mark);
  img.alt = "";
  img.draggable = false;
  return img;
}

function renderOccupant(cell, position, piece, at) {
  if (piece.type !== "megaKnight") {
    cell.append(icon(position, piece.type, piece.side));
    return;
  }
  const anchor = piece.anchor ?? at;
  const hp = position.board[anchor].hp;
  const offset = at - anchor;
  cell.classList.add("mega-cell", "mega-" + piece.side,
    offset >= position.size ? "mega-bottom" : "mega-top",
    offset % position.size ? "mega-right" : "mega-left");
  cell.setAttribute("aria-label", cell.dataset.square + ", " + piece.side +
    " Mega Knight, " + hp + " of 2 health");
  if (piece.anchor === undefined) {
    const art = icon(position, "knight", piece.side);
    art.classList.add("mega-art");
    cell.append(art);
    const health = document.createElement("span");
    health.className = "mega-health";
    health.textContent = hp + "/2";
    cell.append(health);
  }
}

function squareName(index, position) {
  const { size, height } = position;
  return String.fromCharCode(97 + index % size) + (height - Math.floor(index / size));
}

function isComputer(side) {
  const mode = $("opponent").value;
  return mode === side || mode === "both";
}

function isDeepComputer(side) {
  return isComputer(side) && $(side + "-skill").value === "deep" && model !== "0.1s" && model !== "0.25s";
}

function canDisplayEngineMove(side = game.turn) {
  return !draft && !isDeepComputer(side);
}

function anyEligibleEngineMoveParticipant() {
  return !isDeepComputer("white") || !isDeepComputer("black");
}

function formatPointsNumber(pts) {
  const rounded = Number(pts.toFixed(1));
  return rounded === 1 ? "1 pt" : rounded + " pts";
}

function formatPiecePoints(piece) {
  if (piece.estimated) return "~" + formatPointsNumber(livePoints(piece) / 100);
  if (piece.royal) {
    return piece.value ? "Royal · " + formatPointsNumber(piece.value / 100) : "Royal (~3.6 pts)";
  }
  return formatPointsNumber(piece.value / 100);
}

function shortPiecePoints(piece) {
  if (piece.royal) return piece.value ? String(Number((piece.value / 100).toFixed(1))) : "★";
  return (piece.estimated ? "~" : "") + String(Number((livePoints(piece) / 100).toFixed(1)));
}

function describeMove(position, move) {
  const piece = position.board[move.from];
  if (!piece) return "";
  if (move.castle) return move.castle.step > 0 ? "O-O" : "O-O-O";
  const mark = position.pieces[piece.type].mark;
  const from = squareName(move.from, position);
  if (move.pass) return mark + " " + from + " ⟳";
  const captureAt = move.captureAt ?? move.to;
  const captured = position.board[captureAt];
  const to = squareName(move.to, position);
  return mark + " " + from + (captured || move.captures ? " × " : " → ") + to +
    (move.captureAt !== undefined ? " e.p." : "") +
    (move.promote ? " = " + position.pieces[move.promotion || "queen"].mark : "");
}

function buildEngineMoveOverlay(position, move) {
  const { size, height } = position;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "engine-move-layer");
  svg.setAttribute("viewBox", `0 0 ${size} ${height}`);
  svg.setAttribute("aria-hidden", "true");
  const dest = move.castle?.byRook ? move.castle.from : move.to;
  const x1 = (move.from % size) + 0.5;
  const y1 = Math.floor(move.from / size) + 0.5;
  const x2 = (dest % size) + 0.5;
  const y2 = Math.floor(dest / size) + 0.5;
  if (move.from === dest) {
    const ring = document.createElementNS(ns, "circle");
    ring.setAttribute("cx", String(x1));
    ring.setAttribute("cy", String(y1));
    ring.setAttribute("r", "0.34");
    ring.setAttribute("fill", "none");
    ring.setAttribute("stroke", "#2f78c4d9");
    ring.setAttribute("stroke-width", "0.12");
    svg.append(ring);
    return svg;
  }
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const startPad = Math.min(0.22, len * 0.2);
  const headLen = Math.min(0.42, len * 0.48);
  const shaftHalf = 0.085;
  const headHalf = 0.23;
  const sx = x1 + ux * startPad;
  const sy = y1 + uy * startPad;
  const bx = x2 - ux * headLen;
  const by = y2 - uy * headLen;
  const poly = document.createElementNS(ns, "polygon");
  poly.setAttribute("points", [
    `${sx + px * shaftHalf},${sy + py * shaftHalf}`,
    `${bx + px * shaftHalf},${by + py * shaftHalf}`,
    `${bx + px * headHalf},${by + py * headHalf}`,
    `${x2},${y2}`,
    `${bx - px * headHalf},${by - py * headHalf}`,
    `${bx - px * shaftHalf},${by - py * shaftHalf}`,
    `${sx - px * shaftHalf},${sy - py * shaftHalf}`
  ].join(" "));
  poly.setAttribute("fill", "#2f78c4d8");
  poly.setAttribute("stroke", "#f5f2e9cc");
  poly.setAttribute("stroke-width", "0.025");
  poly.setAttribute("stroke-linejoin", "round");
  svg.append(poly);
  return svg;
}

function repeatCount() {
  return positions.get(chess.positionKey(game)) ?? 0;
}

function recordPosition(delta) {
  const key = chess.positionKey(game);
  const count = (positions.get(key) ?? 0) + delta;
  if (count) positions.set(key, count);
  else positions.delete(key);
}

function showBoard() {
  const position = draft || game;
  const { size, height, turn, pieces } = position;
  const formerFocus = board.contains(document.activeElement) ? document.activeElement.dataset.square : null;
  const latest = draft ? null : history.at(-1)?.move;
  const activeHint = (!draft && showEngineMoves && canDisplayEngineMove(turn) && repeatCount() < 3 && engineMove) ? engineMove : null;
  const hintDest = activeHint ? (activeHint.castle?.byRook ? activeHint.castle.from : activeHint.to) : -1;
  const check = !draft && chess.inCheck(game) ? chess.kingSquare(game, turn) : -1;
  const destinations = new Map(targets.map(move => [move.castle?.byRook ? move.castle.from : move.to, move]));
  const inspectDestinations = new Map(inspectTargets.map(move => [move.castle?.byRook ? move.castle.from : move.to, move]));
  const activeSq = !draft ? (selected ?? inspected) : null;
  const activePiece = activeSq !== null ? position.board[activeSq] : null;
  const activeMovesCount = selected !== null ? targets.length : inspectTargets.length;
  const potentialBySq = new Map();
  let patternArcs = null;
  if (activePiece) {
    const autoPattern = showUnblocked || activeMovesCount === 0;
    if (autoPattern) {
      const emptyPos = chess.empty(size, activePiece.side, pieces, height);
      emptyPos.pawnHome = position.pawnHome;
      emptyPos.captureRoyals = true;
      if (activePiece.type === "megaKnight") chess.placeMegaKnight(emptyPos, activeSq, activePiece.side, activePiece.hp);
      else emptyPos.board[activeSq] = activePiece;
      const rawDemo = chess.demoMoves(emptyPos, activeSq);
      if (rawDemo.roseArcs?.length) patternArcs = rawDemo.roseArcs;
      for (const dm of rawDemo) {
        if (!dm.pass && dm.to !== activeSq && !destinations.has(dm.to) && !inspectDestinations.has(dm.to)) {
          potentialBySq.set(dm.to, dm);
        }
      }
    } else {
      const realDemo = chess.demoMoves(position, activeSq);
      if (realDemo.roseArcs?.length) patternArcs = realDemo.roseArcs;
      for (const dm of realDemo) {
        if (!dm.pass && dm.kind === "capture-only" && dm.to !== activeSq &&
            !destinations.has(dm.to) && !inspectDestinations.has(dm.to)) {
          potentialBySq.set(dm.to, dm);
        }
      }
    }
  }
  const fragment = document.createDocumentFragment();
  board.style.setProperty("--size", size);
  $("board-row").style.setProperty("--files", size);
  $("board-row").style.setProperty("--ranks", height);
  $("board-row").classList.toggle("tall", height > size);
  board.dataset.mode = draft ? "setup" : "play";
  $("board-size").textContent = size + " × " + height;
  if (patternArcs) fragment.append(buildBoardArcsSvg(size, height, patternArcs));
  position.board.forEach((piece, index) => {
    const col = index % size;
    const row = Math.floor(index / size);
    const cell = document.createElement("button");
    cell.className = "square " + ((height - row + col) % 2 ? "dark" : "light");
    cell.dataset.square = squareName(index, position);
    cell.dataset.index = index;
    cell.tabIndex = index === 0 ? 0 : -1;
    cell.setAttribute("aria-label", piece ?
      cell.dataset.square + ", " + piece.side + " " + pieces[piece.type].name : cell.dataset.square);
    if (piece) {
      cell.dataset.piece = piece.type;
      cell.dataset.side = piece.side;
      renderOccupant(cell, position, piece, index);
    }
    cell.classList.toggle("active-square", index === selected);
    cell.classList.toggle("inspect-square", index === inspected);
    cell.classList.toggle("last-square", latest?.from === index || latest?.to === index ||
      latest?.castle?.from === index || latest?.castle?.to === index || latest?.captureAt === index);
    cell.classList.toggle("in-check", check === index);
    cell.classList.toggle("engine-from", activeHint?.from === index);
    cell.classList.toggle("engine-to", hintDest === index);
    cell.classList.toggle(piece || destinations.get(index)?.captures ? "capture-square" : "target-square", destinations.has(index));
    if (!destinations.has(index) && inspectDestinations.has(index)) {
      cell.classList.add(piece ? "inspect-capture" : "inspect-target");
    }
    const pot = potentialBySq.get(index);
    if (pot) {
      if (pot.kind === "capture-only") {
        cell.classList.add("demo-capture-only");
        cell.title = "Capture-only square";
      } else if (pot.kind === "hop-preview") {
        cell.classList.add("demo-hop-preview");
        cell.title = "Hop line (needs a piece to hop over)";
      } else {
        cell.classList.add("potential-square");
        cell.title = "Unblocked range square";
      }
    }
    const special = destinations.get(index) || inspectDestinations.get(index);
    if (special?.castle || special?.pass || special?.captureAt !== undefined) {
      const description = special.castle ? "castle" : special.pass ? "complete the Rose’s circuit" : "capture en passant";
      cell.classList.add("special-move");
      cell.setAttribute("aria-label", cell.dataset.square + ", " + description);
      cell.title = description;
    }
    if (col === 0 || row === height - 1) {
      if (col === 0) cell.append(coordinate("rank", height - row));
      if (row === height - 1) cell.append(coordinate("file", cell.dataset.square[0]));
    }
    fragment.append(cell);
  });
  if (activeHint) fragment.append(buildEngineMoveOverlay(position, activeHint));
  board.replaceChildren(fragment);
  if (formerFocus) board.querySelector('[data-square="' + formerFocus + '"]')?.focus({ preventScroll: true });
  for (const side of ["white", "black"]) {
    const player = $(side + "-player");
    const caption = document.createElement("div");
    const heading = document.createElement("strong");
    heading.textContent = side === "white" ? "White" : "Black";
    const subheading = document.createElement("span");
    subheading.textContent = draft ? "Setup" : isComputer(side) ? "Computer" : "Player";
    caption.append(heading, subheading);
    const royal = position.board[chess.kingSquare(position, side)]?.type ??
      (position.captureRoyals && side === "black" ? "twin" : "king");
    player.replaceChildren(icon(position, royal, side), caption);
    player.classList.toggle("current", !draft && turn === side);
  }
  const snapshot = { position, selected, targets, inspected, inspectTargets, latest, check };
  globalThis.FairyView3D?.sync(snapshot);
}

function coordinate(axis, value) {
  const label = document.createElement("span");
  label.className = "coordinate " + axis;
  label.setAttribute("aria-hidden", "true");
  label.textContent = value;
  return label;
}

function renderEvaluation(result = evaluation, terminal = false) {
  const bar = $("evaluation");
  const label = $("eval-score");
  bar.classList.toggle("inactive", Boolean(draft));
  bar.setAttribute("aria-hidden", String(Boolean(draft)));
  const pending = !result && !enginesPaused && !evalUnavailable;
  bar.classList.toggle("pending", !result);
  bar.setAttribute("aria-busy", String(pending));
  if (!result) {
    const description = enginesPaused ? "Analysis paused" : evalUnavailable ?
      "No completed analysis" : "Analyzing current position";
    bar.dataset.source = pending ? "pending" : "unavailable";
    label.textContent = pending ? "…" : "–";
    bar.setAttribute("aria-label", "Engine evaluation: " + description);
    bar.title = description;
    return;
  }
  const { score, winner, mate, depth } = result;
  bar.dataset.source = terminal ? "result" : "search";
  // Keep a visible band for a large estimated edge; only a found win fills it.
  const whiteShare = winner ? (winner === "white" ? 100 : 0) :
    50 + 46 * Math.tanh(score / 650);
  const magnitude = Math.abs(score / 100).toFixed(1);
  const leader = winner || (score <= -5 ? "black" : score >= 5 ? "white" : null);
  const side = leader === "white" ? "White" : "Black";
  const scoreText = winner ? (terminal ? "M" : "M" + (mate ?? "")) :
    (leader === "white" ? "+" : leader === "black" ? "−" : "") + magnitude;
  bar.style.setProperty("--white-share", whiteShare + "%");
  bar.classList.toggle("white-leads", leader === "white");
  bar.classList.toggle("large-score", scoreText.length > 4);
  const outcome = winner ? terminal ? side + " wins" :
    side + (game.captureRoyals ? " has a forced capture win" : " has mate") + (mate ? " in " + mate : "") :
    terminal ? "Draw" : leader ? side + " leads by " + magnitude + " pawns" : "Even position";
  const description = outcome + (depth ? " · " + depth + (depth === 1 ? " ply" : " plies") : "");
  bar.setAttribute("aria-label", "Engine evaluation: " + description);
  bar.title = description;
  label.textContent = scoreText;
}

function acceptEvaluation(result) {
  result = result?.positionEvaluation ?? result;
  if (!result?.depth || !Number.isFinite(result.score)) return;
  // Do not replace completed deeper work or a known forced line with a shallower estimate.
  if (evaluation && (evaluation.winner && !result.winner ||
      !result.winner && result.depth < evaluation.depth)) return;
  if (evaluation?.winner === result.winner && result.winner &&
      (evaluation.matePlies ?? Infinity) < (result.matePlies ?? Infinity)) return;
  evaluation = result;
  renderEvaluation();
}

function render() {
  showBoard();
  renderInspector();
  renderLegend();
  renderRatings();
  queueRating();
  $("play-panel").hidden = Boolean(draft);
  $("setup-panel").hidden = !draft;
  $("play-tab").setAttribute("aria-pressed", String(!draft));
  $("setup-tab").setAttribute("aria-pressed", String(Boolean(draft)));
  if (draft) {
    renderEvaluation();
    renderPalette();
    return;
  }
  const check = chess.inCheck(game);
  const winner = chess.goalWinner(game);
  const repetition = repeatCount() >= 3;
  const canMove = !repetition && chess.legalMoves(game, null, undefined, true).length > 0;
  const side = game.turn === "white" ? "White" : "Black";
  const opponent = chess.opposite(game.turn) === "white" ? "White" : "Black";
  const both = $("opponent").value === "both";
  const thinking = canMove && isComputer(game.turn) && !enginesPaused;
  $("status").textContent = canMove ? (thinking ? side + " is thinking…" : side + " to move") :
    winner ? (winner === "white" ? "White" : "Black") + " wins by capture" :
      repetition ? "Draw by repetition" : check ? opponent + " wins by checkmate" : "Draw by stalemate";
  $("status-icon").classList.toggle("black", game.turn === "black");
  $("status-detail").textContent = !canMove ? "Both sides can review the move list." :
    both && enginesPaused ? "Engines paused." : check ? side + " is in check." :
    engineDepth === null ? "Select a piece to see its legal moves." :
      engineDepth === 0 ? "Computer played a legal fallback." :
      "Computer searched " + engineDepth + (engineDepth === 1 ? " ply." : " plies.");
  $("undo").disabled = history.length === 0;
  $("pause").hidden = !both;
  $("pause").disabled = !canMove;
  $("pause").textContent = enginesPaused ? "Resume engines" : "Pause engines";
  for (const color of ["white", "black"]) $(color + "-skill-field").hidden = !isComputer(color);
  $("engine-settings").hidden = $("opponent").value === "none";
  $("engine-moves-field").hidden = !anyEligibleEngineMoveParticipant();
  const showReadout = showEngineMoves && canMove && canDisplayEngineMove(game.turn);
  $("engine-move-readout").hidden = !showReadout;
  $("engine-move-readout").textContent = !showReadout ? "" :
    engineMove ? "Engine move: " + describeMove(game, engineMove) +
      (evaluation?.depth ? " · " + evaluation.depth + (evaluation.depth === 1 ? " ply" : " plies") : "") :
      "Finding engine move…";
  renderEvaluation(canMove ? evaluation :
    { score: 0, winner: winner || (!repetition && check ? chess.opposite(game.turn) : null) }, !canMove);
  $("empty-moves").hidden = history.length > 0;
  const list = $("move-list");
  while (list.children.length > history.length) list.lastElementChild.remove();
  for (let index = list.children.length; index < history.length; index++) {
    const entry = document.createElement("li");
    entry.textContent = history[index].notation;
    list.append(entry);
  }
  if (list.lastElementChild) list.scrollTop = list.scrollHeight;
}

function renderPalette() {
  const palette = $("palette");
  const focused = palette.contains(document.activeElement) ? document.activeElement.dataset.type : null;
  for (const side of ["white", "black"]) {
    $(side + "-palette").setAttribute("aria-pressed", String(side === paletteSide));
  }
  const choices = [...Object.entries(draft.pieces), ["erase", { name: "Eraser" }]];
  palette.replaceChildren(...choices.map(([type, piece]) => {
    const button = document.createElement("button");
    button.dataset.type = type;
    const label = type === "erase" ? piece.name : piece.name + " (" + formatPiecePoints(piece) + ")";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(type === paletteType));
    if (type === "erase") button.textContent = "⌫";
    else {
      const badge = document.createElement("span");
      badge.className = "palette-points";
      badge.setAttribute("aria-hidden", "true");
      badge.textContent = shortPiecePoints(piece);
      button.append(icon(draft, type, paletteSide), badge);
    }
    return button;
  }));
  if (focused) palette.querySelector('[data-type="' + focused + '"]')?.focus();
  $("edit-piece").hidden = !paletteType.startsWith("custom-");
  $("demo-palette-piece").hidden = paletteType === "erase";
  $("placement-hint").textContent = paletteType === "erase" ?
    "Eraser selected. Choose a square to clear it." :
    "Select a square to place " + paletteSide + " " + draft.pieces[paletteType].name +
      " (" + formatPiecePoints(draft.pieces[paletteType]) + "). " +
      (paletteType === "megaKnight" ? "Choose the top-left square of an empty 2×2 area." : "Click it again to remove it.");
  $("setup-message").textContent = chess.setupError(draft) ||
    "Ready to play. Resizing keeps a1 fixed and crops pieces outside the new board.";
}

function clearSelection() {
  selected = null;
  targets = [];
  inspected = null;
  inspectTargets = [];
  showUnblocked = false;
}

function possibleMovesAt(position, from) {
  const piece = position.board[from];
  if (!piece) return [];
  if (!chess.goalWinner(position) && (position.captureRoyals || chess.kingSquare(position, piece.side) >= 0)) {
    const probe = piece.side === position.turn ? position :
      { ...position, turn: piece.side, enPassant: null };
    return chess.legalMoves(probe, from);
  }
  return chess.demoMoves(position, from)
    .filter(m => m.kind === "move" || m.kind === "capture" || m.pass);
}

function buildBoardArcsSvg(width, height, arcs) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "demo-arc-layer");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("aria-hidden", "true");
  for (const chain of arcs) {
    const poly = document.createElementNS(ns, "polyline");
    poly.setAttribute("points", chain.map(sq => `${(sq % width) + 0.5},${Math.floor(sq / width) + 0.5}`).join(" "));
    poly.setAttribute("fill", "none");
    poly.setAttribute("stroke", "#25372055");
    poly.setAttribute("stroke-width", "0.055");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.append(poly);
  }
  return svg;
}

function renderInspector() {
  const box = $("piece-inspector");
  const activeSq = !draft ? (selected ?? inspected) : null;
  const occ = activeSq !== null ? game.board[activeSq] : null;
  if (!occ) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const def = game.pieces[occ.type];
  const sideLabel = occ.side === "white" ? "White" : "Black";
  const sqLabel = squareName(activeSq, game);
  const titleEl = $("inspector-piece");
  titleEl.replaceChildren(icon(game, occ.type, occ.side), `${sideLabel} ${def.name} (${def.mark}) · ${sqLabel}`);
  $("inspector-points").textContent = formatPiecePoints(def);
  const moves = selected !== null ? targets : inspectTargets;
  const count = new Set(moves.map(m => m.pass ? "pass" : (m.castle?.byRook ? m.castle.from : m.to))).size;
  const desc = legendDescriptions[occ.type] || describeCustomRules(def, game);
  const modeText = count === 0 ?
    "0 moves on current board (blocked or pinned; showing unblocked range). " :
    `${count} possible ${count === 1 ? "move" : "moves"} on current board` +
      (selected !== null ? ". " : " (inspecting). ");
  $("inspector-detail").textContent = modeText + desc;
  const unblockedBtn = $("toggle-unblocked");
  const autoLocked = count === 0;
  unblockedBtn.disabled = autoLocked;
  unblockedBtn.setAttribute("aria-pressed", String(showUnblocked || autoLocked));
  unblockedBtn.textContent = (showUnblocked || autoLocked) ? "Showing unblocked range" : "Show unblocked range";
}

function stopComputer() {
  clearTimeout(computerTimer);
  clearTimeout(computerWatchdog);
  cancelComputer?.();
  cancelComputer = undefined;
  if (computerWorker?.onmessage) {
    computerWorker.terminate();
    computerWorker = null;
  }
}

function prewarmWorker() {
  if (workerUnavailable || computerWorker) return;
  try {
    workerUrl ||= URL.createObjectURL(new Blob([activeEngine.workerSource()], { type: "text/javascript" }));
    computerWorker = new Worker(workerUrl);
  } catch {
    workerUnavailable = true;
  }
}

function scheduleComputer(turnStart) {
  stopComputer();
  if (draft || repeatCount() >= 3) return;
  const rawComputerTurn = isComputer(game.turn);
  if (enginesPaused && (!showEngineMoves || !canDisplayEngineMove(game.turn) || engineMove)) return;
  const computerTurn = rawComputerTurn && !enginesPaused;
  if (!computerTurn && evaluation?.depth >= 4 && !evaluation.winner && (!showEngineMoves || engineMove)) return;
  const started = typeof turnStart === "number" ? turnStart : performance.now();
  const fallbackMove = chess.legalMoves(game, null, undefined, true)[0];
  if (!fallbackMove) return;
  const position = game;
  const engine = activeEngine;
  const options = computerTurn ? { skill: $(game.turn + "-skill").value, reportEvaluation: true } :
    { maxDepth: 7, milliseconds: 675, quietDepth: 1, reportEvaluation: true };
  options.repeatedPositions = [...positions].filter(([, count]) => count >= 2).map(([key]) => key);
  options.seenPositions = [...positions].filter(([, count]) => count === 1).map(([key]) => key);
  evalUnavailable = false;
  if (!evaluation) renderEvaluation();
  let settled = false;
  let bestSoFar = null;
  const recordHint = result => {
    const candidate = result?.positionEvaluation?.move ?? result?.move;
    if (!candidate) return;
    engineMove = candidate;
    if (showEngineMoves && canDisplayEngineMove(game.turn)) {
      showBoard();
      $("engine-move-readout").hidden = false;
      $("engine-move-readout").textContent = "Engine move: " + describeMove(game, engineMove) +
        (evaluation?.depth ? " · " + evaluation.depth + (evaluation.depth === 1 ? " ply" : " plies") : "");
    }
  };
  cancelComputer = () => { settled = true; };
  const finish = (result, emergency = false) => {
    if (settled || engine !== activeEngine || position !== game) return;
    settled = true;
    clearTimeout(computerWatchdog);
    if (emergency && computerWorker) {
      computerWorker.terminate();
      computerWorker = null;
    }
    acceptEvaluation(result);
    recordHint(result);
    if (computerTurn) {
      const chosen = result?.move ? result : { move: fallbackMove, depth: 0 };
      const apply = () => {
        if (cancelComputer && position === game && engine === activeEngine) play(chosen.move, chosen);
      };
      const activeTier = engine.tierSpec;
      const rawPace = Number($("engine-speed").value) || 0;
      const hintPace = (showEngineMoves && $("opponent").value === "both" && canDisplayEngineMove(game.turn)) ?
        Math.max(rawPace, 180) : rawPace;
      const pace = emergency ? 0 : Math.min(activeTier ? activeTier.budgetMs : 850, hintPace);
      const delay = pace - (performance.now() - started);
      if (delay > 0) computerTimer = setTimeout(apply, delay);
      else apply();
    } else if (!evaluation) {
      evalUnavailable = true;
      renderEvaluation();
    }
  };
  const recover = () => {
    workerUnavailable = true;
    finish(null, true);
  };
  if (!workerUnavailable) {
    try {
      workerUrl ||= URL.createObjectURL(new Blob([engine.workerSource()], { type: "text/javascript" }));
      computerWorker ||= new Worker(workerUrl);
      const worker = computerWorker;
      worker.onmessage = event => {
        if (event.data.progress) {
          if (!settled && position === game && engine === activeEngine) {
            bestSoFar = event.data.progress;
            acceptEvaluation(bestSoFar);
            recordHint(bestSoFar);
          }
          return;
        }
        worker.onmessage = null;
        worker.onerror = null;
        finish(event.data);
      };
      worker.onerror = recover;
      const watchdogCap = engine.tierSpec?.watchdogMs ?? (computerTurn ? 810 : 775);
      const msLeft = Math.max(0, watchdogCap - (performance.now() - started));
      computerWatchdog = setTimeout(() => finish(bestSoFar, true), msLeft);
      worker.postMessage({ position, options });
      return;
    } catch {
      recover();
      return;
    }
  }
  computerTimer = setTimeout(() => finish(null, true), 0);
}

function play(move, result = null) {
  const turnStart = performance.now();
  // Only carry a known mate line forward, and count a ply off that exact move.
  const matePlies = result?.winner && result.matePlies > 1 ? result.matePlies - 1 : 0;
  evaluation = matePlies ? { ...result, matePlies, mate: Math.ceil(matePlies / 2), depth: Math.max(1, result.depth - 1) } : null;
  engineMove = null;
  evalUnavailable = false;
  engineDepth = result?.depth ?? null;
  const undo = chess.make(game, move);
  recordPosition(1);
  const { side, type } = undo.piece;
  const mark = game.pieces[type].mark;
  const from = squareName(move.from, game);
  const to = squareName(move.to, game);
  const moveName = move.castle ? (move.castle.step > 0 ? "O-O" : "O-O-O") : move.pass ? mark + " " + from + " ⟳" :
    mark + " " + from + (undo.captured || move.captures ? " × " : " → ") + to +
    (move.captureAt !== undefined ? " e.p." : "") +
    (move.promote ? " = " + game.pieces[move.promotion || "queen"].mark : "");
  const notation = (side === "white" ? "White " : "Black ") + moveName +
    (undo.sacrifice ? " (first hit)" : "") + (chess.inCheck(game) ? "+" : "");
  history.push({ move, undo, notation });
  clearSelection();
  render();
  scheduleComputer(turnStart);
}

function newGame(position) {
  start = applySavedRatings(chess.revalue(structuredClone(position)));
  game = structuredClone(start);
  positions = new Map([[chess.positionKey(game), 1]]);
  history.length = 0;
  $("move-list").replaceChildren();
  engineDepth = null;
  evaluation = null;
  engineMove = null;
  evalUnavailable = false;
  draft = null;
  clearSelection();
  render();
  scheduleComputer();
}

function choosePromotion(moves) {
  const dialog = $("promotion-dialog");
  $("promotion-choices").replaceChildren(...moves.map(move => {
    const type = move.promotion || "pawn";
    const piece = game.pieces[type];
    const button = document.createElement("button");
    const label = type === "pawn" ? "Keep pawn (1 pt)" : piece.name + " (" + formatPiecePoints(piece) + ")";
    button.append(icon(game, type, game.turn), label);
    button.addEventListener("click", () => {
      dialog.close();
      play(move);
    });
    return button;
  }));
  dialog.showModal();
}

function handleSquareIndex(index) {
  if (draft) {
    const piece = draft.board[index];
    const same = piece?.type === paletteType && piece.side === paletteSide;
    if (paletteType === "megaKnight" && !same) {
      if (!chess.placeMegaKnight(draft, index, paletteSide)) {
        $("setup-message").textContent = "The Mega Knight needs an empty 2×2 area. Click its top-left square.";
        return;
      }
    } else {
      if (piece?.type === "megaKnight" && paletteType !== "erase" && !same) {
        $("setup-message").textContent = "Remove the whole Mega Knight before placing a piece here.";
        return;
      }
      chess.removeAt(draft, index);
      if (paletteType !== "erase" && !same) draft.board[index] = { type: paletteType, side: paletteSide };
    }
    draft.castles = draft.castles.filter(right => right.king !== index && right.rook !== index);
    draft.enPassant = null;
    render();
    return;
  }
  const canHumanPlay = !isComputer(game.turn) && repeatCount() < 3 && !chess.goalWinner(game);
  if (canHumanPlay && selected !== null) {
    const moves = targets.filter(move => (move.castle?.byRook ? move.castle.from : move.to) === index);
    if (moves.length) {
      if (moves.length === 1) play(moves[0]);
      else choosePromotion(moves);
      return;
    }
  }
  const clicked = game.board[index];
  const origin = clicked?.anchor ?? index;
  if (!clicked) {
    clearSelection();
  } else if (canHumanPlay && clicked.side === game.turn) {
    if (origin === selected) clearSelection();
    else {
      clearSelection();
      selected = origin;
      targets = chess.legalMoves(game, origin);
    }
  } else if (origin === inspected) {
    clearSelection();
  } else {
    clearSelection();
    inspected = origin;
    inspectTargets = possibleMovesAt(game, origin);
  }
  showBoard();
  renderInspector();
}

board.addEventListener("click", event => {
  const square = event.target.closest(".square");
  if (!square) return;
  handleSquareIndex(Number(square.dataset.index));
});

// Dual-theme (Computer Chess Lab / 3D Classic Parlor) + 2D/3D shared-state controls
(() => {
  let activeView = "2d";
  let activeTheme = "lab";
  let manualTheme = false;
  const root = document.documentElement;
  const view2dBtn = $("view-2d-btn");
  const view3dBtn = $("view-3d-btn");
  const themeLabBtn = $("theme-lab-btn");
  const themeParlorBtn = $("theme-parlor-btn");
  const wrap3d = $("board-3d-wrap");
  const bar3d = $("controls-3d-bar");

  function applyTheme(theme, isManual = false) {
    activeTheme = theme === "parlor" ? "parlor" : "lab";
    if (isManual) manualTheme = true;
    root.dataset.theme = activeTheme;
    themeLabBtn?.setAttribute("aria-pressed", String(activeTheme === "lab"));
    themeParlorBtn?.setAttribute("aria-pressed", String(activeTheme === "parlor"));
  }

  function applyView(view) {
    const nextView = view === "3d" ? "3d" : "2d";
    if (nextView === "3d") {
      if (wrap3d) wrap3d.hidden = false;
      if (bar3d) bar3d.hidden = false;
      board.hidden = true;
      if (globalThis.FairyView3D && !globalThis.FairyView3D.setActive(true)) {
        board.hidden = false;
        if (wrap3d) wrap3d.hidden = true;
        if (bar3d) bar3d.hidden = true;
        return;
      }
    } else {
      globalThis.FairyView3D?.setActive(false);
      board.hidden = false;
      if (wrap3d) wrap3d.hidden = true;
      if (bar3d) bar3d.hidden = true;
    }
    activeView = nextView;
    root.dataset.view = activeView;
    view2dBtn?.setAttribute("aria-pressed", String(activeView === "2d"));
    view3dBtn?.setAttribute("aria-pressed", String(activeView === "3d"));
    if (!manualTheme) applyTheme(activeView === "3d" ? "parlor" : "lab", false);
  }

  view2dBtn?.addEventListener("click", () => applyView("2d"));
  view3dBtn?.addEventListener("click", () => applyView("3d"));
  themeLabBtn?.addEventListener("click", () => applyTheme("lab", true));
  themeParlorBtn?.addEventListener("click", () => applyTheme("parlor", true));

  bar3d?.querySelectorAll("[data-cam]").forEach(btn => btn.addEventListener("click", () => {
    bar3d.querySelectorAll("[data-cam]").forEach(b => b.setAttribute("aria-pressed", String(b === btn)));
    globalThis.FairyView3D?.setCameraPreset(btn.dataset.cam);
  }));
  $("board-3d-material")?.addEventListener("change", e => globalThis.FairyView3D?.setBoardMaterial(e.target.value));
  $("piece-3d-finish")?.addEventListener("change", e => globalThis.FairyView3D?.setPieceFinish(e.target.value));

  globalThis.FairyAppBridge = {
    clickSquare: handleSquareIndex,
    getSnapshot: () => ({
      position: draft || game,
      selected, targets, inspected, inspectTargets,
      latest: draft ? null : history.at(-1)?.move,
      check: !draft && chess.inCheck(game) ? chess.kingSquare(game, game.turn) : -1
    })
  };
  applyTheme("lab", false);
})();

board.addEventListener("keydown", event => {
  const square = event.target.closest(".square");
  if (!square) return;
  const { size, board: squares } = draft || game;
  const index = Number(square.dataset.index);
  const step = { ArrowUp: -size, ArrowDown: size, ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const next = index + step;
  if (next >= 0 && next < squares.length &&
      (Math.abs(step) === size || Math.floor(next / size) === Math.floor(index / size))) {
    board.children[next].focus();
  }
});

$("opponent").addEventListener("change", () => {
  const turnStart = performance.now();
  enginesPaused = false;
  clearSelection();
  render();
  scheduleComputer(turnStart);
});
const modelControl = $("engine-model");
modelControl.value = model;
modelControl.querySelector('option[value="trained"]').disabled = !trained;
for (const tierKey of ["0.1s", "0.25s", "1.0s"]) {
  const opt = modelControl.querySelector(`option[value="${tierKey}"]`);
  if (opt) opt.disabled = !tierEngines?.[tierKey];
}
modelControl.addEventListener("change", () => {
  const val = modelControl.value;
  const choice = tierEngines?.[val] ? val : (val === "trained" && trained ? "trained" : "original");
  if (choice === model) return;
  stopComputer();
  computerWorker?.terminate();
  computerWorker = null;
  if (workerUrl) URL.revokeObjectURL(workerUrl);
  workerUrl = undefined;
  workerUnavailable = false;
  model = choice;
  activeEngine = engineForModel(model);
  prewarmWorker();
  try { localStorage.setItem(modelPreference, model); } catch {}
  engineDepth = null;
  evaluation = null;
  engineMove = null;
  evalUnavailable = false;
  render();
  scheduleComputer();
});
const showMovesControl = $("show-engine-moves");
showMovesControl.checked = showEngineMoves;
showMovesControl.addEventListener("change", () => {
  showEngineMoves = showMovesControl.checked;
  try { localStorage.setItem(showMovesPreference, showEngineMoves ? "1" : "0"); } catch {}
  render();
  if (showEngineMoves && canDisplayEngineMove(game.turn) && !engineMove) scheduleComputer();
});
for (const control of ["white-skill", "black-skill", "engine-speed"]) {
  $(control).addEventListener("change", () => {
    render();
    scheduleComputer();
  });
}
$("pause").addEventListener("click", () => {
  enginesPaused = !enginesPaused;
  render();
  scheduleComputer();
});
$("undo").addEventListener("click", () => {
  const previous = history.pop();
  if (!previous) return;
  recordPosition(-1);
  chess.unmake(game, previous.move, previous.undo);
  const computer = $("opponent").value;
  if (computer === "both") enginesPaused = true;
  if (game.turn === computer && history.length) {
    const human = history.pop();
    recordPosition(-1);
    chess.unmake(game, human.move, human.undo);
  }
  engineDepth = null;
  evaluation = null;
  engineMove = null;
  evalUnavailable = false;
  clearSelection();
  render();
  scheduleComputer();
});
$("restart").addEventListener("click", () => newGame(start));
$("setup-tab").addEventListener("click", () => {
  if (draft) return;
  stopComputer();
  draft = structuredClone(game);
  clearSelection();
  $("size").value = draft.size;
  $("height").value = draft.height;
  $("first-turn").value = draft.turn;
  if (!draft.pieces[paletteType]) paletteType = "pawn";
  render();
});
$("play-tab").addEventListener("click", () => {
  draft = null;
  render();
  scheduleComputer();
});
$("play-position").addEventListener("click", () => {
  const error = chess.setupError(draft);
  if (error) {
    $("setup-message").textContent = error;
    $("setup-message").focus();
  } else newGame(draft);
});
$("resize-form").addEventListener("submit", event => {
  event.preventDefault();
  const next = chess.revalue(chess.resize(draft, $("size").valueAsNumber, $("height").valueAsNumber));
  const count = p => p.board.filter(piece => piece && piece.anchor === undefined).length;
  const lost = count(draft) - count(next);
  draft = next;
  render();
  if (lost) $("setup-message").textContent = "Resize removed " + lost + (lost === 1 ? " piece. " : " pieces. ") + (chess.setupError(draft) || "Ready to play.");
});
$("first-turn").addEventListener("change", event => {
  draft.turn = event.target.value;
  draft.enPassant = null;
  renderPalette();
});
$("clear").addEventListener("click", () => {
  draft = chess.empty(draft.size, draft.turn, draft.pieces, draft.height);
  render();
});
$("layout").addEventListener("change", () => {
  const layout = $("layout").value;
  $("layout-hint").textContent = layoutHints[layout] || "";
  $("load-starter").textContent = ["960", "fairy960"].includes(layout) ? "Roll layout" : "Load layout";
});
$("load-starter").addEventListener("click", () => {
  const pieces = draft.pieces;
  const layout = $("layout").value;
  if (layout === "fairy960" && !$("resize-form").reportValidity()) return;
  draft = chess.starter(layout, $("size").valueAsNumber, $("height").valueAsNumber);
  draft.pieces = pieces;
  chess.revalue(draft);
  $("size").value = draft.size;
  $("height").value = draft.height;
  $("first-turn").value = draft.turn;
  render();
});
for (const side of ["white", "black"]) {
  $(side + "-palette").addEventListener("click", () => {
    paletteSide = side;
    renderPalette();
  });
}
$("palette").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (button) {
    paletteType = button.dataset.type;
    renderPalette();
  }
});

function readDraftRules() {
  return [...$("rules").children].map(row => {
    const [movement, right, forward, use] = row.children;
    return { type: movement.value, dx: right.valueAsNumber, dy: forward.valueAsNumber, mode: use.value };
  });
}

function currentRuleEstimate() {
  const valid = readDraftRules().filter(r =>
    Number.isInteger(r.dx) && Number.isInteger(r.dy) && (r.dx !== 0 || r.dy !== 0) &&
    Math.abs(r.dx) < 24 && Math.abs(r.dy) < 24 &&
    (r.type !== "hop" || (Math.abs(r.dx) <= 1 && Math.abs(r.dy) <= 1)));
  if (!valid.length) return null;
  const w = draft?.size || game.size;
  const h = draft?.height || game.height;
  const data = ratingStats({ name: "Custom", rules: valid });
  const points = data?.games >= 4 ? data.value : chess.estimatePieceValue(valid, w, h);
  return Number((points / 100).toFixed(1));
}

function refreshPieceEstimate() {
  const est = currentRuleEstimate();
  const w = draft?.size || game.size;
  const h = draft?.height || game.height;
  $("piece-estimate").textContent = est === null ?
    "Add a valid non-zero rule to estimate point value." :
    `Simulated on ${w}×${h}: ${formatPointsNumber(est)}`;
  $("use-estimate").disabled = est === null;
  $("demo-draft-piece").disabled = est === null;
  if (!customValueEdited && est !== null) $("piece-value").value = String(est);
}

function addRule({ dx = 0, dy = 1, type = "leap", mode = "both" } = {}) {
  const row = document.createElement("div");
  row.className = "rule-row";
  row.innerHTML = '<select aria-label="Movement"><option value="leap">Leap</option><option value="slide">Slide</option><option value="hop">Hop</option></select>' +
    '<input type="number" aria-label="Right offset" min="-23" max="23" required>' +
    '<input type="number" aria-label="Forward offset" min="-23" max="23" required>' +
    '<select aria-label="Use for"><option value="both">Both</option><option value="quiet">Move only</option>' +
    '<option value="capture">Capture only</option></select>' +
    '<button type="button" aria-label="Remove rule">×</button>';
  const [movement, right, forward, use, remove] = row.children;
  movement.value = type;
  right.value = dx;
  forward.value = dy;
  use.value = mode;
  row.addEventListener("input", refreshPieceEstimate);
  row.addEventListener("change", refreshPieceEstimate);
  remove.addEventListener("click", () => {
    row.remove();
    refreshPieceEstimate();
  });
  $("rules").append(row);
}

function openPiece(type) {
  editingType = type;
  const piece = draft.pieces[type];
  customValueEdited = Boolean(piece && !piece.autoValue);
  $("piece-title").textContent = piece ? "Edit custom piece" : "Custom piece";
  $("piece-name").value = piece?.name || "";
  $("piece-mark").value = piece?.mark || "";
  $("piece-value").value = piece ? Number((piece.value / 100).toFixed(1)) : 3;
  $("piece-error").textContent = "";
  $("rules").replaceChildren();
  for (const rule of piece?.rules || [undefined]) addRule(rule);
  refreshPieceEstimate();
  $("piece-dialog").showModal();
}

$("piece-value").addEventListener("input", () => { customValueEdited = true; });
$("use-estimate").addEventListener("click", () => {
  const est = currentRuleEstimate();
  if (est !== null) {
    $("piece-value").value = String(est);
    customValueEdited = false;
  }
});
$("demo-palette-piece").addEventListener("click", () => {
  if (paletteType !== "erase") openPieceDemo(paletteType, paletteSide);
});
$("demo-draft-piece").addEventListener("click", () => {
  const valid = readDraftRules().filter(r =>
    Number.isInteger(r.dx) && Number.isInteger(r.dy) && (r.dx !== 0 || r.dy !== 0) &&
    Math.abs(r.dx) < 24 && Math.abs(r.dy) < 24 &&
    (r.type !== "hop" || (Math.abs(r.dx) <= 1 && Math.abs(r.dy) <= 1)));
  if (!valid.length) return;
  const rawName = $("piece-name").value.trim() || "Custom piece";
  const rawMark = /^[A-Za-z]{1,2}$/.test($("piece-mark").value.trim()) ? $("piece-mark").value.trim() : "CP";
  const rawVal = Number.isFinite($("piece-value").valueAsNumber) ?
    Math.max(0.5, Math.min(100, $("piece-value").valueAsNumber)) : 3;
  openPieceDemo("__draft__", paletteSide, chess.definePiece(rawName, rawMark, rawVal, valid));
});
$("custom").addEventListener("click", () => openPiece(null));
$("edit-piece").addEventListener("click", () => openPiece(paletteType));
$("close-dialog").addEventListener("click", () => $("piece-dialog").close());
$("add-rule").addEventListener("click", () => {
  addRule();
  refreshPieceEstimate();
});
$("piece-form").addEventListener("submit", event => {
  event.preventDefault();
  const rules = readDraftRules();
  try {
    const definition = chess.definePiece($("piece-name").value, $("piece-mark").value, $("piece-value").valueAsNumber, rules);
    paletteType = editingType || "custom-" + nextType++;
    draft.pieces[paletteType] = { ...definition, autoValue: !customValueEdited };
    chess.revalue(draft);
    save(customStorageKey,Object.fromEntries(Object.entries(draft.pieces).filter(([type])=>type.startsWith("custom-"))));
    if (!customValueEdited) ratingFocus = paletteType;
    $("piece-dialog").close();
    render();
  } catch (error) {
    $("piece-error").textContent = error.message;
  }
});

const legendDescriptions = {
  pawn: "Steps one square forward (two from its starting rank) and captures one square diagonally forward.",
  knight: "Leaps two squares along one axis and one along the other.",
  bishop: "Slides any number of clear squares diagonally.",
  rook: "Slides any number of clear squares horizontally or vertically.",
  queen: "Slides any number of clear squares orthogonally or diagonally.",
  king: "Royal piece that steps one square in any direction and can castle with a rook.",
  alfil: "Leaps exactly two squares diagonally.",
  dabbaba: "Leaps exactly two squares horizontally or vertically.",
  ferz: "Moves one square diagonally.",
  wazir: "Moves one square horizontally or vertically.",
  grasshopper: "Moves along a queen line and lands one square beyond the first piece.",
  megaKnight: "Occupies four squares. Leaps 2 by 4 and captures across its entire landing area. The first attacker is sacrificed; the second removes it.",
  camel: "Leaps three squares along one axis and one along the other.",
  zebra: "Leaps three squares along one axis and two along the other.",
  wizard: "Moves one square diagonally or leaps two squares horizontally or vertically.",
  champion: "Moves like a king or leaps two squares diagonally.",
  commoner: "Moves like a king and can be captured.",
  nightrider: "Repeats a knight leap in the same direction until a landing square is blocked.",
  buffalo: "Combines knight, camel and zebra leaps.",
  archbishop: "Moves like either a knight or a bishop.",
  rose: "Takes successive knight leaps along an octagon, stopping at a blocker.",
  marshal: "Moves like either a knight or a rook.",
  amazon: "Moves like either a knight or a queen.",
  maharaja: "A royal piece that moves like either a knight or a queen.",
  twin: "Moves like a queen or knight and can leap two squares in any queen direction."
};
const legendOrder = [
  "pawn", "alfil", "dabbaba", "ferz", "wazir", "grasshopper", "camel", "zebra",
  "wizard", "knight", "champion", "bishop", "commoner", "rook", "nightrider",
  "buffalo", "megaKnight", "archbishop", "rose", "marshal", "queen", "amazon", "maharaja", "twin", "king"
];

function describeCustomRules(piece, position) {
  const summary = piece.rules.slice(0, 3).map(r => {
    const kind = r.type === "slide" ? "slides" : r.type === "hop" ? "hops" : "leaps";
    const mode = r.mode === "quiet" ? " (move)" : r.mode === "capture" ? " (capture)" : "";
    return `${kind} (${r.dx}, ${r.dy})${mode}`;
  }).join(", ") + (piece.rules.length > 3 ? `, +${piece.rules.length - 3} more` : "");
  const est = Number((chess.estimatePieceValue(piece.rules, position.size, position.height) / 100).toFixed(1));
  const cur = Number((piece.value / 100).toFixed(1));
  return Math.abs(est - cur) >= 0.3 ?
    `Custom piece (${piece.mark}): ${summary}. Rule estimate on ${position.size}×${position.height}: ~${formatPointsNumber(est)}.` :
    `Custom piece (${piece.mark}): ${summary}.`;
}

function renderLegend() {
  const position = draft || game;
  const customKeys = Object.keys(position.pieces).filter(k => !Object.hasOwn(legendDescriptions, k));
  const keys = [...legendOrder.filter(k => position.pieces[k]), ...customKeys];
  $("fairy-legend").replaceChildren(...keys.map(type => {
    const piece = position.pieces[type];
    const item = document.createElement("div");
    const text = document.createElement("div");
    const head = document.createElement("div");
    head.className = "legend-head";
    const title = document.createElement("strong");
    title.textContent = `${piece.name} (${piece.mark})`;
    const actions = document.createElement("div");
    actions.className = "legend-actions";
    const pts = document.createElement("span");
    pts.className = "piece-points";
    pts.textContent = formatPiecePoints(piece);
    const demoBtn = document.createElement("button");
    demoBtn.type = "button";
    demoBtn.className = "demo-btn";
    demoBtn.dataset.demoType = type;
    demoBtn.textContent = "Demo";
    demoBtn.setAttribute("aria-label", `See how ${piece.name} moves on an empty board`);
    actions.append(pts, demoBtn);
    head.append(title, actions);
    const desc = document.createElement("span");
    desc.textContent = legendDescriptions[type] || describeCustomRules(piece, position);
    text.append(head, desc);
    item.append(icon(position, type, "white"), text);
    return item;
  }));
}

const demoBoard = $("demo-board");
let demoState = {
  type: "knight",
  side: "white",
  size: 8,
  square: 27,
  blockers: false,
  draftPiece: null,
  board: null
};

function demoCatalog() {
  const basePieces = { ...(draft || game).pieces };
  if (demoState.draftPiece) basePieces.__draft__ = demoState.draftPiece;
  return basePieces;
}

function defaultDemoSize(type, pieces) {
  if (type === "rose") return 12;
  const rules = pieces[type]?.rules || [];
  const maxSpan = rules.reduce((m, r) => Math.max(m, Math.abs(r.dx || 0), Math.abs(r.dy || 0)), 0);
  return maxSpan >= 4 ? 12 : 8;
}

function defaultDemoSquare(type, side, size) {
  const midX = Math.floor((size - 1) / 2);
  if (type === "pawn") {
    const homeRow = side === "white" ? size - 2 : 1;
    return homeRow * size + midX;
  }
  const midY = type === "rose" ? Math.floor(size / 2) : Math.floor(size / 2);
  return midY * size + (type === "rose" ? Math.floor(size / 2) : midX);
}

function buildDemoPosition() {
  const pieces = demoCatalog();
  const { size, side, type, square, blockers } = demoState;
  const pos = chess.empty(size, side, pieces, size);
  pos.captureRoyals = true;
  if (type === "megaKnight") chess.placeMegaKnight(pos, square, side);
  else pos.board[square] = { type, side };
  if (blockers) {
    const enemy = chess.opposite(side);
    const forward = side === "white" ? -1 : 1;
    const cx = square % size;
    const cy = Math.floor(square / size);
    const offsets = [[0, 2], [2, 2], [-2, 0], [1, 1], [-2, -2], [0, -2]];
    for (const [dx, dy] of offsets) {
      const nx = cx + dx;
      const ny = cy + forward * dy;
      if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
      const idx = ny * size + nx;
      if (idx !== square && !pos.board[idx]) pos.board[idx] = { type: "pawn", side: enemy };
    }
  }
  demoState.board = pos;
  return pos;
}

function buildDemoArcsSvg(size, arcs) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "demo-arc-layer");
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("aria-hidden", "true");
  for (const chain of arcs) {
    const poly = document.createElementNS(ns, "polyline");
    poly.setAttribute("points", chain.map(sq => `${(sq % size) + 0.5},${Math.floor(sq / size) + 0.5}`).join(" "));
    poly.setAttribute("fill", "none");
    poly.setAttribute("stroke", "#25372055");
    poly.setAttribute("stroke-width", "0.055");
    poly.setAttribute("stroke-linecap", "round");
    poly.setAttribute("stroke-linejoin", "round");
    svg.append(poly);
  }
  return svg;
}

function renderDemo() {
  const pos = demoState.board || buildDemoPosition();
  const { size } = pos;
  const piece = pos.pieces[demoState.type];
  if (!piece) return;
  $("demo-title").textContent = `${piece.name} (${piece.mark}) · ${formatPiecePoints(piece)}`;
  const moves = chess.demoMoves(pos, demoState.square);
  const bySq = new Map();
  let hasPass = false;
  for (const m of moves) {
    if (m.pass) hasPass = true;
    else bySq.set(m.to, m);
  }
  demoBoard.style.setProperty("--size", size);
  demoBoard.style.setProperty("--ranks", size);
  const formerFocus = demoBoard.contains(document.activeElement) ? document.activeElement.dataset.square : null;
  const fragment = document.createDocumentFragment();
  if (moves.roseArcs?.length) fragment.append(buildDemoArcsSvg(size, moves.roseArcs));
  pos.board.forEach((occ, index) => {
    const col = index % size;
    const row = Math.floor(index / size);
    const sqLabel = squareName(index, pos);
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "square " + ((size - row + col) % 2 ? "dark" : "light");
    cell.dataset.square = sqLabel;
    cell.dataset.index = index;
    cell.tabIndex = index === demoState.square ? 0 : -1;
    const entry = bySq.get(index);
    cell.classList.toggle("active-square", index === demoState.square);
    if (index === demoState.square && hasPass) {
      cell.classList.add("target-square", "special-move");
      cell.title = "Complete the Rose’s full octagonal circuit (pass turn)";
    }
    if (entry) {
      if (entry.kind === "move") cell.classList.add("target-square");
      else if (entry.kind === "capture") cell.classList.add("capture-square");
      else if (entry.kind === "capture-only") {
        cell.classList.add("demo-capture-only");
        cell.title = "Capture-only square";
      } else if (entry.kind === "hop-preview") {
        cell.classList.add("demo-hop-preview");
        cell.title = "Hop line (needs a piece to hop over)";
      }
    }
    if (occ) renderOccupant(cell, pos, occ, index);
    const actionDesc = index === demoState.square ? `${piece.name} on ${sqLabel}` :
      entry?.kind === "move" ? `${sqLabel}, legal move` :
      entry?.kind === "capture" ? `${sqLabel}, capture sample blocker` :
      entry?.kind === "capture-only" ? `${sqLabel}, capture-only target` :
      entry?.kind === "hop-preview" ? `${sqLabel}, hop line` : `${sqLabel}, place ${piece.name} here`;
    if (occ?.type !== "megaKnight") cell.setAttribute("aria-label", actionDesc);
    if (col === 0) cell.append(coordinate("rank", size - row));
    if (row === size - 1) cell.append(coordinate("file", sqLabel[0]));
    fragment.append(cell);
  });
  demoBoard.replaceChildren(fragment);
  if (formerFocus) demoBoard.querySelector('[data-square="' + formerFocus + '"]')?.focus({ preventScroll: true });

  const moveCount = moves.filter(m => m.kind === "move" || m.kind === "capture" || m.pass).length;
  const capOnlyCount = moves.filter(m => m.kind === "capture-only").length;
  const hopPreviewCount = moves.filter(m => m.kind === "hop-preview").length;
  const baseDesc = legendDescriptions[demoState.type] || describeCustomRules(piece, pos);
  const extras = [];
  if (capOnlyCount) extras.push(`${capOnlyCount} capture-only ${capOnlyCount === 1 ? "square" : "squares"} (dashed red)`);
  if (hopPreviewCount) extras.push("enable Sample blockers to hop over pieces");
  if (hasPass) extras.push("can also return to its start square on a full circuit");
  const fromName = squareName(demoState.square, pos);
  $("demo-summary").textContent = `${baseDesc} From ${fromName}: ${moveCount} ${moveCount === 1 ? "move" : "moves"}` +
    (extras.length ? ` (${extras.join("; ")}). ` : ". ") +
    "Click any highlighted square to move, or any other square to reposition.";
}

function populateDemoPieceSelect() {
  const pieces = demoCatalog();
  const customKeys = Object.keys(pieces).filter(k => !Object.hasOwn(legendDescriptions, k));
  const keys = [...legendOrder.filter(k => pieces[k]), ...customKeys];
  const sel = $("demo-piece-select");
  sel.replaceChildren(...keys.map(k => {
    const opt = document.createElement("option");
    opt.value = k;
    opt.textContent = `${pieces[k].name} (${pieces[k].mark}) · ${formatPiecePoints(pieces[k])}`;
    return opt;
  }));
  sel.value = demoState.type;
}

function openPieceDemo(type, side = "white", customDraftPiece = null) {
  demoState.draftPiece = type === "__draft__" ? customDraftPiece : null;
  const pieces = demoCatalog();
  if (!pieces[type]) type = "knight";
  demoState.type = type;
  demoState.side = side;
  demoState.blockers = false;
  demoState.size = defaultDemoSize(type, pieces);
  demoState.square = defaultDemoSquare(type, side, demoState.size);
  demoState.board = null;
  $("demo-blockers").checked = false;
  $("demo-side").value = side;
  $("demo-board-size").value = String(demoState.size);
  populateDemoPieceSelect();
  buildDemoPosition();
  renderDemo();
  const dlg = $("demo-dialog");
  if (!dlg.open) dlg.showModal();
}

$("fairy-legend").addEventListener("click", event => {
  const btn = event.target.closest("[data-demo-type]");
  if (btn) openPieceDemo(btn.dataset.demoType, "white");
});
$("toggle-unblocked").addEventListener("click", () => {
  if ((selected ?? inspected) === null) return;
  showUnblocked = !showUnblocked;
  showBoard();
  renderInspector();
});
$("inspector-demo").addEventListener("click", () => {
  const activeSq = selected ?? inspected;
  const occ = activeSq !== null ? game.board[activeSq] : null;
  if (occ) openPieceDemo(occ.type, occ.side);
});
$("close-demo").addEventListener("click", () => $("demo-dialog").close());
$("demo-piece-select").addEventListener("change", event => {
  const next = event.target.value;
  const pieces = demoCatalog();
  demoState.type = next;
  const recSize = defaultDemoSize(next, pieces);
  if (recSize > demoState.size || next === "pawn") {
    demoState.size = recSize;
    $("demo-board-size").value = String(demoState.size);
  }
  demoState.square = defaultDemoSquare(next, demoState.side, demoState.size);
  buildDemoPosition();
  renderDemo();
});
$("demo-board-size").addEventListener("change", event => {
  demoState.size = Number(event.target.value) || 8;
  demoState.square = defaultDemoSquare(demoState.type, demoState.side, demoState.size);
  buildDemoPosition();
  renderDemo();
});
$("demo-side").addEventListener("change", event => {
  demoState.side = event.target.value === "black" ? "black" : "white";
  if (demoState.type === "pawn" || demoState.type === "megaKnight" || demoState.blockers) {
    if (demoState.type === "pawn") {
      demoState.square = defaultDemoSquare("pawn", demoState.side, demoState.size);
    }
    buildDemoPosition();
  } else if (demoState.board) {
    demoState.board.turn = demoState.side;
    demoState.board.board[demoState.square] = { type: demoState.type, side: demoState.side };
  }
  renderDemo();
});
$("demo-reset").addEventListener("click", () => {
  demoState.blockers = false;
  $("demo-blockers").checked = false;
  demoState.square = defaultDemoSquare(demoState.type, demoState.side, demoState.size);
  buildDemoPosition();
  renderDemo();
});
$("demo-blockers").addEventListener("change", event => {
  demoState.blockers = event.target.checked;
  buildDemoPosition();
  renderDemo();
});
demoBoard.addEventListener("click", event => {
  const sqBtn = event.target.closest(".square");
  if (!sqBtn) return;
  const idx = Number(sqBtn.dataset.index);
  if (idx === demoState.square) return;
  const pos = demoState.board || buildDemoPosition();
  if (demoState.type === "megaKnight") {
    if (!chess.megaFootprint(pos, idx).length || pos.board[idx]?.anchor !== undefined) return;
    const move = chess.demoMoves(pos, demoState.square).find(m => m.to === idx);
    if (move) {
      const captures = chess.megaFootprint(pos, idx).filter(i => pos.board[i]);
      chess.make(pos, { from: demoState.square, to: idx, captures });
      pos.turn = demoState.side;
      demoState.square = idx;
    } else {
      demoState.square = idx;
      buildDemoPosition();
    }
  } else {
    pos.board[demoState.square] = null;
    demoState.square = idx;
    pos.board[idx] = { type: demoState.type, side: demoState.side };
  }
  renderDemo();
});
demoBoard.addEventListener("keydown", event => {
  const sqBtn = event.target.closest(".square");
  if (!sqBtn) return;
  const size = demoState.size;
  const index = Number(sqBtn.dataset.index);
  const step = { ArrowUp: -size, ArrowDown: size, ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const next = index + step;
  if (next >= 0 && next < size * size &&
      (Math.abs(step) === size || Math.floor(next / size) === Math.floor(index / size))) {
    demoBoard.querySelector(`.square[data-index="${next}"]`)?.focus();
  }
});
$("rating-focus").addEventListener("change", event => {
  ratingFocus = event.target.value;
  renderRatings(); queueRating(0);
});
$("rating-pause").addEventListener("click", () => {
  ratingsPaused = !ratingsPaused;
  if (ratingsPaused) save(ratingStorageKey,ratingData);
  renderRatings(); queueRating(0);
});
window.addEventListener("pagehide",()=>save(ratingStorageKey,ratingData));
document.addEventListener("visibilitychange",()=>queueRating(0));
applySavedRatings(start);
applySavedRatings(game);
document.querySelector(".brand-icon").append(icon(start, "knight", "white"));
render();
scheduleComputer();
