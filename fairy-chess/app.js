"use strict";

const chess = globalThis.FairyChess;
const trained = globalThis.FairyTrainedWeights ? chess.withWeights(...globalThis.FairyTrainedWeights) : null;
const modelPreference = "fairy-chess-engine-model";
let model = trained ? "trained" : "original";
try {
  if (localStorage.getItem(modelPreference) === "original") model = "original";
} catch {}
let activeEngine = model === "trained" ? trained : chess;
const displayEvaluator = globalThis.FairyEvalDisplay?.create(globalThis.FairyDisplayModel, chess, trained);
const $ = id => document.getElementById(id);
const board = $("board");
const history = [];
const art = new Map();
let start = chess.starter();
let game = structuredClone(start);
let positions = new Map([[chess.positionKey(game), 1]]);
let draft = null;
let selected = null;
let targets = [];
let computerTimer;
let computerWorker;
const deepWorkers = [];
let workerUrl;
let workerUnavailable = false;
let engineDepth = null;
let evaluation = null;
let enginesPaused = false;
let paletteSide = "white";
let paletteType = "pawn";
let editingType = null;
let nextType = 1;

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

const silhouettes = {
  pawn: "M22 43 Q25 36 25 29 L20 25 Q20 22 24 22 L24 20 A7 7 0 1 1 36 20 L36 22 Q40 22 40 25 L35 29 Q35 36 38 43 Z",
  rook: "M15 43 L20 37 L22 25 L16 21 L16 9 H23 V15 H27 V9 H33 V15 H37 V9 H44 V21 L38 25 L40 37 L45 43 Z",
  bishop: "M18 43 Q24 39 25 30 L20 26 Q18 20 23 15 L30 7 Q45 20 40 26 L35 30 Q36 39 42 43 Z",
  knight: "M14 43 Q13 33 24 25 L17 28 L9 24 L14 19 L23 12 L24 6 L31 10 Q47 13 48 43 Z",
  queen: "M16 43 L19 35 L12 16 L22 24 L23 10 L30 22 L37 10 L38 24 L48 16 L41 35 L44 43 Z",
  king: "M16 43 L20 36 L15 27 Q11 21 16 17 Q22 13 27 19 L28 13 H23 V9 H28 V4 H32 V9 H37 V13 H32 L33 19 Q38 13 44 17 Q49 21 45 27 L40 36 L44 43 Z",
  camel: "M13 43 Q15 32 23 32 Q28 32 30 37 Q34 33 38 33 Q35 24 37 16 L32 16 Q26 16 27 11 L35 9 L37 5 L41 8 Q46 8 47 14 L48 29 Q53 35 49 43 Z",
  amazon: "M15 43 L21 33 L16 16 L24 20 L30 8 L36 20 L44 16 L39 33 L45 43 Z",
  maharaja: "M15 43 L20 31 Q10 27 16 18 Q21 10 29 12 L32 5 Q40 7 39 14 Q51 18 46 27 L40 31 L45 43 Z",
  zebra: "M13 43 Q14 33 24 25 L16 27 L10 23 L15 18 L23 12 L23 6 L29 10 L32 6 L37 12 Q48 18 48 43 Z",
  nightrider: "M13 43 Q13 33 24 25 L17 27 L10 24 L15 18 L24 12 L25 5 L33 10 Q49 14 49 43 Z",
  grasshopper: "M13 43 L20 34 L29 28 L20 23 L15 30 L10 27 L18 16 L29 22 L38 14 L40 6 L42 6 L42 13 L47 8 L49 10 L45 18 L41 25 L30 36 L45 43 Z",
  wazir: "M16 43 L22 33 L17 26 L21 15 L30 8 L39 15 L43 26 L38 33 L44 43 Z",
  ferz: "M16 43 L22 33 L16 24 L30 8 L44 24 L38 33 L44 43 Z",
  dabbaba: "M14 43 L18 34 L15 24 L17 12 H43 L45 24 L42 34 L46 43 Z",
  alfil: "M14 43 L20 36 L14 28 L16 17 L25 10 L35 10 L44 17 L46 28 L40 36 L46 43 Z",
  commoner: "M16 43 L22 35 L21 27 Q17 24 19 20 Q21 16 26 17 Q23 9 30 7 Q37 9 34 17 Q39 16 41 20 Q43 24 39 27 L38 35 L44 43 Z",
  rose: "M15 43 L24 34 L24 27 C10 27 11 14 21 14 C21 4 38 4 38 14 C49 14 49 27 36 27 L36 34 L45 43 Z",
  wizard: "M14 43 L21 36 L20 30 H12 L19 25 L23 15 L35 6 L39 22 L48 29 L40 31 L39 36 L46 43 Z",
  custom: "M16 43 L20 36 L17 32 L17 14 L30 7 L43 14 V32 L40 36 L44 43 Z"
};
const details = {
  pawn: "M25 29 H35", rook: "M22 25 H38 M20 37 H40",
  bishop: "M31 15 L26 22 M23 30 H37", knight: "M26 18 H27 M25 25 Q36 25 37 35",
  queen: "M19 34 H41", king: "M20 35 H40 M30 20 V29", camel: "M40 13 H41 M37 18 L43 19 M37 22 L44 24 M26 36 L37 40",
  zebra: "M27 18 H28 M37 18 L40 22 M32 23 L44 29 M27 29 L45 36 M25 36 L37 41",
  nightrider: "M29 17 H30 M39 20 Q45 29 43 40 M26 30 Q28 38 37 37 Q32 35 33 29 Q29 32 26 30 Z",
  amazon: "M30 19 L35 25 L30 31 L25 25 Z M21 33 H39",
  maharaja: "M16 22 Q29 27 44 17 M18 28 Q31 32 46 23 M30 17 L33 13 L36 16 L33 20 Z M23 36 H37",
  grasshopper: "M39 17 L40 18 M25 33 L34 25 M18 39 H40",
  wazir: "M30 17 V31 M23 24 H37",
  ferz: "M30 17 L37 24 L30 31 L23 24 Z",
  dabbaba: "M23 17 H37 V27 H23 Z M21 34 H39",
  alfil: "M20 20 L27 17 L34 24 L40 19 M30 24 L25 31 L30 35 L34 31",
  commoner: "M23 27 H37 M24 34 H36",
  rose: "M30 10 Q38 16 34 21 Q29 27 24 20 Q22 16 27 14 Q33 12 33 18 Q31 21 28 19 M24 34 H36",
  wizard: "M19 25 H43 M25 21 L32 19 M25 34 H35"
};

