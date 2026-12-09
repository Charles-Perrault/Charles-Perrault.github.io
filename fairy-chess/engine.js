(function createEngine(exports, weights, rectWeights, rectBaseWeights) {
  "use strict";

  const MIN_SIZE = 4;
  const MAX_SIZE = 24;
  const MATE = 10000000;
  const opposite = side => side === "white" ? "black" : "white";
  const vectors = (offsets, type = "leap") =>
    offsets.map(([dx, dy]) => ({ dx, dy, type, mode: "both" }));
  const orthogonal = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const diagonal = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
  const jumps = (short, long) => diagonal.flatMap(([x, y]) =>
    [[x * short, y * long], [x * long, y * short]]);
  const knight = vectors(jumps(1, 2));
  const rook = vectors(orthogonal, "slide");
  const bishop = vectors(diagonal, "slide");
  const adjacent = [...orthogonal, ...diagonal];
  const noSpecial = {};
  const keepPiece = [null];
  const queenPromotion = ["queen"];
  const attackPatterns = new WeakMap();
  const offsetLimit = MAX_SIZE - 1;
  const offsetIndex = (dx, dy) => ((dy + offsetLimit) << 6) + dx + offsetLimit;
  const amazon = [...rook, ...bishop, ...knight];
  const doubled = offsets => vectors(offsets.map(([x, y]) => [x * 2, y * 2]));
  const alfil = doubled(diagonal);
  const dabbaba = doubled(orthogonal);
  const roseSteps = jumps(1, 2).sort(([x, y], [u, v]) => Math.atan2(y, x) - Math.atan2(v, u));
  const classicRank = ["rook", "knight", "bishop", "queen", "king", "bishop", "knight", "rook"];
  const fairyRank = ["rook", "knight", "camel", "bishop", "marshal", "queen",
    "king", "archbishop", "bishop", "camel", "knight", "rook"];
  const standard = {
    king: { name: "King", mark: "K", value: 0, royal: true, rules: vectors(adjacent) },
    queen: { name: "Queen", mark: "Q", value: 950, rules: [...rook, ...bishop] },
    rook: { name: "Rook", mark: "R", value: 510, rules: rook },
    bishop: { name: "Bishop", mark: "B", value: 340, rules: bishop },
    knight: { name: "Knight", mark: "N", value: 320, rules: knight },
    pawn: { name: "Pawn", mark: "P", value: 100, rules: [
      { dx: 0, dy: 1, type: "leap", mode: "quiet" },
      { dx: -1, dy: 1, type: "leap", mode: "capture" },
      { dx: 1, dy: 1, type: "leap", mode: "capture" }
    ] },
    camel: { name: "Camel", mark: "C", value: 260, rules: vectors(jumps(1, 3)) },
    marshal: { name: "Chancellor", mark: "CH", value: 850, rules: [...knight, ...rook] },
    archbishop: { name: "Archbishop", mark: "AB", value: 700, rules: [...knight, ...bishop] },
    amazon: { name: "Amazon", mark: "AM", value: 1250, rules: amazon },
    maharaja: { name: "Maharaja", mark: "MJ", value: 1250, royal: true, rules: amazon },
    twin: { name: "Grand Maharaja", mark: "GM", value: 1850, rules: [...amazon, ...alfil, ...dabbaba] },
    wazir: { name: "Wazir", mark: "W", value: 160, rules: vectors(orthogonal) },
    ferz: { name: "Ferz", mark: "F", value: 150, rules: vectors(diagonal) },
    dabbaba: { name: "Dabbaba", mark: "D", value: 140, rules: dabbaba },
    alfil: { name: "Alfil", mark: "A", value: 130, rules: alfil },
    zebra: { name: "Zebra", mark: "Z", value: 270, rules: vectors(jumps(2, 3)) },
    commoner: { name: "Commoner", mark: "CM", value: 360, rules: vectors(adjacent) },
    nightrider: { name: "Nightrider", mark: "NN", value: 560, rules: vectors(jumps(1, 2), "slide") },
    grasshopper: { name: "Grasshopper", mark: "G", value: 250, rules: vectors(adjacent, "hop") },
    wizard: { name: "Wizard", mark: "WI", value: 310, rules: [...vectors(diagonal), ...dabbaba] },
    champion: { name: "Champion", mark: "CP", value: 330, rules: [...vectors(adjacent), ...alfil] },
    buffalo: { name: "Buffalo", mark: "BU", value: 670, rules: [...knight, ...vectors([...jumps(1, 3), ...jumps(2, 3)])] },
    rose: { name: "Rose", mark: "RO", value: 760, rules: [] }
  };

  function empty(size, turn = "white", pieces = { ...standard }, height = size) {
    return {
      size, height, turn, pieces, board: Array(size * height).fill(null),
      castles: [], enPassant: null, blackPromotes: true, whitePromotes: true,
      pawnHome: 1, captureRoyals: false
    };
  }

  function randomRank(size, orthodox) {
    const rank = Array(size).fill(null);
    const draw = values => values.splice(Math.floor(Math.random() * values.length), 1)[0];
    const slots = rank.map((_, index) => index);
    if (orthodox) {
      for (const parity of [0, 1]) {
        const file = draw(slots.filter(index => index % 2 === parity));
        rank[file] = "bishop";
        slots.splice(slots.indexOf(file), 1);
      }
      for (const type of ["queen", "knight", "knight"]) rank[draw(slots)] = type;
      slots.forEach((file, index) => { rank[file] = ["rook", "king", "rook"][index]; });
    } else {
      rank[draw(slots)] = "king";
      const pool = Object.keys(standard).filter(type =>
        !standard[type].royal && !["pawn", "twin", "dabbaba", "alfil", "grasshopper"].includes(type));
      for (const file of slots) rank[file] = pool[Math.floor(Math.random() * pool.length)];
    }
    return rank;
  }

  function validDimension(value) {
    return Number.isInteger(value) && value >= MIN_SIZE && value <= MAX_SIZE;
  }

  function starter(layout = "fairy", randomSize = 12, randomHeight = randomSize, attempt = 0) {
    if (layout === "duel") {
      const position = empty(6);
      position.layout = layout;
      position.blackPromotes = false;
      position.board[32] = { type: "maharaja", side: "white" };
      position.board[26] = { type: "pawn", side: "white" };
      for (const [file, type] of [[0, "rook"], [2, "king"], [3, "queen"], [5, "rook"]]) {
        position.board[file] = { type, side: "black" };
        position.board[6 + file] = { type: "pawn", side: "black" };
      }
      return position;
    }
    const fixed = {
      fairy: fairyRank,
      almost: classicRank.map(type => type === "queen" ? "marshal" : type),
      grand: [null, "knight", "bishop", "queen", "king", "marshal", "archbishop", "bishop", "knight", null],
      big: ["rook", "knight", "wizard", "champion", "bishop", "rose", "archbishop", "queen",
        "king", "marshal", "buffalo", "bishop", "champion", "wizard", "knight", "rook"],
      citadel: ["rook", "nightrider", "grasshopper", "champion", "camel", "bishop", "buffalo", "rose",
        "archbishop", "marshal", "amazon", "queen", "king", "amazon", "marshal", "archbishop",
        "rose", "buffalo", "bishop", "camel", "champion", "grasshopper", "nightrider", "rook"],
      crossing: ["rook", "nightrider", "camel", "bishop", "king", "grasshopper", "rose", "rook"]
    };
    if (layout === "fairy960" && (!validDimension(randomSize) || !validDimension(randomHeight))) {
      throw new RangeError("Board width and height must be 4–24.");
    }
    const rank = layout === "960" ? randomRank(8, true) :
      layout === "fairy960" ? randomRank(randomSize, false) : fixed[layout] || classicRank;
    if (attempt === 30) rank.forEach((type, file) => {
      if (type !== "king") rank[file] = "knight";
    });
    const size = rank.length;
    const height = layout === "fairy960" ? randomHeight : size;
    const position = empty(size, "white", undefined, height);
    position.layout = layout;
    position.pawnHome = layout === "grand" ? 2 : 1;
    for (const [side, edge, direction] of [["black", 0, 1], ["white", (height - 1) * size, -1]]) {
      if (layout === "maharaja" && side === "white") {
        position.board[edge + 4] = { type: "maharaja", side };
        position.blackPromotes = false;
        continue;
      }
      if (layout === "twins" && side === "black") {
        position.board[3] = position.board[4] = { type: "twin", side };
        position.captureRoyals = true;
        continue;
      }
      const officerRow = edge + (layout === "grand" ? direction * size : 0);
      const pawnRow = edge + direction * size * position.pawnHome;
      rank.forEach((type, col) => {
        if (type) position.board[officerRow + col] = { type, side };
        if (layout !== "crossing" || ![2, 5].includes(col)) {
          const pawnSquare = pawnRow + col + (layout === "crossing" && col === 3 ? direction * size : 0);
          position.board[pawnSquare] = { type: "pawn", side };
        }
      });
      if (layout === "grand") {
        position.board[edge] = position.board[edge + size - 1] = { type: "rook", side };
        continue;
      }
      const king = rank.indexOf("king");
      for (const [rook, step] of [[rank.indexOf("rook"), -1], [rank.lastIndexOf("rook"), 1]]) {
        if (rook < 0 || Math.sign(rook - king) !== step || size < 5) continue;
        const byRook = layout === "960" || layout === "fairy960";
        let kingTo = king + step * 2;
        if (layout === "big" || layout === "citadel" || byRook) kingTo = step < 0 ? 2 : size - 2;
        const rookTo = kingTo - step;
        position.castles.push({ side, king: edge + king, rook: edge + rook,
          kingTo: edge + kingTo, rookTo: edge + rookTo, byRook, step });
      }
    }
    if (layout === "grand") position.promotionLimits = {
      queen: 1, marshal: 1, archbishop: 1, rook: 2, bishop: 2, knight: 2
    };
    if (layout === "fairy960" && inCheck(position, "black")) return starter(layout, size, height, attempt + 1);
    return position;
  }

  function resize(position, size, height = size) {
    if (!validDimension(size) || !validDimension(height)) {
      throw new RangeError("Board width and height must be 4–24.");
    }
    const previousHeight = position.height ?? position.size;
    if (size === position.size && height === previousHeight) return position;
    const result = empty(size, position.turn, position.pieces, height);
    result.blackPromotes = position.blackPromotes;
    result.whitePromotes = position.whitePromotes;
    result.captureRoyals = position.captureRoyals;
    const width = Math.min(size, position.size);
    const rows = Math.min(height, previousHeight);
    for (let rank = 0; rank < rows; rank++) {
      for (let col = 0; col < width; col++) {
        result.board[(height - 1 - rank) * size + col] =
          position.board[(previousHeight - 1 - rank) * position.size + col];
      }
    }
    return result;
  }

  function definePiece(name, mark, value, rules) {
    if (!name.trim() || name.trim().length > 28 || !/^[A-Za-z]{1,2}$/.test(mark.trim())) {
      throw new Error("Enter a name and a one- or two-letter symbol.");
    }
    if (!Number.isInteger(value) || value < 1 || value > 100 || !rules.length) {
      throw new Error("Enter a value from 1 to 100 and add at least one movement rule.");
    }
    for (const { dx, dy, type, mode } of rules) {
      if (![dx, dy].every(n => Number.isInteger(n) && Math.abs(n) < MAX_SIZE) ||
          (dx === 0 && dy === 0) || !["leap", "slide", "hop"].includes(type) ||
          !["quiet", "capture", "both"].includes(mode) ||
          (type === "hop" && (Math.abs(dx) > 1 || Math.abs(dy) > 1))) {
        throw new Error("Leaps and slides use offsets from −23 to 23. Hops use directions from −1 to 1. Each rule must move somewhere.");
      }
    }
    return { name: name.trim(), mark: mark.trim().toUpperCase(), value: value * 100, rules };
  }

  // Visiting reachable squares also supplies attack detection. Quiet-only moves never give check.
  function visit(position, from, attack, callback) {
    const { board, size, pieces, height = size } = position;
    const { type, side } = board[from];
    const col = from % size;
    const row = Math.floor(from / size);
    const forward = side === "white" ? -1 : 1;
    const canCapture = target => target.side !== side && (position.captureRoyals || !pieces[target.type].royal);
    if (type === "rose") {
      for (const direction of [-1, 1]) {
        for (let heading = 0; heading < 8; heading++) {
          let x = col;
          let y = row;
          for (let count = 0; count < 8; count++) {
            const [dx, dy] = roseSteps[(heading + direction * count + 8) % 8];
            x += dx;
            y += dy;
            if (x < 0 || x >= size || y < 0 || y >= height) break;
            const to = y * size + x;
            const target = board[to];
            if (to === from) {
              if (!attack && callback(to, { pass: true })) return true;
            } else if ((attack || !target || canCapture(target)) && callback(to)) return true;
            if (target) break;
          }
        }
      }
    }
    for (const rule of pieces[type].rules) {
      if (attack && rule.mode === "quiet") continue;
      const dr = forward * rule.dy;
      let foundHurdle = false;
      for (let x = col + rule.dx, y = row + dr;
           x >= 0 && x < size && y >= 0 && y < height;
           x += rule.dx, y += dr) {
        const to = y * size + x;
        const target = board[to];
        if (rule.type === "hop" && !foundHurdle) {
          foundHurdle = Boolean(target);
          continue;
        }
        if (attack || (target ? canCapture(target) && rule.mode !== "quiet" : rule.mode !== "capture")) {
          if (callback(to)) return true;
        }
        if (target || rule.type !== "slide") break;
      }
    }
    if (!attack && type === "pawn" &&
        row === (side === "white" ? height - 1 - position.pawnHome : position.pawnHome)) {
      for (let distance = 1; distance <= 2; distance++) {
        const to = from + forward * size * distance;
        if (to < 0 || to >= board.length || board[to]) break;
        if (distance > 1 && callback(to)) return true;
      }
    }
    return false;
  }

  function kingSquare(position, side) {
    return position.board.findIndex(piece => piece?.side === side && position.pieces[piece.type].royal);
  }

  function enPassantCapture(position, from) {
    const { board, size, turn, enPassant } = position;
    if (!enPassant) return null;
    const captureAt = enPassant.to;
    const forward = turn === "white" ? -size : size;
    const adjust = captureAt % size - from % size;
    const target = from + forward + adjust;
    const pawn = board[captureAt];
    if (Math.abs(adjust) !== 1 || target <= Math.min(enPassant.from, captureAt) ||
        target >= Math.max(enPassant.from, captureAt) || board[target] ||
        pawn?.type !== "pawn" || pawn.side === turn) return null;
    return { target, captureAt };
  }

  function positionKey(position) {
    const { board, castles, enPassant, turn } = position;
    const arrangement = board.map(piece => piece ? piece.side[0] + piece.type : "").join(",");
    const rights = castles.map(right => right.king + ":" + right.rook).join(",");
    const capture = enPassant && board.some((piece, from) =>
      piece?.side === turn && piece.type === "pawn" && enPassantCapture(position, from) &&
      legalMoves(position, from).some(move => move.captureAt !== undefined));
    return [arrangement, turn, rights, capture ? enPassant.from + ":" + enPassant.to : ""].join("|");
  }

  function attackPattern(rules) {
    let cells = attackPatterns.get(rules);
    if (cells) return cells;
    cells = [];
    for (const rule of rules) {
      if (rule.mode === "quiet") continue;
      const hopper = rule.type === "hop";
      const last = rule.type === "leap" ? 1 : MAX_SIZE - 1;
      for (let distance = hopper ? 2 : 1; distance <= last; distance++) {
        const x = distance * rule.dx;
        const y = distance * rule.dy;
        if (Math.abs(x) > offsetLimit || Math.abs(y) > offsetLimit) break;
        const index = offsetIndex(x, y);
        cells[index] = { distance, dx: rule.dx, dy: rule.dy, hopper, next: cells[index] };
      }
    }
    attackPatterns.set(rules, cells);
    return cells;
  }

  function attacked(position, square, by, attackers = null) {
    if (square < 0) return false;
    const { board, size, pieces } = position;
    const targetX = square % size;
    const targetY = Math.floor(square / size);
    const forward = by === "white" ? -1 : 1;
    const count = attackers ? attackers.length : board.length;
    for (let i = 0; i < count; i++) {
      const from = attackers ? attackers[i] : i;
      const piece = board[from];
      if (piece?.side !== by) continue;
      if (piece.type === "rose" && visit(position, from, true, to => to === square)) return true;
      const dx = targetX - from % size;
      const dy = (targetY - Math.floor(from / size)) * forward;
      const rules = pieces[piece.type].rules;
      const paths = attackPatterns.get(rules) || attackPattern(rules);
      for (let path = paths[offsetIndex(dx, dy)]; path; path = path.next) {
        if (path.distance === 1) return true;
        const stride = path.dx + path.dy * forward * size;
        if (path.hopper && !board[square - stride]) continue;
        const clearSteps = path.distance - Number(path.hopper);
        let step = 1;
        while (step < clearSteps && !board[from + step * stride]) step++;
        if (step === clearSteps) return true;
      }
    }
    return false;
  }

  function inCheck(position, side = position.turn) {
    return !position.captureRoyals && attacked(position, kingSquare(position, side), opposite(side));
  }

  function goalWinner(position) {
    if (!position.captureRoyals) return null;
    if (kingSquare(position, "white") < 0) return "black";
    return position.board.some(piece => piece?.side === "black") ? null : "white";
  }

  function setupError(position) {
    for (const side of ["white", "black"]) {
      if (position.captureRoyals && side === "black") {
        if (goalWinner(position)) return "Place at least one Black piece.";
        continue;
      }
      if (position.board.filter(piece => piece?.side === side && position.pieces[piece.type].royal).length !== 1) {
        return "Place one royal piece (King or Maharaja) for each side.";
      }
    }
    const { board, size, turn } = position;
    if (board.some((piece, i) => piece?.type === "pawn" &&
        (piece.side === "white" ? position.whitePromotes && i < size : position.blackPromotes && i >= board.length - size))) {
      return "Place pawns before their promotion rank.";
    }
    if (inCheck(position, opposite(turn))) {
      return "The side waiting to move is in check. Change the turn or adjust the position.";
    }
    return "";
  }

  function make(position, move) {
    const { board, castles, enPassant } = position;
    const piece = board[move.from];
    const captureAt = move.captureAt ?? move.to;
    const captured = move.castle || move.pass ? null : board[captureAt];
    board[move.from] = null;
    if (move.castle) {
      const rook = board[move.castle.from];
      board[move.castle.from] = null;
      board[move.castle.to] = rook;
    } else {
      board[captureAt] = null;
    }
    board[move.to] = move.promote ? { ...piece, type: move.promotion || "queen" } : piece;
    if (castles.length && (piece.type === "king" || piece.type === "rook" || captured?.type === "rook")) {
      position.castles = castles.filter(right => right.king !== move.from &&
        right.rook !== move.from && right.rook !== captureAt);
    }
    position.enPassant = piece.type === "pawn" && Math.abs(move.from - move.to) === 2 * position.size && !move.promote ?
      { from: move.from, to: move.to } : null;
    position.turn = opposite(position.turn);
    return { piece, captured, castles, enPassant };
  }

  function unmake(position, move, undo) {
    const { board } = position;
    board[move.to] = null;
    if (move.castle) {
      const rook = board[move.castle.to];
      board[move.castle.to] = null;
      board[move.castle.from] = rook;
    } else {
      board[move.captureAt ?? move.to] = undo.captured;
    }
    board[move.from] = undo.piece;
    position.castles = undo.castles;
    position.enPassant = undo.enPassant;
    position.turn = opposite(position.turn);
  }

  function visitCastles(position, from, enemy, callback) {
    const { board } = position;
    for (const right of position.castles) {
      const { king, side, rook: rookFrom, kingTo, rookTo, byRook, step } = right;
      if (king !== from || side !== position.turn) continue;
      const rook = board[rookFrom];
      if (rook?.type !== "rook" || rook.side !== right.side) continue;
      const blocked = (a, b) => {
        for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
          if (i !== from && i !== rookFrom && board[i]) return true;
        }
        return false;
      };
      if (blocked(from, kingTo) || blocked(rookFrom, rookTo)) continue;
      let safe = true;
      if (!position.captureRoyals) {
        if (attacked(position, from, enemy)) continue;
        const kingPiece = board[from];
        const direction = Math.sign(kingTo - from);
        board[from] = null;
        for (let through = from + direction; through !== kingTo; through += direction) {
          const previous = board[through];
          board[through] = kingPiece;
          const underAttack = attacked(position, through, enemy);
          board[through] = previous;
          if (underAttack) {
            safe = false;
            break;
          }
        }
        board[from] = kingPiece;
      }
      if (safe && callback(kingTo, { castle: { from: rookFrom, to: rookTo, byRook, step } })) return;
    }
  }

  function legalMoves(position, onlyFrom = null, stop = () => {}, first = false, tactical = false) {
    const { board, size, turn, height = size } = position;
    const king = kingSquare(position, turn);
    const enemy = opposite(turn);
    const moves = [];
    if (position.captureRoyals ? goalWinner(position) : king < 0) return moves;
    // Legal probing moves only this side's pieces. Enemy candidates can lose an
    // occupant through capture (checked in attacked), but cannot gain any here.
    let attackers = null;
    if (!position.captureRoyals && !first && board.length >= 144) {
      attackers = [];
      for (let i = 0; i < board.length; i++) if (board[i]?.side === enemy) attackers.push(i);
    }
    const collect = from => {
      const piece = board[from];
      if (piece?.side !== turn) return;
      stop();
      const destinations = new Set();
      const collectMove = (to, special = noSpecial) => {
        if (!special.castle) {
          if (destinations.has(to)) return false;
          destinations.add(to);
        }
        const canPromote = piece.type === "pawn" && (turn === "white" ? position.whitePromotes : position.blackPromotes);
        const distance = canPromote ? (turn === "white" ? Math.floor(to / size) :
          height - 1 - Math.floor(to / size)) : height;
        const grand = canPromote && position.promotionLimits && distance <= 2;
        let promotions = canPromote && distance === 0 ? queenPromotion : keepPiece;
        if (grand) {
          promotions = [];
          for (const [type, limit] of Object.entries(position.promotionLimits)) {
            if (board.filter(other => other?.side === turn && other.type === type).length < limit) {
              promotions.push(type);
            }
          }
          if (distance > 0) promotions.push(null);
        }
        for (const promotion of promotions) {
          if (tactical && !promotion && (special.castle || special.pass || !board[special.captureAt ?? to])) continue;
          const move = { from, to, promote: Boolean(promotion), ...special };
          if (grand && promotion) move.promotion = promotion;
          let safe = true;
          if (!position.captureRoyals) {
            const undo = make(position, move);
            safe = !attacked(position, from === king ? to : king, enemy, attackers);
            unmake(position, move, undo);
          }
          if (safe) {
            moves.push(move);
            if (first) return true;
          }
        }
        return false;
      };
      if (visit(position, from, false, collectMove)) return;
      if (piece.type === "king" && !tactical) visitCastles(position, from, enemy, collectMove);
      if (piece.type === "pawn") {
        const capture = enPassantCapture(position, from);
        if (capture) collectMove(capture.target, { captureAt: capture.captureAt });
      }
    };
    if (onlyFrom === null) {
      for (let from = 0; from < board.length; from++) {
        collect(from);
        if (first && moves.length) break;
      }
    } else collect(onlyFrom);
    return moves;
  }

  function centrality(square, size, height) {
    const centerX = (size - 1) / 2;
    const centerY = (height - 1) / 2;
    return centerX + centerY - Math.abs(square % size - centerX) - Math.abs(Math.floor(square / size) - centerY);
  }

  function tacticalFeatures(position, input) {
    const { board, pieces, size, turn } = position;
    const white = new Int16Array(board.length);
    const black = new Int16Array(board.length);
    let activity = 0;
    for (let from = 0; from < board.length; from++) {
      const piece = board[from];
      if (!piece) continue;
      const sign = piece.side === "white" ? 1 : -1;
      const map = sign === 1 ? white : black;
      const definition = pieces[piece.type];
      const attacker = definition.royal ? 15001 : definition.value + 1;
      visit(position, from, true, to => {
        if (board[to]) {
          if (!map[to] || attacker < map[to]) map[to] = attacker;
        } else {
          activity += sign;
        }
        return false;
      });
    }
    input[22] = activity / (size * 7);
    const toMove = turn === "white" ? 1 : -1;
    for (let at = 0; at < board.length; at++) {
      const piece = board[at];
      if (!piece) continue;
      const sign = piece.side === "white" ? 1 : -1;
      const threat = (sign === 1 ? black : white)[at];
      if (!threat) continue;
      const support = (sign === 1 ? white : black)[at];
      const definition = pieces[piece.type];
      const active = sign !== toMove;
      if (definition.royal) {
        input[27] -= sign;
        continue;
      }
      const value = Math.min(1100, definition.value);
      const net = Math.max(0, value - (support ? threat - 1 : 0)) / 650;
      const index = active ? 23 : 24;
      input[index] = -sign * Math.max(Math.abs(input[index]), net);
      if (!support) input[25] -= sign * value / 900;
      input[26] -= sign * net;
      if (active) input[28] += toMove * net;
    }
  }

  // Inputs are signed for White. Flipping the colors negates the vector.
  function features(position, ranged, tactics = true) {
    const { board, size, pieces, height = size } = position;
    const input = Array(tactics ? 29 : 22).fill(0);
    const whitePawns = Array(size).fill(0);
    const blackPawns = Array(size).fill(0);
    let material = 0;
    let total = 0;
    let whiteKing = -1;
    let blackKing = -1;
    let whiteForce = 0;
    let blackForce = 0;
    const extent = height - 1;
    const scale = (size + height - 2) / 2;
    for (let square = 0; square < board.length; square++) {
      const piece = board[square];
      if (!piece) continue;
      const definition = pieces[piece.type];
      const white = piece.side === "white";
      const sign = white ? 1 : -1;
      const row = Math.floor(square / size);
      const progress = white ? extent - row : row;
      const center = centrality(square, size, height) / scale;
      const value = definition.value;
      material += sign * value;
      if (piece.type === "king") {
        if (white) whiteKing = square;
        else blackKing = square;
        input[12] += sign * center;
        input[13] += sign * progress / extent;
        continue;
      }
      if (piece.type === "pawn") {
        const file = square % size;
        const advance = Math.max(0, progress - position.pawnHome) / Math.max(1, extent - position.pawnHome);
        (white ? whitePawns : blackPawns)[file] |= 1 << row;
        input[2] += sign / 4;
        input[3] += sign * advance;
        input[4] += sign * advance * advance;
        input[5] += sign * center / 4;
        const next = square + (white ? -size : size);
        if (row > 0 && row < extent && !board[next]) input[6] += sign * advance;
        total += sign * (advance * 36 + advance * advance * 32 + center * 9);
        continue;
      }
      if (!definition.royal) {
        if (white) whiteForce += value;
        else blackForce += value;
      }
      const longRange = ranged ? ranged[piece.type] :
        definition.rules.some(rule => rule.type === "slide" || rule.type === "hop");
      const developed = progress > 0;
      input[longRange ? 7 : 8] += sign / 4;
      input[longRange ? 9 : 10] += sign * center;
      input[11] += sign * Number(developed) / 4;
      input[14] += sign * Number(piece.type === "maharaja" || piece.type === "twin");
      input[15] += sign * Number(piece.type === "queen" || piece.type === "amazon");
      total += sign * (center * (longRange ? 18 : 28) + Number(developed) * (longRange ? 3 : 9));
    }
    for (let file = 0; file < size; file++) {
      for (const white of [true, false]) {
        const own = white ? whitePawns : blackPawns;
        const their = white ? blackPawns : whitePawns;
        const pawns = own[file];
        if (!pawns) continue;
        const sign = white ? 1 : -1;
        const neighbors = (own[file - 1] || 0) | (own[file + 1] || 0);
        const blockers = (their[file - 1] || 0) | their[file] | (their[file + 1] || 0);
        if (!neighbors) input[16] += sign / 4;
        if (pawns & (pawns - 1)) input[17] += sign / 4;
        const front = white ? 31 - Math.clz32(pawns & -pawns) : 31 - Math.clz32(pawns);
        const ahead = white ? (1 << front) - 1 : ~((1 << (front + 1)) - 1);
        if (!(blockers & ahead) && (white ? position.whitePromotes : position.blackPromotes)) {
          const advance = (white ? extent - front : front) / extent;
          input[18] += sign * advance;
          total += sign * (14 + 28 * advance);
        }
      }
    }
    const phase = Math.min(1, (whiteForce + blackForce) / (size * 620));
    if (whiteKing >= 0 && blackKing >= 0 && !position.captureRoyals) {
      const shelter = (king, pawns, forward) => {
        const file = king % size;
        const row = Math.floor(king / size) + forward;
        const cover = 1 << row;
        return ((pawns[file - 1] & cover ? 1 : 0) + (pawns[file] & cover ? 1 : 0) +
          (pawns[file + 1] & cover ? 1 : 0)) / 3;
      };
      input[19] = (shelter(whiteKing, whitePawns, -1) - shelter(blackKing, blackPawns, 1)) * phase;
      input[20] = input[12] * (1 - phase);
      total += 33 * input[19] - 22 * phase * input[12] + 32 * input[20];
      // A technically won ending needs a drive toward the edge and an active king.
      const lead = Math.sign(material);
      if (Math.abs(material) >= 440 && Math.min(whiteForce, blackForce) < 300) {
        const weak = lead > 0 ? blackKing : whiteKing;
        const gap = Math.max(Math.abs(whiteKing % size - blackKing % size),
          Math.abs(Math.floor(whiteKing / size) - Math.floor(blackKing / size)));
        input[21] = lead * (2 - 0.8 * gap / Math.max(size - 1, extent) - 1.2 * centrality(weak, size, height) / scale);
        total += 110 * input[21];
      }
    }
    input[0] = Math.max(-2, Math.min(2, material / 1500));
    input[1] = position.turn === "white" ? 1 : -1;
    total += material - input[16] * 25 - input[17] * 30;
    if (tactics) tacticalFeatures(position, input);
    return { base: total, input };
  }

  function weightsFor(position) {
    if (position.size === (position.height ?? position.size)) return weights;
    const usesCustom = position.board.some(piece => piece && !Object.hasOwn(standard, piece.type));
    return (usesCustom ? rectWeights : rectBaseWeights) || weights;
  }

  function correction(input, model) {
    let result = 0;
    for (const neuron of model) {
      let sum = 0;
      for (let i = 1; i < neuron.length; i++) sum += neuron[i] * input[i - 1];
      result += neuron[0] * Math.tanh(sum);
    }
    return Math.max(-175, Math.min(175, result));
  }

  function evaluate(position, neural = true, ranged) {
    return evaluateFeatures(position, features(position, ranged, false), neural ? weightsFor(position) : null);
  }

  function evaluateFeatures(position, { base, input }, model) {
    if (!model) return Math.round(base);
    if (model[0].length > 23) {
      input.length = model[0].length - 1;
      input.fill(0, 22);
      tacticalFeatures(position, input);
    }
    return Math.round(base + correction(input, model));
  }

  const levels = {
    beginner: { milliseconds: 70, maxDepth: 1, variation: 550 },
    quick: { milliseconds: 125, maxDepth: 2, quietDepth: 1 },
    club: { milliseconds: 420, maxDepth: 6, quietDepth: 2, prune: true },
    strong: { milliseconds: 700, maxDepth: 10, quietDepth: 3, prune: true },
    deep: { milliseconds: 725, maxDepth: 16, quietDepth: 3, prune: true }
  };

  // The persistent worker uses 18 bytes per slot. Checks include both 26-bit hash halves.
  function createSearchCache(log2 = 22) {
    const capacity = 2 ** log2;
    const keys = new Float64Array(capacity);
    const scores = new Int32Array(capacity);
    const moves = new Uint32Array(capacity);
    const entries = new Uint8Array(capacity);
    const ages = new Uint8Array(capacity);
    const mask = capacity - 1;
    let age = 0;
    let context;
    return {
      bytes: capacity * 18,
      begin(signature) {
        if (signature !== context) {
          entries.fill(0);
          context = signature;
        }
        age = (age + 1) & 255;
      },
      get(key) {
        const i = key & mask;
        if (!entries[i] || keys[i] !== key) return undefined;
        return { depth: entries[i] >> 2, flag: entries[i] & 3, value: scores[i], move: moves[i] };
      },
      set(key, { depth, flag, value, move }) {
        const i = key & mask;
        if (entries[i] && (entries[i] >> 2) > depth && (keys[i] === key || ages[i] === age)) return;
        keys[i] = key;
        scores[i] = value;
        moves[i] = move;
        entries[i] = (depth << 2) | flag;
        ages[i] = age;
      }
    };
  }

  function cacheHasher(position, typeCodes) {
    const { board } = position;
    const area = board.length;
    const tokens = new Uint32Array(Object.keys(typeCodes).length * area * 4);
    let seed = 0x6b632c77;
    for (let i = 0; i < tokens.length; i++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      tokens[i] = seed;
    }
    const half = 2 ** 26;
    const role = { white: 0, black: 1 };
    return () => {
      const ep = position.enPassant;
      const state = (ep ? 1 + ep.from + ep.to * area : 0) * 2 + role[position.turn];
      let low = Math.imul(state ^ 0x146ca54f, 0x9e3779b1);
      let high = Math.imul(state ^ 0x29ae871b, 0x85ebca77);
      for (const right of position.castles) {
        const key = right.king + area * (right.rook + area * right.kingTo);
        low ^= Math.imul(key ^ 0xba3d2ab4, 0x27d4eb2d) ^ Math.imul(right.rookTo + 1, 0x9e3779b1);
        high ^= Math.imul(key ^ 0x2742d593, 0x165667b1) ^ Math.imul(right.rookTo + 1, 0x85ebca77);
      }
      for (let i = 0; i < area; i++) {
        const piece = board[i];
        if (!piece) continue;
        const offset = ((typeCodes[piece.type] - 64 + role[piece.side]) * area + i) * 2;
        low ^= tokens[offset];
        high ^= tokens[offset + 1];
      }
      return (high & (half - 1)) * half + (low & (half - 1));
    };
  }

  function search(position, options = {}) {
    const { milliseconds = 350, maxDepth = 3, quietDepth = 0, variation = 0, maxNodes = Infinity,
      random = Math.random, neural = true, repeatedPositions = [], prune = false,
      neuralOrder = Boolean(options.skill), cache, onIteration } = { ...levels[options.skill], ...options };
    const deadline = performance.now() + milliseconds;
    const root = options.rootPart ?
      legalMoves(position).filter((_, i) => i % options.rootPart.count === options.rootPart.index) :
      legalMoves(position);
    if (!root.length) return { move: null, depth: 0, score: 0,
      winner: goalWinner(position) || (inCheck(position) ? opposite(position.turn) : null) };
    const expired = Symbol("search deadline");
    let nodes = 0;
    let cacheHits = 0;
    let reductions = 0;
    const stop = () => { if (performance.now() >= deadline) throw expired; };
    const { board, size, pieces, turn, height = size } = position;
    const model = neural ? weightsFor(position) : null;
    const ranged = Object.fromEntries(Object.entries(pieces).map(([type, definition]) =>
      [type, definition.rules.some(rule => rule.type === "slide" || rule.type === "hop")]));
    const table = cache || new Map();
    const quietCutoff = [];
    const typeCodes = Object.fromEntries(Object.keys(pieces).map((type, i) => [type, 64 + 2 * i]));
    const allowNullPruning = prune && (position.layout === "classic" || position.layout === "960") &&
      !position.captureRoyals && size === 8 && height === 8;
    const castleCodes = new Map(position.castles.map((right, i) => [right, 1 << i]));
    const useTable = maxDepth >= 4;
    if (cache && useTable) cache.begin(JSON.stringify([
      size, height, pieces, position.pawnHome, position.whitePromotes, position.blackPromotes,
      position.captureRoyals, position.promotionLimits, quietDepth, neural, prune, allowNullPruning,
      model === rectWeights
    ]));
    const fingerprint = cache && useTable ? cacheHasher(position, typeCodes) : () => {
      const arrangement = board.map(piece => piece ?
        String.fromCharCode(typeCodes[piece.type] + Number(piece.side === "black")) : ".").join("");
      const rights = position.castles.reduce((code, right) => code | castleCodes.get(right), 0);
      const ep = position.enPassant;
      return arrangement + position.turn[0] + rights + (ep ? ":" + ep.from + "-" + ep.to : "");
    };
    const unshiftMate = (value, ply) => Math.abs(value) > MATE - 256 ? value - Math.sign(value) * ply : value;
    const moveCode = move => move.from + move.to * 1024 +
      (move.promotion ? typeCodes[move.promotion] : 0) * 1048576 + (move.castle ? 2 ** 29 : 0) + 1;
    const value = piece => pieces[piece.type].value;
    const priority = move => {
      const captured = !move.castle && !move.pass && board[move.captureAt ?? move.to];
      const captureValue = captured && (pieces[captured.type].royal ? MATE : value(captured));
      return (captured ? 10 * captureValue - value(board[move.from]) : 0) +
        (move.promote ? pieces[move.promotion || "queen"].value : 0) +
        (move.castle ? 35 : 0) + centrality(move.to, size, height) - centrality(move.from, size, height);
    };
    const order = (moves, cached, killer) => moves.map(move => [
      priority(move) + (cached === moveCode(move) ? 200 * MATE : killer === moveCode(move) ? 150 : 0), move])
      .sort((a, b) => b[0] - a[0]).map(([, move]) => move);
    function score(depth, alpha, beta, ply, tacticalDepth = quietDepth, allowNull = true) {
      stop();
      if (++nodes > maxNodes) throw expired;
      const winner = goalWinner(position);
      if (winner) return winner === position.turn ? MATE - ply : -MATE + ply;
      const atLeaf = depth === 0;
      const key = useTable && !atLeaf ? fingerprint() : null;
      const cached = key !== null ? table.get(key) : null;
      if (cached) cacheHits++;
      if (cached && cached.depth >= depth) {
        const bound = unshiftMate(cached.value, ply);
        if (cached.flag === 0 || (cached.flag === 1 ? bound >= beta : bound <= alpha)) return bound;
      }
      const originalAlpha = alpha;
      if (allowNullPruning && allowNull && depth >= 3 && beta - alpha <= 1 && Math.abs(beta) < MATE - 256) {
        const side = position.turn;
        const heavy = board.filter(piece => piece?.side === side &&
          piece.type !== "pawn" && piece.type !== "king").length >= 3;
        if (heavy && !inCheck(position) && (side === "white" ? 1 : -1) *
            features(position, ranged, false).base >= beta + 35) {
          const ep = position.enPassant;
          position.turn = opposite(side);
          position.enPassant = null;
          let probe;
          try {
            probe = -score(depth - 3, -beta, 1 - beta, ply + 1, tacticalDepth, false);
          } finally {
            position.turn = side;
            position.enPassant = ep;
          }
          if (probe >= beta && probe < MATE - 256) {
            reductions++;
            return beta;
          }
        }
      }
      const moves = legalMoves(position, null, stop, atLeaf);
      if (!moves.length) return inCheck(position) ? -MATE + ply : 0;
      let best = -Infinity;
      let bestMove;
      let candidates = moves;
      if (atLeaf) {
        const check = tacticalDepth && inCheck(position);
        if (!check) {
          const data = features(position, ranged, false);
          const sign = position.turn === "white" ? 1 : -1;
          if (model) {
            // The model is bounded, so clear cutoffs can skip the attack maps and network.
            const baseline = Math.round(data.base) * sign;
            if (baseline - 176 >= beta) return baseline - 176;
            if (!tacticalDepth && baseline + 176 <= alpha) return baseline + 176;
          }
          const standPat = sign * evaluateFeatures(position, data, model);
          if (!tacticalDepth) return standPat;
          if (standPat >= beta) return standPat;
          best = standPat;
          alpha = Math.max(alpha, best);
        }
        candidates = legalMoves(position, null, stop, false, !check);
      }
      const canReduce = prune && depth >= 3 && !position.captureRoyals &&
        candidates.length > 7 && !inCheck(position);
      let tried = 0;
      for (const move of order(candidates, cached?.move, atLeaf ? null : quietCutoff[ply])) {
        const quiet = !move.promote && !move.castle && !move.pass && !board[move.captureAt ?? move.to];
        tried++;
        const undo = make(position, move);
        let value;
        try {
          const remaining = Math.max(depth - 1, 0);
          const horizon = atLeaf ? tacticalDepth - 1 : tacticalDepth;
          const probe = depth > 1 && bestMove && Number.isFinite(alpha);
          const reduce = probe && canReduce && tried > 7 && quiet && moveCode(move) !== quietCutoff[ply] &&
            Math.abs(alpha) < MATE - 256 && !inCheck(position);
          if (reduce) {
            reductions++;
            value = -score(remaining - 1, -alpha - 1, -alpha, ply + 1, horizon);
          }
          if (!reduce || value > alpha) {
            if (probe && alpha + 1 < beta) {
              value = -score(remaining, -alpha - 1, -alpha, ply + 1, horizon);
              if (value > alpha && value < beta) value = -score(remaining, -beta, -alpha, ply + 1, horizon);
            } else {
              value = -score(remaining, -beta, -alpha, ply + 1, horizon);
            }
          }
        } finally {
          unmake(position, move, undo);
        }
        if (value > best) {
          best = value;
          bestMove = move;
        }
        alpha = Math.max(alpha, best);
        if (alpha >= beta) {
          if (!atLeaf && quiet) quietCutoff[ply] = moveCode(move);
          break;
        }
      }
      if (key !== null && (!cached || cached.depth <= depth) && (cache || cached || table.size < 35000)) {
        table.set(key, { depth, move: moveCode(bestMove), value: unshiftMate(best, -ply),
          flag: best >= beta ? 1 : best <= originalAlpha ? 2 : 0 });
      }
      return best;
    }
    let ordered = order(root);
    let neuralRootMoves = 0;
    let preliminary;
    if (model && neuralOrder && ordered.length > 1) {
      const orderDeadline = performance.now() + Math.min(34, milliseconds * 0.18);
      const previews = [];
      for (const move of ordered) {
        if (performance.now() >= orderDeadline) break;
        const undo = make(position, move);
        const winner = goalWinner(position);
        const score = winner ? (winner === turn ? MATE : -MATE) :
          (turn === "white" ? 1 : -1) * evaluateFeatures(position, features(position, ranged, false), model);
        unmake(position, move, undo);
        previews.push([score, move]);
      }
      neuralRootMoves = previews.length;
      previews.sort((a, b) => b[0] - a[0]);
      if (previews.length) preliminary = (turn === "white" ? 1 : -1) *
        Math.max(-MATE + 256, Math.min(MATE - 256, previews[0][0]));
      ordered = [...previews.map(([, move]) => move), ...ordered.slice(neuralRootMoves)];
    }
    const draws = new Set();
    if (repeatedPositions.length) {
      const repeats = new Set(repeatedPositions);
      for (const move of ordered) {
        const undo = make(position, move);
        if (repeats.has(positionKey(position))) draws.add(move);
        unmake(position, move, undo);
      }
    }
    const bias = new Map(ordered.map(move => [move, variation ? variation * random() : 0]));
    let result = { move: ordered[0], depth: 0,
      score: preliminary ?? evaluateFeatures(position, features(position, ranged, false), model), winner: null };
    const iterations = options.rootPart ? [result] : null;
    const reportPosition = variation && options.reportEvaluation;
    const whiteSign = turn === "white" ? 1 : -1;
    function evaluation(raw, depth) {
      const score = whiteSign * raw;
      const matePlies = MATE - Math.abs(score);
      const winner = matePlies <= depth + quietDepth ? (score > 0 ? "white" : "black") : null;
      return { depth, score, winner, ...(winner && { mate: Math.ceil(matePlies / 2), matePlies }) };
    }
    try {
      for (let depth = 1; depth <= maxDepth; depth++) {
        let bestScore = -Infinity;
        let bestRaw = -Infinity;
        let positionRaw = -Infinity;
        let bestMove = result.move;
        for (const move of [result.move, ...ordered.filter(move => move !== result.move)]) {
          const undo = make(position, move);
          let next;
          try {
            if (draws.has(move)) {
              next = 0;
            } else if (depth >= 3 && !variation && Number.isFinite(bestScore)) {
              next = -score(depth - 1, -bestScore - 1, -bestScore, 1);
              if (next > bestScore) next = -score(depth - 1, -Infinity, -bestScore, 1);
            } else {
              const choiceThreshold = bestScore - bias.get(move);
              // A fail-low can be discarded only if it beats neither incumbent.
              const threshold = reportPosition ? Math.min(choiceThreshold, positionRaw) : choiceThreshold;
              next = -score(depth - 1, -Infinity, -threshold, 1);
            }
          } finally {
            unmake(position, move, undo);
          }
          if (reportPosition && next > positionRaw) positionRaw = next;
          if (next + bias.get(move) > bestScore) {
            bestScore = next + bias.get(move);
            bestRaw = next;
            bestMove = move;
          }
        }
        result = { move: bestMove, ...evaluation(bestRaw, depth),
          ...(reportPosition && { positionEvaluation: evaluation(positionRaw, depth) }) };
        if (iterations) iterations.push(result);
        onIteration?.(result);
        if (result.winner === turn) break;
      }
    } catch (error) {
      if (error !== expired) throw error;
    }
    return { ...result, ...(iterations && { iterations }),
      diagnostics: { nodes, cacheHits, reductions, neuralRootMoves } };
  }

  function selectRootResult(results, turn) {
    const sign = turn === "white" ? 1 : -1;
    const wins = results.filter(result => result.winner === turn);
    const depth = Math.min(...results.map(result => result.depth));
    const comparable = wins.length ? wins : results.map(result => result.iterations[depth]);
    return comparable.reduce((best, result) => sign * result.score > sign * best.score ? result : best);
  }

  Object.assign(exports, { MIN_SIZE, MAX_SIZE, empty, starter, resize, definePiece, opposite,
    inCheck, kingSquare, goalWinner, setupError, legalMoves, make, unmake, evaluate, search, features, positionKey,
    createSearchCache, selectRootResult,
    withWeights: (square, customRectangle, rectangle) => {
      const isolated = {};
      createEngine(isolated, square, customRectangle, rectangle);
      return isolated;
    },
    workerSource: () => `const engine = {}; (${createEngine.toString()})(engine, ${JSON.stringify(weights || null)}, ${JSON.stringify(rectWeights || null)}, ${JSON.stringify(rectBaseWeights || null)});
      let cache;
      self.onmessage = ({ data }) => {
        if (data.options.skill === "strong" || data.options.skill === "deep") {
          data.options.cache = cache ||= engine.createSearchCache(18);
          const { size, height = size } = data.position;
          if (size * height >= 256) data.options.quietDepth ??= 1;
        }
        if (data.options.reportEvaluation) {
          let last = -Infinity;
          data.options.onIteration = result => {
            const now = performance.now();
            if (!(result.positionEvaluation ?? result).winner && (now - last < 140 || (!data.options.skill && result.depth < 2))) return;
            last = now;
            self.postMessage({ progress: result });
          };
        }
        self.postMessage(engine.search(data.position, data.options));
      };` });
})(typeof module === "object" ? module.exports : (globalThis.FairyChess = {}),
  typeof module === "object" ? require("./neural-weights.js") : globalThis.FairyWeights,
  typeof module === "object" ? require("./neural-rect-weights.js") : globalThis.FairyRectWeights,
  typeof module === "object" ? require("./neural-rect-base-weights.js") : globalThis.FairyRectBaseWeights);
