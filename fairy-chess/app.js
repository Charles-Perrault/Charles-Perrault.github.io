"use strict";

const chess = globalThis.FairyChess;
const trained = globalThis.FairyTrainedWeights ? chess.withWeights(...globalThis.FairyTrainedWeights) : null;
const tierEngines = globalThis.FairyTierModels ? chess.createTierEngines(globalThis.FairyTierModels) : null;
const modelPreference = "fairy-chess-engine-model";
function engineForModel(name) {
  if (tierEngines?.[name]) return tierEngines[name];
  return name === "trained" && trained ? trained : chess;
}
let model = trained ? "trained" : "original";
try {
  const saved = localStorage.getItem(modelPreference);
  if (saved === "original" || tierEngines?.[saved]) model = saved;
} catch {}
let activeEngine = engineForModel(model);
const $ = id => document.getElementById(id);
const board = $("board");
const history = [];
let start = chess.starter();
let game = structuredClone(start);
let positions = new Map([[chess.positionKey(game), 1]]);
let draft = null;
let selected = null;
let targets = [];
let computerTimer;
let computerWorker;
let computerWatchdog;
let cancelComputer;
let workerUrl;
let workerUnavailable = false;
let engineDepth = null;
let evaluation = null;
let evalUnavailable = false;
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

function icon(position, type, side) {
  const img = document.createElement("img");
  img.className = "piece";
  img.src = globalThis.FairyPieceArt.source(type, side, position.pieces[type].mark);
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
  if (draft || enginesPaused || repeatCount() >= 3) return;
  const computerTurn = isComputer(game.turn);
  if (!computerTurn && evaluation?.depth >= 4 && !evaluation.winner) return;
  const started = typeof turnStart === "number" ? turnStart : performance.now();
  const fallbackMove = chess.legalMoves(game, null, undefined, true)[0];
  if (!fallbackMove) return;
  const position = game;
  const engine = activeEngine;
  const options = computerTurn ? { skill: $(game.turn + "-skill").value, reportEvaluation: true } :
    { maxDepth: 7, milliseconds: 675, quietDepth: 1, reportEvaluation: true };
  options.repeatedPositions = [...positions].filter(([, count]) => count >= 2).map(([key]) => key);
  evalUnavailable = false;
  if (!evaluation) renderEvaluation();
  let settled = false;
  let bestSoFar = null;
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
    if (computerTurn) {
      const chosen = result?.move ? result : { move: fallbackMove, depth: 0 };
      const apply = () => {
        if (cancelComputer && position === game && engine === activeEngine) play(chosen.move, chosen);
      };
      const activeTier = engine.tierSpec;
      const rawPace = Number($("engine-speed").value) || 0;
      const pace = emergency ? 0 : Math.min(activeTier ? activeTier.budgetMs : 850, rawPace);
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
  evalUnavailable = false;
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
  scheduleComputer(turnStart);
}

function newGame(position) {
  start = structuredClone(position);
  game = structuredClone(start);
  positions = new Map([[chess.positionKey(game), 1]]);
  history.length = 0;
  $("move-list").replaceChildren();
  engineDepth = null;
  evaluation = null;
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
  evalUnavailable = false;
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