const sculptedFairies = new Set(["camel", "marshal", "archbishop", "amazon", "maharaja", "zebra",
  "nightrider", "grasshopper", "wazir", "ferz", "dabbaba", "alfil", "commoner",
  "twin", "wizard", "champion", "buffalo", "rose"]);

function icon(position, type, side) {
  const definition = position.pieces[type];
  const key = [type, side, definition.mark].join("/");
  if (!art.has(key)) {
    const canvas = document.createElement("canvas");
    canvas.width = 120;
    canvas.height = 120;
    const pen = canvas.getContext("2d");
    pen.scale(2, 2);
    pen.translate(0, 3);
    const white = side === "white";
    const fill = white ? "#fff8e5" : "#20282a";
    const edge = white ? "#29251e" : "#111719";
    const textured = sculptedFairies.has(type);
    const detail = textured ? (white ? "#6d502c" : "#eed094") : (white ? "#746750" : "#b3bfbd");
    const shape = type === "marshal" ? "rook" : type === "archbishop" ? "bishop" : type;
    pen.lineJoin = pen.lineCap = "round";
    const body = new Path2D(silhouettes[shape] || silhouettes.custom);
    const base = new Path2D("M18 42 H42 Q48 43 49 47 L50 50 Q50 52 47 52 H13 Q10 52 10 50 L11 47 Q12 43 18 42 Z");
    const material = pen.createLinearGradient(13, 12, 48, 45);
    material.addColorStop(0, white ? "#fffdf0" : "#485659");
    material.addColorStop(.48, white ? "#f7e7bb" : "#243033");
    material.addColorStop(1, white ? "#dcc188" : "#161e22");
    if (!white) {
      pen.lineWidth = 5.3;
      pen.strokeStyle = "#f1e5c6";
      pen.stroke(body);
      pen.stroke(base);
    }
    for (const path of [body, base]) {
      pen.fillStyle = textured ? material : fill;
      pen.fill(path);
      if (textured) {
        pen.save();
        pen.clip(path);
        pen.strokeStyle = white ? "#fff8dd70" : "#cbd5a836";
        pen.lineWidth = .45;
        for (let grain = -15; grain < 45; grain += 3) {
          pen.stroke(new Path2D("M11 " + grain + " Q26 " + (grain + 14) + " 53 " + (grain + 18)));
        }
        pen.restore();
      }
      pen.strokeStyle = edge;
      pen.lineWidth = white ? 3.15 : 2.35;
      pen.stroke(path);
    }
    pen.strokeStyle = detail;
    pen.lineWidth = 1.75;
    if (details[shape]) pen.stroke(new Path2D(details[shape]));
    if (textured) pen.stroke(new Path2D("M16 47 H44"));
    if (!silhouettes[type]) {
      pen.fillStyle = white ? "#4c473b" : "#eee8d2";
      if (type === "marshal" || type === "archbishop") {
        pen.fill(new Path2D("M21 31 H39 V42 H21 Z"));
      }
      pen.font = type === "marshal" || type === "archbishop" ? "bold 8.5px sans-serif" : "bold 12px sans-serif";
      pen.textAlign = "center";
      if (type === "marshal" || type === "archbishop") pen.fillStyle = fill;
      pen.fillText(definition.mark, 30, type === "marshal" || type === "archbishop" ? 39.5 : 29);
    }
    art.set(key, canvas.toDataURL());
  }
  const img = document.createElement("img");
  img.className = "piece";
  img.src = art.get(key);
  img.alt = "";
  img.draggable = false;
  return img;
}

