export const LAYOUT_HINTS = {
  fairy: "Default 12×12 Fairy Chess with Camels, Chancellors, and Archbishops.",
  classic: "Standard 8×8 orthodox chess.",
  "960": "Shuffle the orthodox back rank with opposite-color bishops and a king between its rooks.",
  fairy960: "Set width and height from 4 to 24, then roll a mirrored back rank with one king per side.",
  duel: "A 6×6 handicap: White's lone Maharaja and pawn against Black's reduced army.",
  maharaja: "Maharaja & Sepoys: a lone royal Maharaja against Black's classic army.",
  twins: "White has a classic army; Black has two Grand Maharajas and wins by capturing the king.",
  almost: "8×8 chess with Chancellors in place of Queens.",
  grand: "Freeling’s 10×10 layout with separate rook and pawn ranks, early promotion, and no castling.",
  big: "Betza’s 16×16 layout with 64 pieces and the circular-moving Rose.",
  crossing: "An open 8×8 layout with Roses, Nightriders, and Grasshoppers.",
  citadel: "A grand 24×24 layout with 96 pieces."
};

export const FAIRY_LEGEND = [
  ["megaKnight", "Occupies 2×2 squares with 2 HP. Leaps 2×4 and captures across its landing area."],
  ["vanguard", "Forward 7×8 clear-path zone (shortest monotone king steps, no jumping), unlimited sideways slide, and 1-rank backward king step."],
  ["camel", "Leaps 3×1 squares."],
  ["marshal", "Moves like a knight or rook (Chancellor)."],
  ["archbishop", "Moves like a knight or bishop."],
  ["amazon", "Moves like a knight or queen."],
  ["maharaja", "Royal piece moving like a knight or queen."],
  ["twin", "Grand Maharaja: queen + knight + 2-square leaps."],
  ["wizard", "1 square diagonally or 2 squares orthogonally."],
  ["champion", "King step or 2 squares diagonally."],
  ["buffalo", "Combines knight, camel, and zebra leaps."],
  ["rose", "Successive knight leaps along an octagon."],
  ["wazir", "1 square horizontally or vertically."],
  ["ferz", "1 square diagonally."],
  ["dabbaba", "Leaps 2 squares orthogonally."],
  ["alfil", "Leaps 2 squares diagonally."],
  ["zebra", "Leaps 3×2 squares."],
  ["commoner", "Moves like a king and can be captured."],
  ["nightrider", "Repeats knight leaps along a line."],
  ["grasshopper", "Hops over one piece along a queen line."]
];

export function squareName(index, position) {
  const { size, height = size } = position;
  return String.fromCharCode(97 + (index % size)) + (height - Math.floor(index / size));
}