function squareName(index, position) {
  const { size, height } = position;
  return String.fromCharCode(97 + index % size) + (height - Math.floor(index / size));
}

function isComputer(side) {
  const mode = $("opponent").value;
  return mode === side || mode === "both";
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
  const check = !draft && chess.inCheck(game) ? chess.kingSquare(game, turn) : -1;
  const destinations = new Map(targets.map(move => [move.castle?.byRook ? move.castle.from : move.to, move]));
  const fragment = document.createDocumentFragment();
  board.style.setProperty("--size", size);
  $("board-row").style.setProperty("--files", size);
  $("board-row").style.setProperty("--ranks", height);
  $("board-row").classList.toggle("tall", height > size);
  board.dataset.mode = draft ? "setup" : "play";
  $("board-size").textContent = size + " × " + height;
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
      cell.append(icon(position, piece.type, piece.side));
    }
    cell.classList.toggle("active-square", index === selected);
    cell.classList.toggle("last-square", latest?.from === index || latest?.to === index ||
      latest?.castle?.from === index || latest?.castle?.to === index || latest?.captureAt === index);
    cell.classList.toggle("in-check", check === index);
    cell.classList.toggle(piece ? "capture-square" : "target-square", destinations.has(index));
    const special = destinations.get(index);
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
  const shown = displayEvaluator?.display(game, result, () => activeEngine.evaluate(game), terminal)
    || result || { score: activeEngine.evaluate(game), winner: null };
  const { score, winner } = shown;
  bar.dataset.source = shown.displayModel || "engine";
  const whiteShare = winner ? (winner === "white" ? 100 : 0) :
    50 + 50 * Math.tanh(score / 650);
  const label = Math.abs(score / 100).toFixed(1);
  const leader = winner || (score < -4 ? "black" : score > 4 ? "white" : null);
  const side = leader === "white" ? "White" : "Black";
  bar.classList.toggle("inactive", Boolean(draft));
  bar.setAttribute("aria-hidden", String(Boolean(draft)));
  bar.style.setProperty("--white-share", whiteShare + "%");
  bar.classList.toggle("white-leads", leader === "white");
  bar.classList.toggle("large-score", !winner && label.length > 3);
  const description = winner ? side + " has mate" :
    leader ? side + " leads by " + label + " pawns" : "Even position";
  bar.setAttribute("aria-label", "Engine evaluation: " + description);
  bar.title = description;
  $("eval-score").textContent = winner ? "M" : label;
}

function render() {
  showBoard();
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
      "Computer searched " + engineDepth + (engineDepth === 1 ? " ply." : " plies.");
  $("undo").disabled = history.length === 0;
  $("pause").hidden = !both;
  $("pause").disabled = !canMove;
  $("pause").textContent = enginesPaused ? "Resume engines" : "Pause engines";
  for (const color of ["white", "black"]) $(color + "-skill-field").hidden = !isComputer(color);
  $("engine-settings").hidden = $("opponent").value === "none";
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
    button.title = piece.name;
    button.setAttribute("aria-label", piece.name);
    button.setAttribute("aria-pressed", String(type === paletteType));
    if (type === "erase") button.textContent = "⌫";
    else button.append(icon(draft, type, paletteSide));
    return button;
  }));
  if (focused) palette.querySelector('[data-type="' + focused + '"]')?.focus();
  $("edit-piece").hidden = !paletteType.startsWith("custom-");
  $("placement-hint").textContent = paletteType === "erase" ?
    "Eraser selected. Choose a square to clear it." :
    "Select a square to place " + paletteSide + " " + draft.pieces[paletteType].name + ". Click it again to remove it.";
  $("setup-message").textContent = chess.setupError(draft) ||
    "Ready to play. Resizing keeps a1 fixed and crops pieces outside the new board.";
}

function clearSelection() {
  selected = null;
  targets = [];
}

function stopComputer() {
  clearTimeout(computerTimer);
  if (computerWorker?.onmessage) {
    computerWorker.terminate();
    computerWorker = null;
  }
  const deepSelected = ["white", "black"].some(side => isComputer(side) && $(side + "-skill").value === "deep");
  deepWorkers.forEach((worker, index) => {
    if (worker?.onmessage || (worker && !deepSelected)) {
      worker.terminate();
      deepWorkers[index] = null;
    }
  });
}

function scheduleComputer() {
  stopComputer();
  if (draft || enginesPaused || repeatCount() >= 3 || !chess.legalMoves(game, null, undefined, true).length) return;
  const computerTurn = isComputer(game.turn);
  if (!computerTurn && evaluation) return;
  const started = performance.now();
  const position = game;
  const engine = activeEngine;
  const options = computerTurn ? { skill: $(game.turn + "-skill").value } :
    { maxDepth: 3, milliseconds: 190, quietDepth: 1 };
  const rootCount = options.skill === "deep" ? chess.legalMoves(position).length : null;
  if (rootCount === 1) options.skill = "quick";
  options.repeatedPositions = [...positions].filter(([, count]) => count >= 2).map(([key]) => key);
  const finish = result => {
    if (engine !== activeEngine || position !== game) return;
    if (computerTurn && result.move) {
      const delay = Number($("engine-speed").value) - (performance.now() - started);
      computerTimer = setTimeout(() => play(result.move, result), Math.max(0, delay));
    } else {
      evaluation = { ...result, analysis: !computerTurn && engine === trained };
      renderEvaluation(evaluation);
    }
  };
  const fallback = () => engine.search(position, options.skill === "deep" ? { ...options, skill: "strong" } : options);
  const recover = () => {
    if (workerUnavailable) return;
    workerUnavailable = true;
    stopComputer();
    finish(fallback());
  };
  if (!workerUnavailable) {
    try {
      workerUrl ||= URL.createObjectURL(new Blob([engine.workerSource()], { type: "text/javascript" }));
      if (options.skill === "deep") {
        const count = Math.min(4, Math.max(1, Math.floor((navigator.hardwareConcurrency || 4) / 2)), rootCount);
        const results = Array(count);
        let complete = 0;
        for (let index = 0; index < count; index++) {
          const worker = deepWorkers[index] ||= new Worker(workerUrl);
          worker.onmessage = event => {
            worker.onmessage = null;
            results[index] = event.data;
            if (++complete === count) finish(engine.selectRootResult(results, position.turn));
          };
          worker.onerror = recover;
          worker.postMessage({ position, options: { ...options, rootPart: { index, count } } });
        }
        return;
      }
      computerWorker ||= new Worker(workerUrl);
      computerWorker.onmessage = event => {
        computerWorker.onmessage = null;
        finish(event.data);
      };
      computerWorker.onerror = recover;
      computerWorker.postMessage({ position, options });
      return;
    } catch {
      workerUnavailable = true;
      stopComputer();
    }
  }
  computerTimer = setTimeout(() => finish(fallback()), 25);
}