export function createGameController(onChange) {
  const chess = globalThis.FairyChess;
  if (!chess) throw new Error("FairyChess engine failed to load.");

  const trained = globalThis.FairyTrainedWeights
    ? chess.withWeights(...globalThis.FairyTrainedWeights)
    : null;
  const displayEvaluator = globalThis.FairyEvalDisplay?.create(
    globalThis.FairyDisplayModel,
    chess,
    trained
  );

  const state = {
    model: trained ? "trained" : "original",
    opponent: "black", // "black" | "white" | "none" | "both"
    whiteSkill: "club",
    blackSkill: "club",
    engineSpeed: 900,
    enginesPaused: false,
    start: chess.starter("classic"),
    game: null,
    draft: null,
    positions: new Map(),
    history: [],
    captured: { white: [], black: [] },
    selected: null,
    targets: [],
    pendingPromotionMoves: null,
    engineDepth: null,
    evaluation: null,
    lastMoveAnimation: null,
    paletteSide: "white",
    paletteType: "pawn",
    nextCustomId: 1
  };

  let activeEngine = state.model === "trained" ? trained : chess;
  let computerTimer = null;
  let computerWorker = null;
  const deepWorkers = [];
  let workerUrl = null;
  let workerUnavailable = false;

  function emit(reason = "update") {
    onChange(getSnapshot(), reason);
  }

  function isComputer(side) {
    return state.opponent === side || state.opponent === "both";
  }

  function repeatCount() {
    return state.positions.get(chess.positionKey(state.game)) ?? 0;
  }

  function recordPosition(delta) {
    const key = chess.positionKey(state.game);
    const count = (state.positions.get(key) ?? 0) + delta;
    if (count > 0) state.positions.set(key, count);
    else state.positions.delete(key);
  }

  function stopComputer() {
    clearTimeout(computerTimer);
    computerTimer = null;
    if (computerWorker?.onmessage) {
      computerWorker.terminate();
      computerWorker = null;
    }
    const deepSelected = ["white", "black"].some(
      side => isComputer(side) && state[side + "Skill"] === "deep"
    );
    deepWorkers.forEach((w, i) => {
      if (w?.onmessage || (w && !deepSelected)) {
        w.terminate();
        deepWorkers[i] = null;
      }
    });
  }

  function clearSelection() {
    state.selected = null;
    state.targets = [];
    state.pendingPromotionMoves = null;
  }

  function getDisplayEval() {
    const check = chess.inCheck(state.game);
    const winner = chess.goalWinner(state.game);
    const repetition = repeatCount() >= 3;
    const canMove = !repetition && chess.legalMoves(state.game, null, undefined, true).length > 0;
    const terminal = !canMove;
    const baseEval = canMove
      ? state.evaluation
      : { score: 0, winner: winner || (!repetition && check ? chess.opposite(state.game.turn) : null) };
    const shown = displayEvaluator?.display(state.game, baseEval, () => activeEngine.evaluate(state.game), terminal)
      || baseEval
      || { score: activeEngine.evaluate(state.game), winner: null };
    const whiteShare = shown.winner
      ? (shown.winner === "white" ? 100 : 0)
      : 50 + 50 * Math.tanh(shown.score / 650);
    return {
      score: shown.score,
      winner: shown.winner,
      whiteShare,
      label: shown.winner ? "M" : Math.abs(shown.score / 100).toFixed(1),
      leader: shown.winner || (shown.score < -4 ? "black" : shown.score > 4 ? "white" : null),
      source: shown.displayModel || "engine"
    };
  }

  function getStatus() {
    if (state.draft) {
      const err = chess.setupError(state.draft);
      return {
        headline: "Setup Mode",
        detail: err || "Ready to play. Click a square to place or remove pieces.",
        canMove: false,
        thinking: false,
        checkSquare: -1,
        setupError: err
      };
    }
    const check = chess.inCheck(state.game);
    const winner = chess.goalWinner(state.game);
    const repetition = repeatCount() >= 3;
    const canMove = !repetition && chess.legalMoves(state.game, null, undefined, true).length > 0;
    const side = state.game.turn === "white" ? "White" : "Black";
    const opp = chess.opposite(state.game.turn) === "white" ? "White" : "Black";
    const thinking = canMove && isComputer(state.game.turn) && !state.enginesPaused;
    const headline = canMove
      ? (thinking ? `${side} is thinking…` : `${side} to move`)
      : winner
        ? `${winner === "white" ? "White" : "Black"} wins by capture`
        : repetition
          ? "Draw by repetition"
          : check
            ? `${opp} wins by checkmate`
            : "Draw by stalemate";
    const detail = !canMove
      ? "Game over. Undo or restart to play again."
      : state.opponent === "both" && state.enginesPaused
        ? "Engines paused."
        : check
          ? `${side} is in check.`
          : state.engineDepth === null
            ? "Pick up or click a piece to see its legal moves."
            : `Engine searched ${state.engineDepth} ${state.engineDepth === 1 ? "ply" : "plies"}.`;
    return {
      headline,
      detail,
      canMove,
      thinking,
      checkSquare: check ? chess.kingSquare(state.game, state.game.turn) : -1,
      setupError: ""
    };
  }

  function scheduleComputer() {
    stopComputer();
    if (state.draft || state.enginesPaused || repeatCount() >= 3) return;
    if (!chess.legalMoves(state.game, null, undefined, true).length) return;
    const computerTurn = isComputer(state.game.turn);
    if (!computerTurn && state.evaluation) return;

    const started = performance.now();
    const position = state.game;
    const engine = activeEngine;
    const options = computerTurn
      ? { skill: state[state.game.turn + "Skill"] }
      : { maxDepth: 3, milliseconds: 180, quietDepth: 1 };
    const rootCount = options.skill === "deep" ? chess.legalMoves(position).length : null;
    if (rootCount === 1) options.skill = "quick";
    options.repeatedPositions = [...state.positions]
      .filter(([, count]) => count >= 2)
      .map(([key]) => key);

    const finish = result => {
      if (engine !== activeEngine || position !== state.game) return;
      if (computerTurn && result?.move) {
        const delay = Math.max(0, state.engineSpeed - (performance.now() - started));
        computerTimer = setTimeout(() => playMove(result.move, result), delay);
      } else if (result) {
        state.evaluation = { ...result, analysis: !computerTurn && engine === trained };
        emit("eval");
      }
    };

    const fallback = () =>
      engine.search(position, options.skill === "deep" ? { ...options, skill: "strong" } : options);

    const recover = () => {
      if (workerUnavailable) return;
      workerUnavailable = true;
      stopComputer();
      finish(fallback());
    };

    if (!workerUnavailable && typeof Worker !== "undefined") {
      try {
        workerUrl ||= URL.createObjectURL(
          new Blob([engine.workerSource()], { type: "text/javascript" })
        );
        if (options.skill === "deep") {
          const count = Math.min(4, Math.max(1, Math.floor((navigator.hardwareConcurrency || 4) / 2)), rootCount);
          const results = Array(count);
          let complete = 0;
          for (let index = 0; index < count; index++) {
            const w = (deepWorkers[index] ||= new Worker(workerUrl));
            w.onmessage = ev => {
              w.onmessage = null;
              results[index] = ev.data;
              if (++complete === count) finish(engine.selectRootResult(results, position.turn));
            };
            w.onerror = recover;
            w.postMessage({ position, options: { ...options, rootPart: { index, count } } });
          }
          return;
        }
        computerWorker ||= new Worker(workerUrl);
        computerWorker.onmessage = ev => {
          computerWorker.onmessage = null;
          finish(ev.data);
        };
        computerWorker.onerror = recover;
        computerWorker.postMessage({ position, options });
        return;
      } catch {
        workerUnavailable = true;
        stopComputer();
      }
    }
    computerTimer = setTimeout(() => finish(fallback()), 30);
  }

  function playMove(move, result = null) {
    state.evaluation = result?.depth ? result : null;
    state.engineDepth = result?.depth ?? null;
    const undo = chess.make(state.game, move);
    recordPosition(1);
    if (undo.captured) {
      state.captured[undo.captured.side].push(undo.captured.type);
    }
    const { side, type } = undo.piece;
    const mark = state.game.pieces[type]?.mark || "?";
    const from = squareName(move.from, state.game);
    const to = squareName(move.to, state.game);
    const moveName = move.castle
      ? (move.castle.step > 0 ? "O-O" : "O-O-O")
      : move.pass
        ? `${mark} ${from} ⟳`
        : `${mark} ${from}${undo.captured ? " × " : " → "}${to}` +
          (move.captureAt !== undefined ? " e.p." : "") +
          (move.promote ? ` = ${state.game.pieces[move.promotion || "queen"].mark}` : "");
    const notation = `${side === "white" ? "White" : "Black"} ${moveName}${chess.inCheck(state.game) ? "+" : ""}`;
    state.history.push({ move, undo, notation });
    state.lastMoveAnimation = { move, timestamp: performance.now() };
    clearSelection();
    emit("move");
    scheduleComputer();
    return notation;
  }

  function newGame(position) {
    stopComputer();
    state.start = structuredClone(position);
    state.game = structuredClone(state.start);
    state.positions = new Map([[chess.positionKey(state.game), 1]]);
    state.history = [];
    state.captured = { white: [], black: [] };
    state.engineDepth = null;
    state.evaluation = null;
    state.draft = null;
    state.lastMoveAnimation = null;
    clearSelection();
    emit("newGame");
    scheduleComputer();
  }

  function getMoveTargetIndex(move) {
    return move.castle?.byRook ? move.castle.from : move.to;
  }

  function resolveAnchor(position, index) {
    const p = position.board[index];
    return p && p.anchor !== undefined ? p.anchor : index;
  }

  function selectSquare(index) {
    if (state.draft) {
      const piece = state.draft.board[index];
      const same = piece?.type === state.paletteType && piece.side === state.paletteSide;
      if (state.paletteType === "erase" || same) {
        if (typeof chess.removeAt === "function") chess.removeAt(state.draft, index);
        else state.draft.board[index] = null;
      } else if (state.paletteType === "megaKnight" && typeof chess.placeMegaKnight === "function") {
        if (piece && typeof chess.removeAt === "function") chess.removeAt(state.draft, index);
        chess.placeMegaKnight(state.draft, index, state.paletteSide);
      } else {
        if (piece?.type === "megaKnight" && typeof chess.removeAt === "function") chess.removeAt(state.draft, index);
        state.draft.board[index] = { type: state.paletteType, side: state.paletteSide };
      }
      state.draft.castles = state.draft.castles.filter(r => r.king !== index && r.rook !== index);
      state.draft.enPassant = null;
      emit("setup");
      return { action: "setup-place" };
    }
    if (isComputer(state.game.turn) || repeatCount() >= 3) return { action: "blocked" };
    const moves = state.targets.filter(m => getMoveTargetIndex(m) === index);
    if (moves.length === 1) {
      const notation = playMove(moves[0]);
      return { action: "moved", notation };
    }
    if (moves.length > 1) {
      state.pendingPromotionMoves = moves;
      emit("promotion");
      return { action: "promotion", moves };
    }
    const anchor = resolveAnchor(state.game, index);
    if (anchor !== state.selected && state.game.board[anchor]?.side === state.game.turn) {
      state.selected = anchor;
      state.targets = chess.legalMoves(state.game, anchor);
      emit("select");
      return { action: "selected", count: state.targets.length, anchor };
    }
    clearSelection();
    emit("deselect");
    return { action: "deselected" };
  }

  function beginPick(fromIndex) {
    if (state.draft || isComputer(state.game.turn) || repeatCount() >= 3) return null;
    const anchor = resolveAnchor(state.game, fromIndex);
    const piece = state.game.board[anchor];
    if (!piece || piece.side !== state.game.turn) return null;
    state.selected = anchor;
    state.targets = chess.legalMoves(state.game, anchor);
    emit("pick");
    return { fromIndex: anchor, piece, targets: state.targets };
  }

  function dropPick(fromIndex, toIndex) {
    if (state.draft || fromIndex === null || toIndex === null) {
      clearSelection();
      emit("drop-cancel");
      return { action: "cancelled" };
    }
    if (fromIndex === toIndex) {
      // Keep selected for click-to-move convenience
      emit("drop-keep-selected");
      return { action: "selected" };
    }
    const moves = state.targets.filter(m => getMoveTargetIndex(m) === toIndex);
    if (moves.length === 1) {
      const notation = playMove(moves[0]);
      return { action: "moved", notation };
    }
    if (moves.length > 1) {
      state.pendingPromotionMoves = moves;
      emit("promotion");
      return { action: "promotion", moves };
    }
    clearSelection();
    emit("drop-illegal");
    return { action: "illegal" };
  }

  function choosePromotion(move) {
    if (!state.pendingPromotionMoves) return;
    state.pendingPromotionMoves = null;
    playMove(move);
  }

  function cancelPromotion() {
    state.pendingPromotionMoves = null;
    clearSelection();
    emit("promotion-cancel");
  }

  function undo() {
    const prev = state.history.pop();
    if (!prev) return false;
    stopComputer();
    recordPosition(-1);
    chess.unmake(state.game, prev.move, prev.undo);
    if (prev.undo.captured) state.captured[prev.undo.captured.side].pop();
    if (state.opponent === "both") state.enginesPaused = true;
    if (state.game.turn === state.opponent && state.history.length) {
      const human = state.history.pop();
      recordPosition(-1);
      chess.unmake(state.game, human.move, human.undo);
      if (human.undo.captured) state.captured[human.undo.captured.side].pop();
    }
    state.engineDepth = null;
    state.evaluation = null;
    state.lastMoveAnimation = null;
    clearSelection();
    emit("undo");
    scheduleComputer();
    return true;
  }

  function restart() {
    newGame(state.start);
  }

  function setOpponent(value) {
    state.opponent = value;
    state.enginesPaused = false;
    clearSelection();
    emit("settings");
    scheduleComputer();
  }

  function setSkill(side, value) {
    state[side + "Skill"] = value;
    emit("settings");
    scheduleComputer();
  }

  function setEngineSpeed(ms) {
    state.engineSpeed = Number(ms);
    emit("settings");
  }

  function setModel(choice) {
    const next = choice === "trained" && trained ? "trained" : "original";
    if (next === state.model) return;
    stopComputer();
    computerWorker?.terminate();
    computerWorker = null;
    deepWorkers.forEach(w => w?.terminate());
    deepWorkers.length = 0;
    if (workerUrl) URL.revokeObjectURL(workerUrl);
    workerUrl = null;
    workerUnavailable = false;
    state.model = next;
    activeEngine = next === "trained" ? trained : chess;
    state.engineDepth = null;
    state.evaluation = null;
    emit("model");
    scheduleComputer();
  }

  function togglePause() {
    state.enginesPaused = !state.enginesPaused;
    emit("pause");
    scheduleComputer();
  }

  function enterSetup() {
    if (state.draft) return;
    stopComputer();
    state.draft = structuredClone(state.game);
    clearSelection();
    if (!state.draft.pieces[state.paletteType]) state.paletteType = "pawn";
    emit("setup-enter");
  }

  function exitSetup() {
    if (!state.draft) return;
    state.draft = null;
    emit("setup-exit");
    scheduleComputer();
  }

  function playDraft() {
    if (!state.draft) return "";
    const err = chess.setupError(state.draft);
    if (err) {
      emit("setup-error");
      return err;
    }
    newGame(state.draft);
    return "";
  }

  function loadLayout(layout, width = 8, height = width, playImmediately = false) {
    const pieces = (state.draft || state.game).pieces;
    const pos = chess.starter(layout, width, height);
    pos.pieces = { ...pos.pieces, ...pieces };
    if (playImmediately || !state.draft) {
      newGame(pos);
    } else {
      state.draft = pos;
      emit("setup-layout");
    }
    return pos;
  }

  function resizeDraft(width, height) {
    if (!state.draft) return 0;
    const before = state.draft.board.filter(Boolean).length;
    state.draft = chess.resize(state.draft, width, height);
    const after = state.draft.board.filter(Boolean).length;
    emit("setup-resize");
    return Math.max(0, before - after);
  }

  function clearDraft() {
    if (!state.draft) return;
    state.draft = chess.empty(state.draft.size, state.draft.turn, state.draft.pieces, state.draft.height);
    emit("setup-clear");
  }

  function setDraftTurn(turn) {
    if (!state.draft) return;
    state.draft.turn = turn;
    state.draft.enPassant = null;
    emit("setup-turn");
  }

  function setPalette(side, type) {
    if (side) state.paletteSide = side;
    if (type) state.paletteType = type;
    emit("palette");
  }

  function saveCustomPiece(editingType, name, mark, value, rules) {
    const def = chess.definePiece(name, mark, value, rules);
    const target = state.draft || state.game;
    const id = editingType || `custom-${state.nextCustomId++}`;
    target.pieces[id] = def;
    state.paletteType = id;
    emit("custom-piece");
    return { id, definition: def };
  }

  function getSnapshot() {
    const position = state.draft || state.game;
    return {
      chess,
      trainedAvailable: Boolean(trained),
      position,
      isSetup: Boolean(state.draft),
      model: state.model,
      opponent: state.opponent,
      whiteSkill: state.whiteSkill,
      blackSkill: state.blackSkill,
      engineSpeed: state.engineSpeed,
      enginesPaused: state.enginesPaused,
      history: state.history,
      captured: state.captured,
      selected: state.selected,
      targets: state.targets,
      pendingPromotionMoves: state.pendingPromotionMoves,
      lastMove: state.draft ? null : state.history.at(-1)?.move || null,
      lastMoveAnimation: state.lastMoveAnimation,
      status: getStatus(),
      evalDisplay: getDisplayEval(),
      paletteSide: state.paletteSide,
      paletteType: state.paletteType
    };
  }

  function loadVanguardShowcase(playImmediately = true) {
    const pieces = (state.draft || state.game).pieces;
    const pos = chess.starter("classic");
    pos.pieces = { ...pos.pieces, ...pieces };
    // Replace Queens on d1 (59) and d8 (3) with selectable Vanguards (opt-in only)
    pos.board[59] = { type: "vanguard", side: "white" };
    pos.board[3] = { type: "vanguard", side: "black" };
    if (playImmediately || !state.draft) {
      newGame(pos);
    } else {
      state.draft = pos;
      emit("setup-layout");
    }
    return pos;
  }

  // Initialize default game (Fairy Chess 12x12, with 1-click Classic 8x8 and all preset layouts)
  newGame(chess.starter("fairy"));

  return {
    getSnapshot,
    selectSquare,
    beginPick,
    dropPick,
    choosePromotion,
    cancelPromotion,
    undo,
    restart,
    setOpponent,
    setSkill,
    setEngineSpeed,
    setModel,
    togglePause,
    enterSetup,
    exitSetup,
    playDraft,
    loadLayout,
    loadVanguardShowcase,
    resizeDraft,
    clearDraft,
    setDraftTurn,
    setPalette,
    saveCustomPiece,
    getMoveTargetIndex,
    stopComputer
  };
}