function play(move, result = null) {
  evaluation = result?.depth ? result : null;
  engineDepth = result?.depth ?? null;
  const undo = chess.make(game, move);
  recordPosition(1);
  const { side, type } = undo.piece;
  const mark = game.pieces[type].mark;
  const from = squareName(move.from, game);
  const to = squareName(move.to, game);
  const moveName = move.castle ? (move.castle.step > 0 ? "O-O" : "O-O-O") : move.pass ? mark + " " + from + " ⟳" :
    mark + " " + from + (undo.captured ? " × " : " → ") + to +
    (move.captureAt !== undefined ? " e.p." : "") +
    (move.promote ? " = " + game.pieces[move.promotion || "queen"].mark : "");
  const notation = (side === "white" ? "White " : "Black ") + moveName +
    (chess.inCheck(game) ? "+" : "");
  history.push({ move, undo, notation });
  clearSelection();
  render();
  scheduleComputer();
}

function newGame(position) {
  start = structuredClone(position);
  game = structuredClone(start);
  positions = new Map([[chess.positionKey(game), 1]]);
  history.length = 0;
  $("move-list").replaceChildren();
  engineDepth = null;
  evaluation = null;
  draft = null;
  clearSelection();
  render();
  scheduleComputer();
}

function choosePromotion(moves) {
  const dialog = $("promotion-dialog");
  $("promotion-choices").replaceChildren(...moves.map(move => {
    const type = move.promotion || "pawn";
    const button = document.createElement("button");
    button.append(icon(game, type, game.turn), type === "pawn" ? "Keep pawn" : game.pieces[type].name);
    button.addEventListener("click", () => {
      dialog.close();
      play(move);
    });
    return button;
  }));
  dialog.showModal();
}

board.addEventListener("click", event => {
  const square = event.target.closest(".square");
  if (!square) return;
  const index = Number(square.dataset.index);
  if (draft) {
    const piece = draft.board[index];
    draft.board[index] = paletteType === "erase" || (piece?.type === paletteType && piece.side === paletteSide) ?
      null : { type: paletteType, side: paletteSide };
    draft.castles = draft.castles.filter(right => right.king !== index && right.rook !== index);
    draft.enPassant = null;
    render();
    return;
  }
  if (isComputer(game.turn) || repeatCount() >= 3) return;
  const moves = targets.filter(move => (move.castle?.byRook ? move.castle.from : move.to) === index);
  if (moves.length) {
    if (moves.length === 1) play(moves[0]);
    else choosePromotion(moves);
    return;
  }
  if (index !== selected && game.board[index]?.side === game.turn) {
    selected = index;
    targets = chess.legalMoves(game, index);
  } else clearSelection();
  showBoard();
});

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
  enginesPaused = false;
  clearSelection();
  render();
  scheduleComputer();
});
const modelControl = $("engine-model");
modelControl.value = model;
modelControl.querySelector('option[value="trained"]').disabled = !trained;
modelControl.addEventListener("change", () => {
  const choice = modelControl.value === "trained" && trained ? "trained" : "original";
  if (choice === model) return;
  stopComputer();
  computerWorker?.terminate();
  computerWorker = null;
  deepWorkers.forEach(worker => worker?.terminate());
  deepWorkers.length = 0;
  if (workerUrl) URL.revokeObjectURL(workerUrl);
  workerUrl = undefined;
  workerUnavailable = false;
  model = choice;
  activeEngine = model === "trained" ? trained : chess;
  try { localStorage.setItem(modelPreference, model); } catch {}
  engineDepth = null;
  evaluation = null;
  render();
  scheduleComputer();
});
for (const control of ["white-skill", "black-skill", "engine-speed"]) {
  $(control).addEventListener("change", scheduleComputer);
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
  const next = chess.resize(draft, $("size").valueAsNumber, $("height").valueAsNumber);
  const lost = draft.board.filter(Boolean).length - next.board.filter(Boolean).length;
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
  remove.addEventListener("click", () => row.remove());
  $("rules").append(row);
}

function openPiece(type) {
  editingType = type;
  const piece = draft.pieces[type];
  $("piece-title").textContent = piece ? "Edit custom piece" : "Custom piece";
  $("piece-name").value = piece?.name || "";
  $("piece-mark").value = piece?.mark || "";
  $("piece-value").value = piece ? piece.value / 100 : 3;
  $("piece-error").textContent = "";
  $("rules").replaceChildren();
  for (const rule of piece?.rules || [undefined]) addRule(rule);
  $("piece-dialog").showModal();
}

$("custom").addEventListener("click", () => openPiece(null));
$("edit-piece").addEventListener("click", () => openPiece(paletteType));
$("close-dialog").addEventListener("click", () => $("piece-dialog").close());
$("add-rule").addEventListener("click", () => addRule());
$("piece-form").addEventListener("submit", event => {
  event.preventDefault();
  const rules = [...$("rules").children].map(row => {
    const [movement, right, forward, use] = row.children;
    return { type: movement.value, dx: right.valueAsNumber, dy: forward.valueAsNumber, mode: use.value };
  });
  try {
    const definition = chess.definePiece($("piece-name").value, $("piece-mark").value, $("piece-value").valueAsNumber, rules);
    paletteType = editingType || "custom-" + nextType++;
    draft.pieces[paletteType] = definition;
    $("piece-dialog").close();
    render();
  } catch (error) {
    $("piece-error").textContent = error.message;
  }
});

const legend = [["camel", "Leaps three squares along one axis and one along the other."],
  ["marshal", "Moves like either a knight or a rook."],
  ["archbishop", "Moves like either a knight or a bishop."],
  ["amazon", "Moves like either a knight or a queen."],
  ["maharaja", "A royal piece that moves like either a knight or a queen."],
  ["twin", "Moves like a queen or knight and can leap two squares in any queen direction."],
  ["wizard", "Moves one square diagonally or leaps two squares horizontally or vertically."],
  ["champion", "Moves like a king or leaps two squares diagonally."],
  ["buffalo", "Combines knight, camel and zebra leaps."],
  ["rose", "Takes successive knight leaps along an octagon, stopping at a blocker."],
  ["wazir", "Moves one square horizontally or vertically."],
  ["ferz", "Moves one square diagonally."],
  ["dabbaba", "Leaps exactly two squares horizontally or vertically."],
  ["alfil", "Leaps exactly two squares diagonally."],
  ["zebra", "Leaps three squares along one axis and two along the other."],
  ["commoner", "Moves like a king and can be captured."],
  ["nightrider", "Repeats a knight leap in the same direction until a landing square is blocked."],
  ["grasshopper", "Moves along a queen line and lands one square beyond the first piece."]];
for (const [type, description] of legend) {
  const item = document.createElement("div");
  const text = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = start.pieces[type].name;
  text.append(title, description);
  item.append(icon(start, type, "white"), text);
  $("fairy-legend").append(item);
}
document.querySelector(".brand-icon").append(icon(start, "knight", "white"));
render();
scheduleComputer();
