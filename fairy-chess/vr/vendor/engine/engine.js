(function createEngine(exports, weights, rectWeights, rectBaseWeights, tierSpec) {
  "use strict";

  const MIN_SIZE = 4;
  const MAX_SIZE = 24;
  const MAX_AREA = MAX_SIZE * MAX_SIZE;
  const MAX_PLY = 128;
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
  const ruleMetadata = new WeakMap();
  const compiledRuleCache = new WeakMap();
  const packedModels = new WeakMap();
  const geometries = new Map();
  const offsetLimit = MAX_SIZE - 1;
  const offsetIndex = (dx, dy) => ((dy + offsetLimit) << 6) + dx + offsetLimit;
  const amazon = [...rook, ...bishop, ...knight];
  const doubled = offsets => vectors(offsets.map(([x, y]) => [x * 2, y * 2]));
  const alfil = doubled(diagonal);
  const dabbaba = doubled(orthogonal);
  const VANGUARD_CONFIG = Object.freeze({
    forwardMin: 1,
    forwardMax: 8,
    lateralHalfWidth: 3,
    backwardMax: 1
  });
  const vgPass = new Uint8Array(4 * 9); // 4 lateral steps (0..3) x 9 forward steps (0..8)
  const vgAttPass = new Uint8Array(4 * 9); // Dedicated attack DP buffer to prevent reentrancy corruption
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
    megaKnight: { name: "Mega Knight", mark: "MK", value: 650, rules: vectors(jumps(2, 4)) },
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
    rose: { name: "Rose", mark: "RO", value: 760, rules: [] },
    vanguard: { name: "Vanguard", mark: "VG", value: 1230, rules: [] }
  };

  // Precomputed LMR table.
  const LMR_TABLE = Array.from({ length: 32 }, (_, d) =>
    Uint8Array.from({ length: 64 }, (_, m) =>
      (d >= 2 && m >= 2) ? Math.max(0, Math.floor(0.55 + Math.log(d) * Math.log(m) / 2.25)) : 0));

  // Fast rational tanh approximation accurate to ~2e-4 on [-4, 4] with exact saturation.
  function fastTanh(x) {
    if (x >= 4.97) return 1;
    if (x <= -4.97) return -1;
    const x2 = x * x;
    return x * (135135 + x2 * (17325 + x2 * (378 + x2))) /
      (135135 + x2 * (62370 + x2 * (3150 + x2 * 28)));
  }

  // Reusable zero-allocation scratch tables.
  const destStamps = new Uint32Array(MAX_AREA);
  let nextStamp = 1;
  let stampBusy = false;
  const sharedWhiteAtt = new Int16Array(MAX_AREA);
  const sharedBlackAtt = new Int16Array(MAX_AREA);
  let attBusy = false;
  const sharedWhitePawns = new Int32Array(MAX_SIZE);
  const sharedBlackPawns = new Int32Array(MAX_SIZE);
  const sharedInput = new Float64Array(48);

  // Preallocated search buffers (single-threaded per JS realm / Worker).
  const MOVE_STACK = new Uint32Array(MAX_PLY * 512);
  const SCORE_STACK = new Int32Array(MAX_PLY * 512);

  // Pawn structure & static evaluation caches.
  const PAWN_HASH_SIZE = 4096;
  const PAWN_HASH_MASK = PAWN_HASH_SIZE - 1;
  const pawnHashKeys = new Float64Array(PAWN_HASH_SIZE);
  const pawnHashData = new Float64Array(PAWN_HASH_SIZE * 4); // [score, in16, in17, in18]

  const EVAL_HASH_SIZE = 65536;
  const EVAL_HASH_MASK = EVAL_HASH_SIZE - 1;
  const evalHashKeys = new Float64Array(EVAL_HASH_SIZE);
  const evalHashVals = new Int32Array(EVAL_HASH_SIZE);

  function getGeometry(size, height) {
    const key = (size << 5) | height;
    let geom = geometries.get(key);
    if (geom) return geom;
    const area = size * height;
    const colOf = new Uint8Array(area);
    const rowOf = new Uint8Array(area);
    const centerRaw = new Float64Array(area);
    const centerNorm = new Float64Array(area);
    const centerRawInt = new Int16Array(area);
    const centerX = (size - 1) / 2;
    const centerY = (height - 1) / 2;
    const scale = (size + height - 2) / 2;
    for (let sq = 0; sq < area; sq++) {
      const col = sq % size;
      const row = (sq - col) / size;
      colOf[sq] = col;
      rowOf[sq] = row;
      const c = centerX + centerY - Math.abs(col - centerX) - Math.abs(row - centerY);
      centerRaw[sq] = c;
      centerNorm[sq] = c / scale;
      centerRawInt[sq] = Math.round(c * 10);
    }
    // Precompile Rose octagonal trajectories once per board geometry.
    const roseHead = new Int32Array((area + 1) * 16);
    const roseSquares = [];
    let rCursor = 0;
    for (let from = 0; from < area; from++) {
      const col = colOf[from];
      const row = rowOf[from];
      let pathIdx = 0;
      for (const direction of [-1, 1]) {
        for (let heading = 0; heading < 8; heading++) {
          roseHead[from * 16 + pathIdx++] = rCursor;
          let x = col;
          let y = row;
          for (let count = 0; count < 8; count++) {
            const [dx, dy] = roseSteps[(heading + direction * count + 8) % 8];
            x += dx;
            y += dy;
            if (x < 0 || x >= size || y < 0 || y >= height) break;
            roseSquares.push(y * size + x);
            rCursor++;
          }
        }
      }
    }
    roseHead[area * 16] = rCursor;
    geom = {
      key, size, height, area, extent: height - 1, scale,
      colOf, rowOf, centerRaw, centerNorm, centerRawInt,
      roseHead, roseSq: Int16Array.from(roseSquares)
    };
    geometries.set(key, geom);
    return geom;
  }

  function getRuleMeta(rules) {
    let meta = ruleMetadata.get(rules);
    if (meta) return meta;
    const cells = attackPattern(rules);
    const rayMask = new Uint8Array(4096);
    // Pack single-path attack lookups into a flat Int32Array(4096) for O(1) isAttacked checks.
    // Encoding when non-zero:
    //   1 -> immediate distance-1 attack
    //  -1 -> multi-path fallback to `cells[idx]`
    //  >1 -> 2 + (distance << 1) + hopperBit + ((dx + 24) << 7) + ((dy + 24) << 13)
    const attFlat = new Int32Array(4096);
    let longRange = false;
    let hasHop = false;
    let unusualHop = false;
    let leapCount = 0;
    let slideCount = 0;
    let hopCount = 0;
    let maxSpan = 0;
    for (const rule of rules) {
      const span = Math.max(Math.abs(rule.dx), Math.abs(rule.dy));
      if (span > maxSpan) maxSpan = span;
      if (rule.type === "leap") leapCount++;
      else if (rule.type === "slide") { slideCount++; longRange = true; }
      else if (rule.type === "hop") {
        hopCount++;
        longRange = true;
        if (rule.mode !== "quiet") {
          hasHop = true;
          if (span > 1) unusualHop = true;
        }
      }
      if (rule.mode === "quiet" || rule.type === "leap") continue;
      for (let distance = 1; distance < MAX_SIZE; distance++) {
        const x = distance * rule.dx;
        const y = distance * rule.dy;
        if (Math.abs(x) > offsetLimit || Math.abs(y) > offsetLimit) break;
        rayMask[offsetIndex(x, y)] = 1;
      }
    }
    for (let idx = 0; idx < 4096; idx++) {
      const cell = cells[idx];
      if (!cell) continue;
      if (cell.next) {
        // If any path in chain is distance 1, it's always an unconditional hit.
        let hasDist1 = false;
        for (let p = cell; p; p = p.next) if (p.distance === 1) hasDist1 = true;
        attFlat[idx] = hasDist1 ? 1 : -1;
      } else if (cell.distance === 1) {
        attFlat[idx] = 1;
      } else {
        attFlat[idx] = (cell.distance << 1) | (cell.hopper ? 1 : 0) |
          ((cell.dx + 24) << 6) | ((cell.dy + 24) << 12);
      }
    }
    meta = { cells, attFlat, rayMask, longRange, hasHop, unusualHop, leapCount, slideCount, hopCount, maxSpan };
    ruleMetadata.set(rules, meta);
    return meta;
  }

  // Precompile per-square move & attack bytecode for a given (geom, rules, sideIdx).
  // opType: 0 = leap, 1 = slide, 2 = hop; mode: 0 = both, 1 = quiet, 2 = capture.
  function getCompiledMoves(geom, rules) {
    let byGeom = compiledRuleCache.get(rules);
    if (!byGeom) {
      byGeom = new Map();
      compiledRuleCache.set(rules, byGeom);
    }
    let pair = byGeom.get(geom.key);
    if (pair) return pair;
    const { size, height, area, colOf, rowOf } = geom;
    const allLeapsOnly = rules.every(r => r.type === "leap");

    const buildSide = forward => {
      if (allLeapsOnly) {
        // Pure leaper fast table: [head[from]..head[from+1]) of packed (to | (mode << 10)).
        const head = new Int32Array(area + 1);
        const targets = [];
        const attHead = new Int32Array(area + 1);
        const attTargets = [];
        for (let from = 0; from < area; from++) {
          head[from] = targets.length;
          attHead[from] = attTargets.length;
          const col = colOf[from];
          const row = rowOf[from];
          for (let r = 0; r < rules.length; r++) {
            const rule = rules[r];
            const x = col + rule.dx;
            const y = row + forward * rule.dy;
            if (x < 0 || x >= size || y < 0 || y >= height) continue;
            const to = y * size + x;
            const mode = rule.mode === "both" ? 0 : rule.mode === "quiet" ? 1 : 2;
            targets.push(to | (mode << 10));
            if (mode !== 1) attTargets.push(to);
          }
        }
        head[area] = targets.length;
        attHead[area] = attTargets.length;
        return {
          pureLeap: true,
          head,
          targets: Int32Array.from(targets),
          attHead,
          attTargets: Int16Array.from(attTargets)
        };
      }
      // General piece (any mix of leap, slide, hop): compile per-from ray segments.
      const segHead = new Int32Array(area + 1);
      const segInfo = []; // packed: startIdx | (len << 16); and parallel segMeta: opType | (mode << 2)
      const segMeta = [];
      const sqBuf = [];
      for (let from = 0; from < area; from++) {
        segHead[from] = segInfo.length;
        const col = colOf[from];
        const row = rowOf[from];
        for (let r = 0; r < rules.length; r++) {
          const rule = rules[r];
          const dr = forward * rule.dy;
          const opType = rule.type === "leap" ? 0 : rule.type === "slide" ? 1 : 2;
          const mode = rule.mode === "both" ? 0 : rule.mode === "quiet" ? 1 : 2;
          if (opType === 0) {
            const x = col + rule.dx;
            const y = row + dr;
            if (x < 0 || x >= size || y < 0 || y >= height) continue;
            const start = sqBuf.length;
            sqBuf.push(y * size + x);
            segInfo.push(start | (1 << 20));
            segMeta.push(mode << 2);
          } else {
            const start = sqBuf.length;
            for (let x = col + rule.dx, y = row + dr;
                 x >= 0 && x < size && y >= 0 && y < height;
                 x += rule.dx, y += dr) {
              sqBuf.push(y * size + x);
            }
            const len = sqBuf.length - start;
            if (len === 0 || (opType === 2 && len < 2)) {
              sqBuf.length = start;
              continue;
            }
            segInfo.push(start | (len << 20));
            segMeta.push(opType | (mode << 2));
          }
        }
      }
      segHead[area] = segInfo.length;
      return {
        pureLeap: false,
        segHead,
        segInfo: Int32Array.from(segInfo),
        segMeta: Uint8Array.from(segMeta),
        sqBuf: Int16Array.from(sqBuf)
      };
    };

    pair = [buildSide(-1), buildSide(1)]; // [0 = white, 1 = black]
    byGeom.set(geom.key, pair);
    return pair;
  }

  function getPackedModel(model) {
    let packed = packedModels.get(model);
    if (packed) return packed;
    if (model && !Array.isArray(model) && model.kind === "odd_relu") {
      const inDim = model.inDim;
      const k1 = model.hiddenDims[0];
      const k2 = model.hiddenDims.length > 1 ? model.hiddenDims[1] : 0;
      // Store W1 both row-major and column-major [inDim * k1] for sparse non-zero AXPY.
      const flatW1 = new Float64Array(k1 * inDim);
      const colW1 = new Float64Array(inDim * k1);
      for (let k = 0; k < k1; k++) {
        const row = model.W1[k];
        for (let i = 0; i < inDim; i++) {
          flatW1[k * inDim + i] = row[i];
          colW1[i * k1 + k] = row[i];
        }
      }
      const flatWc = new Float64Array(k1 * 7);
      for (let k = 0; k < k1; k++) {
        const row = model.Wc[k];
        for (let j = 0; j < 7; j++) flatWc[k * 7 + j] = row[j];
      }
      let flatW2 = null;
      let b2 = null;
      if (k2 > 0) {
        flatW2 = new Float64Array(k2 * k1);
        for (let j = 0; j < k2; j++) {
          const row = model.W2[j];
          for (let k = 0; k < k1; k++) flatW2[j * k1 + k] = row[k];
        }
        b2 = Float64Array.from(model.b2);
      }
      packed = {
        kind: "odd_relu",
        inDim, k1, k2,
        invScale: Float64Array.from(model.invScale),
        flatW1,
        colW1,
        b1: Float64Array.from(model.b1),
        flatWc,
        flatW2,
        b2,
        wOutHalf: Float64Array.from(model.wOutHalf),
        bCr: model.bCr || 0,
        clipCp: model.clipCp || 520,
        topoWeights: model.topoWeights ? Float64Array.from(model.topoWeights) : null,
        zBuf: new Float64Array(k1),
        h1Pos: new Float64Array(k1),
        h1Neg: new Float64Array(k1)
      };
      packedModels.set(model, packed);
      return packed;
    }
    if (model && !Array.isArray(model) && model.params) {
      // MLP tier model format: { version, mean, scale, params: [W0, b0, W1, b1, ...], clipCp, blendByRoute }
      const layers = [];
      for (let l = 0; l < model.params.length; l += 2) {
        const W = model.params[l];
        const b = model.params[l + 1];
        const inDim = W.length;
        const outDim = b.length;
        // Store transposed [outDim * inDim] for contiguous SIMD-friendly dot products.
        const flatW = new Float64Array(outDim * inDim);
        for (let o = 0; o < outDim; o++) {
          for (let i = 0; i < inDim; i++) flatW[o * inDim + i] = W[i][o];
        }
        layers.push({ inDim, outDim, flatW, flatB: Float64Array.from(b) });
      }
      packed = {
        kind: "mlp",
        inDim: model.mean.length,
        mean: Float64Array.from(model.mean),
        invScale: Float64Array.from(model.scale, s => 1 / s),
        layers,
        bufA: new Float64Array(256),
        bufB: new Float64Array(256),
        clipCp: model.clipCp || 220,
        scaleOut: model.scaleOut || 100,
        blendByRoute: model.blendByRoute || { square: 1, rectangle: 1, custom: 1 }
      };
      packedModels.set(model, packed);
      return packed;
    }
    const neurons = model.length;
    const cols = model[0].length - 1;
    const stride = cols + 1;
    const flat = new Float64Array(neurons * stride);
    for (let n = 0; n < neurons; n++) {
      const row = model[n];
      const base = n * stride;
      for (let i = 0; i < stride; i++) flat[base + i] = row[i];
    }
    packed = { kind: "tanh", neurons, cols, stride, flat, clipCp: 175 };
    packedModels.set(model, packed);
    return packed;
  }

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
        !standard[type].royal && !["pawn", "twin", "dabbaba", "alfil", "grasshopper", "vanguard"].includes(type));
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
      for (const [file, type] of [[0, "rook"], [2, "king"], [5, "rook"], [3, "queen"]]) {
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
        const piece = position.board[(previousHeight - 1 - rank) * position.size + col];
        const at = (height - 1 - rank) * size + col;
        if (piece?.type === "megaKnight") {
          if (piece.anchor === undefined) placeMegaKnight(result, at, piece.side, piece.hp);
        } else if (piece) result.board[at] = piece;
      }
    }
    return result;
  }

  function definePiece(name, mark, value, rules) {
    if (!name.trim() || name.trim().length > 28 || !/^[A-Za-z]{1,2}$/.test(mark.trim())) {
      throw new Error("Enter a name and a one- or two-letter symbol.");
    }
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0.5 || value > 100 || !rules.length) {
      throw new Error("Enter a value from 0.5 to 100 and add at least one movement rule.");
    }
    for (const { dx, dy, type, mode } of rules) {
      if (![dx, dy].every(n => Number.isInteger(n) && Math.abs(n) < MAX_SIZE) ||
          (dx === 0 && dy === 0) || !["leap", "slide", "hop"].includes(type) ||
          !["quiet", "capture", "both"].includes(mode) ||
          (type === "hop" && (Math.abs(dx) > 1 || Math.abs(dy) > 1))) {
        throw new Error("Leaps and slides use offsets from −23 to 23. Hops use directions from −1 to 1. Each rule must move somewhere.");
      }
    }
    return { name: name.trim(), mark: mark.trim().toUpperCase(), value: Math.round(value * 100), rules };
  }

  const ratingCache = new Map();
  const ratingSamples = 160;
  const standardScale = ["pawn", "knight", "bishop", "rook", "queen"];
  function ruleSignature(rules) {
    return [...new Set(rules.map(r => [r.dx,r.dy,r.type,r.mode].join(":")))].sort().join(";");
  }

  // Compare actual move-generator output on the same seeded mix of open and crowded setups.
  function sampledStrength(type, piece, size, height) {
    let random = 213491;
    const roll = () => {
      random ^= random << 13; random ^= random >>> 17; random ^= random << 5;
      return (random >>> 0) / 4294967296;
    };
    const position = empty(size, "white", { ...standard, [type]: piece }, height);
    const { board } = position;
    const blockers = [
      { side: "white", type: "pawn" }, { side: "black", type: "pawn" },
      { side: "black", type: "knight" }, { side: "black", type: "bishop" },
      { side: "black", type: "rook" }
    ];
    let activity = 0, dry = 0, normX = 0, normY = 0, total = 0;
    for (let n = 0; n < ratingSamples; n++) {
      const large = type === "megaKnight";
      const row = (type === "pawn" ? 1 : 0) + Math.floor(roll() * (height - Number(large || type === "pawn")));
      const col = Math.floor(roll() * (size - Number(large)));
      const from = row * size + col;
      const density = [0.04, 0.12, 0.23, 0.35][n % 4];
      for (let i = 0; i < board.length; i++) {
        const occupied = roll() < density;
        const which = roll();
        board[i] = !occupied ? null : which < 0.5 ? blockers[0] :
          blockers[1 + Math.min(3, Math.floor((which - 0.5) * 8))];
      }
      if (large) {
        for (const i of megaFootprint(position, from)) board[i] = null;
        placeMegaKnight(position, from, "white");
      } else board[from] = { side: "white", type };
      const seen = new Set();
      let round = 0, maxCapture = 0;
      visit(position, from, false, (to, special) => {
        if (to === from || seen.has(to)) return;
        seen.add(to);
        const dx = to % size - col, dy = Math.floor(to / size) - row;
        const distance = Math.hypot(dx, dy);
        normX += dx / distance; normY += dy / distance; total++;
        const land = large ? megaFootprint(position, to) : [to];
        const victims = special?.captures?.length ?? Number(Boolean(board[to]));
        maxCapture = Math.max(maxCapture, victims);
        round += (1 + 0.62 * victims) * (large ? 1.18 : 1) *
          (land.some(i => attacked(position, i, "black")) ? (large ? 0.95 : 0.77) : 1);
      });
      activity += round + maxCapture * 0.32;
      if (!seen.size) dry++;
    }
    const direction = total ? Math.hypot(normX, normY) / total : 0;
    return activity / ratingSamples * (1 - 0.34 * direction) * (1 - 0.37 * dry / ratingSamples);
  }

  function ratingProfile(size, height) {
    const key = size + "x" + height;
    let profile = ratingCache.get(key);
    if (profile) return profile;
    if (ratingCache.size >= 10) ratingCache.delete(ratingCache.keys().next().value);
    let prior = 0;
    const scale = [{ strength: 0, value: 0 }];
    for (const type of standardScale) {
      const piece = standard[type];
      const measured = sampledStrength(type, piece, size, height);
      // Keep orthodox point anchors even on formats where their mobility overlaps.
      prior = Math.max(measured, prior * 1.12 + 0.06);
      scale.push({ strength: prior, value: piece.value });
    }
    profile = { scale, ratings: new Map() };
    ratingCache.set(key, profile);
    return profile;
  }

  function estimateDefinition(type, piece, size, height) {
    const special = type === "megaKnight" || type === "rose" || type === "vanguard";
    const signature = ruleSignature(piece.rules);
    if (!special) {
      const anchor = standardScale.find(k => ruleSignature(standard[k].rules) === signature);
      if (anchor) return standard[anchor].value;
    }
    const { scale, ratings } = ratingProfile(size, height);
    const key = special ? type + ":" + signature : signature;
    if (ratings.has(key)) return ratings.get(key);
    const strength = sampledStrength(special ? type : "ratingProbe", piece, size, height);
    const upper = scale.findIndex((point, i) => i > 0 && point.strength >= strength);
    const j = upper === -1 ? scale.length - 1 : upper;
    const a = scale[j - 1], b = scale[j];
    const value = a.value + (strength - a.strength) * (b.value - a.value) / (b.strength - a.strength);
    const rating = Math.min(10000, Math.max(50, Math.round(value / 10) * 10));
    if (ratings.size >= 160) ratings.delete(ratings.keys().next().value);
    ratings.set(key, rating);
    return rating;
  }

  function estimatePieceValue(rules, size = 12, height = size) {
    if (!Array.isArray(rules) || !rules.length) return 300;
    if (!validDimension(size) || !validDimension(height)) throw new RangeError("Board width and height must be 4–24.");
    return estimateDefinition("ratingProbe", { rules }, size, height);
  }

  function revalue(position) {
    const { size, height = size } = position;
    position.pieces = Object.fromEntries(Object.entries(position.pieces).map(([type, p]) => {
      if (p.royal || standardScale.includes(type) || (!Object.hasOwn(standard, type) && !p.autoValue)) return [type,p];
      return [type, { ...p, value: estimateDefinition(type, p, size, height), estimated: true }];
    }));
    return position;
  }

  function megaFootprint(position, anchor) {
    const { size, board } = position;
    if (anchor < 0 || anchor % size === size - 1 || anchor + size + 1 >= board.length) return [];
    return [anchor, anchor + 1, anchor + size, anchor + size + 1];
  }

  function placeMegaKnight(position, anchor, side, hp = 2) {
    const squares = megaFootprint(position, anchor);
    if (!squares.length || squares.some(i => position.board[i])) return false;
    position.board[anchor] = { type: "megaKnight", side, hp };
    for (const i of squares.slice(1)) position.board[i] = { type: "megaKnight", side, anchor };
    return true;
  }

  function removeAt(position, square) {
    if (position.board[square]?.type === "megaKnight") {
      for (const i of megaFootprint(position, position.board[square].anchor ?? square)) position.board[i] = null;
    } else position.board[square] = null;
  }

  function hasMega(position) {
    return position.board.some(piece => piece?.type === "megaKnight");
  }

  function visitMega(position, from, attack, callback) {
    const { board, size, pieces } = position;
    const piece = board[from];
    if (piece.anchor !== undefined) return false;
    const col = from % size, row = Math.floor(from / size);
    for (const { dx, dy } of pieces.megaKnight.rules) {
      const x = col + dx, y = row + dy;
      if (x < 0 || x >= size - 1 || y < 0) continue;
      const to = y * size + x;
      const cells = megaFootprint(position, to);
      if (!cells.length) continue;
      if (attack) {
        for (const i of cells) {
          if (cells.some(j => j !== i && board[j]?.side === piece.side)) continue;
          if (callback(i)) return true;
        }
      } else {
        if (cells.some(i => board[i] && (board[i].side === piece.side ||
            (!position.captureRoyals && pieces[board[i].type].royal)))) continue;
        const captures = cells.filter(i => board[i]);
        if (callback(to, { megaLanding: true, ...(captures.length && { captures }) })) return true;
      }
    }
    return false;
  }

  function inVanguardZone(dx, dy) {
    if (dy === 0) return dx !== 0;
    if (dy < 0) return dy >= -VANGUARD_CONFIG.backwardMax && dx >= -1 && dx <= 1;
    return dy >= VANGUARD_CONFIG.forwardMin && dy <= VANGUARD_CONFIG.forwardMax &&
      dx >= -VANGUARD_CONFIG.lateralHalfWidth && dx <= VANGUARD_CONFIG.lateralHalfWidth;
  }

  function visitVanguard(position, from, attack, callback) {
    const { board, size, pieces, height = size } = position;
    const { side } = board[from];
    const col = from % size;
    const row = (from - col) / size;
    const forward = side === "white" ? -1 : 1;
    const canCapture = target => target.side !== side && (position.captureRoyals || !pieces[target.type].royal);
    const emit = to => {
      const target = board[to];
      return (attack || !target || canCapture(target)) && callback(to);
    };

    // 1. Backward (1 rank only, including adjacent backward diagonals as king steps)
    const backRow = row - forward;
    if (backRow >= 0 && backRow < height) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = col + dx;
        if (x >= 0 && x < size && emit(backRow * size + x)) return true;
      }
    }

    // 2. Sideways (same rank, any distance, clear intermediate squares)
    for (const s of [-1, 1]) {
      for (let x = col + s; x >= 0 && x < size; x += s) {
        const to = row * size + x;
        if (emit(to)) return true;
        if (board[to]) break;
      }
    }

    // 3. Forward 7x8 rectangle via shortest monotone clear king-step DP
    const maxF = Math.min(VANGUARD_CONFIG.forwardMax, forward < 0 ? row : height - 1 - row);
    if (maxF < VANGUARD_CONFIG.forwardMin) return false;
    const maxL = VANGUARD_CONFIG.lateralHalfWidth;
    const stride = maxF + 1;

    // Center column (a = 0, dy = 1..maxF)
    vgPass[0] = 1;
    for (let y = 1; y <= maxF; y++) {
      if (!vgPass[y - 1]) {
        vgPass[y] = 0;
        continue;
      }
      const to = (row + y * forward) * size + col;
      if (emit(to)) return true;
      vgPass[y] = board[to] ? 0 : 1;
    }

    // Left (s = -1) and Right (s = +1) half-rectangles
    for (const s of [-1, 1]) {
      const maxA = Math.min(maxL, s < 0 ? col : size - 1 - col);
      if (maxA < 1) continue;
      // Lateral passability along y = 0 for lateral-dominant shortest paths (a > y)
      for (let a = 1; a <= maxA; a++) {
        vgPass[a * stride] = vgPass[(a - 1) * stride] && !board[row * size + col + s * a] ? 1 : 0;
      }
      for (let a = 1; a <= maxA; a++) {
        const x = col + s * a;
        const base = a * stride;
        const prev = (a - 1) * stride;
        for (let y = 1; y <= maxF; y++) {
          let reach = 0;
          if (y === a) {
            reach = vgPass[prev + y - 1];
          } else if (y > a) {
            reach = vgPass[base + y - 1] | vgPass[prev + y - 1];
          } else {
            reach = vgPass[prev + y] | vgPass[prev + y - 1];
          }
          if (!reach) {
            vgPass[base + y] = 0;
            continue;
          }
          const to = (row + y * forward) * size + x;
          if (emit(to)) return true;
          vgPass[base + y] = board[to] ? 0 : 1;
        }
      }
    }
    return false;
  }

  function isVanguardAttacking(position, from, square) {
    const { board, size } = position;
    const side = board[from].side;
    const fromX = from % size;
    const fromY = (from - fromX) / size;
    const targetX = square % size;
    const targetY = (square - targetX) / size;
    const forward = side === "white" ? -1 : 1;
    const dx = targetX - fromX;
    const dy = (targetY - fromY) * forward;
    if (!inVanguardZone(dx, dy)) return false;
    if (dy === -1) return true;
    if (dy === 0) {
      const step = dx > 0 ? 1 : -1;
      for (let x = fromX + step; x !== targetX; x += step) {
        if (board[fromY * size + x]) return false;
      }
      return true;
    }
    const aMax = Math.abs(dx);
    const s = dx > 0 ? 1 : -1;
    const stride = dy + 1;
    vgAttPass[0] = 1;
    for (let y = 1; y <= dy; y++) {
      if (y === dy && aMax === 0) return Boolean(vgAttPass[y - 1]);
      vgAttPass[y] = vgAttPass[y - 1] && !board[(fromY + y * forward) * size + fromX] ? 1 : 0;
    }
    for (let a = 1; a <= aMax; a++) {
      vgAttPass[a * stride] = vgAttPass[(a - 1) * stride] && !board[fromY * size + fromX + s * a] ? 1 : 0;
    }
    for (let a = 1; a <= aMax; a++) {
      const x = fromX + s * a;
      const base = a * stride;
      const prev = (a - 1) * stride;
      for (let y = 1; y <= dy; y++) {
        const reach = y === a ? vgAttPass[prev + y - 1] :
          y > a ? (vgAttPass[base + y - 1] | vgAttPass[prev + y - 1]) :
          (vgAttPass[prev + y] | vgAttPass[prev + y - 1]);
        if (a === aMax && y === dy) return Boolean(reach);
        vgAttPass[base + y] = reach && !board[(fromY + y * forward) * size + x] ? 1 : 0;
      }
    }
    return false;
  }

  function visit(position, from, attack, callback) {
    const { board, size, pieces, height = size } = position;
    const { type, side } = board[from];
    if (type === "megaKnight") return visitMega(position, from, attack, callback);
    if (type === "vanguard") return visitVanguard(position, from, attack, callback);
    const col = from % size;
    const row = (from - col) / size;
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
    const rules = pieces[type].rules;
    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i];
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

  function demoMoves(position, from) {
    const { board, size, pieces, height = size } = position;
    const piece = board[from];
    if (!piece || !pieces[piece.type]) return [];
    const { type, side } = piece;
    const col = from % size;
    const row = (from - col) / size;
    const forward = side === "white" ? -1 : 1;
    if (type === "megaKnight") {
      const moves = [];
      visitMega(position, from, false, (to, move) => { moves.push({ to, kind: move.captures ? "capture" : "move" }); });
      return moves;
    }
    if (type === "vanguard") {
      const moves = [];
      visitVanguard(position, from, false, to => {
        const target = board[to];
        moves.push({ from, to, kind: target ? "capture" : "move" });
        return false;
      });
      return moves;
    }
    const rankOf = { "hop-preview": 1, "capture-only": 2, move: 3, special: 4, capture: 5 };
    const byTarget = new Map();
    const record = (key, entry) => {
      const prev = byTarget.get(key);
      if (!prev || rankOf[entry.kind] > rankOf[prev.kind]) byTarget.set(key, entry);
    };

    if (type === "rose") {
      const arcs = [];
      for (const direction of [-1, 1]) {
        for (let heading = 0; heading < 8; heading++) {
          let x = col;
          let y = row;
          const chain = [from];
          for (let count = 0; count < 8; count++) {
            const [dx, dy] = roseSteps[(heading + direction * count + 8) % 8];
            x += dx;
            y += dy;
            if (x < 0 || x >= size || y < 0 || y >= height) break;
            const to = y * size + x;
            chain.push(to);
            const target = board[to];
            if (to === from) {
              record("pass", { from, to, kind: "special", pass: true });
            } else if (!target) {
              record(to, { from, to, kind: "move" });
            } else {
              if (target.side !== side) record(to, { from, to, kind: "capture" });
              break;
            }
          }
          if (chain.length > 1) arcs.push(chain);
        }
      }
      const out = [...byTarget.values()];
      out.roseArcs = arcs;
      return out;
    }

    let hasOtherPieces = false;
    for (let i = 0; i < board.length; i++) {
      if (i !== from && board[i]) { hasOtherPieces = true; break; }
    }

    const rules = pieces[type].rules;
    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i];
      if (!rule || (!rule.dx && !rule.dy)) continue;
      const dr = forward * rule.dy;
      if (rule.type === "hop") {
        let hurdleStep = -1;
        let step = 0;
        for (let x = col + rule.dx, y = row + dr;
             x >= 0 && x < size && y >= 0 && y < height;
             x += rule.dx, y += dr) {
          step++;
          if (board[y * size + x]) { hurdleStep = step; break; }
        }
        if (hurdleStep > 0) {
          const lx = col + (hurdleStep + 1) * rule.dx;
          const ly = row + (hurdleStep + 1) * dr;
          if (lx >= 0 && lx < size && ly >= 0 && ly < height) {
            const to = ly * size + lx;
            const target = board[to];
            if (target) {
              if (target.side !== side && rule.mode !== "quiet") record(to, { from, to, kind: "capture" });
            } else if (rule.mode !== "capture") {
              record(to, { from, to, kind: "move" });
            } else {
              record(to, { from, to, kind: "capture-only" });
            }
          }
        } else if (!hasOtherPieces) {
          let s = 0;
          for (let x = col + rule.dx, y = row + dr;
               x >= 0 && x < size && y >= 0 && y < height;
               x += rule.dx, y += dr) {
            s++;
            if (s >= 2) record(y * size + x, { from, to: y * size + x, kind: "hop-preview" });
          }
        }
        continue;
      }
      for (let x = col + rule.dx, y = row + dr;
           x >= 0 && x < size && y >= 0 && y < height;
           x += rule.dx, y += dr) {
        const to = y * size + x;
        const target = board[to];
        if (target) {
          if (target.side !== side && rule.mode !== "quiet") record(to, { from, to, kind: "capture" });
          break;
        }
        if (rule.mode !== "capture") record(to, { from, to, kind: "move" });
        else record(to, { from, to, kind: "capture-only" });
        if (rule.type !== "slide") break;
      }
    }

    if (type === "pawn" &&
        row === (side === "white" ? height - 1 - position.pawnHome : position.pawnHome)) {
      const step1 = from + forward * size;
      const step2 = from + forward * size * 2;
      if (step2 >= 0 && step2 < board.length && !board[step1] && !board[step2]) {
        record(step2, { from, to: step2, kind: "move" });
      }
    }
    return [...byTarget.values()];
  }

  function kingSquare(position, side) {
    const { board, pieces } = position;
    for (let i = 0; i < board.length; i++) {
      const piece = board[i];
      if (piece && piece.side === side && pieces[piece.type].royal) return i;
    }
    return -1;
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
    const arrangement = board.map(piece => piece ? piece.side[0] + piece.type + (piece.type === "megaKnight" ? ":" + (piece.anchor ?? "hp" + piece.hp) : "") : "").join(",");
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

  function attacked(position, square, by, attackers = null, attackersLen = -1) {
    if (square < 0) return false;
    const { board, size, pieces } = position;
    const targetX = square % size;
    const targetY = (square - targetX) / size;
    const forward = by === "white" ? -1 : 1;
    const count = attackers ? (attackersLen >= 0 ? attackersLen : attackers.length) : board.length;
    for (let i = 0; i < count; i++) {
      const from = attackers ? attackers[i] : i;
      const piece = board[from];
      if (!piece || piece.side !== by || piece.anchor !== undefined) continue;
      if (piece.type === "megaKnight") {
        if (visitMega(position, from, true, to => to === square)) return true;
        continue;
      }
      const fromX = from % size;
      const fromY = (from - fromX) / size;
      const dx = targetX - fromX;
      const dy = (targetY - fromY) * forward;
      if (piece.type === "rose") {
        if (Math.abs(dx) <= 6 && Math.abs(targetY - fromY) <= 6 && visit(position, from, true, to => to === square)) return true;
        continue;
      }
      if (piece.type === "vanguard") {
        if (isVanguardAttacking(position, from, square)) return true;
        continue;
      }
      const meta = getRuleMeta(pieces[piece.type].rules);
      const oIdx = offsetIndex(dx, dy);
      const fast = meta.attFlat[oIdx];
      if (!fast) continue;
      if (fast === 1) return true;
      if (fast > 1) {
        const hopper = fast & 1;
        const dist = (fast >>> 1) & 31;
        const rdx = ((fast >>> 6) & 63) - 24;
        const rdy = ((fast >>> 12) & 63) - 24;
        const stride = rdx + rdy * forward * size;
        if (hopper && !board[square - stride]) continue;
        const clearSteps = dist - hopper;
        let step = 1;
        while (step < clearSteps && !board[from + step * stride]) step++;
        if (step === clearSteps) return true;
        continue;
      }
      for (let path = meta.cells[oIdx]; path; path = path.next) {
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
    const { board } = position;
    for (let i = 0; i < board.length; i++) if (board[i]?.side === "black") return null;
    return "white";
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
    if (piece.type === "megaKnight" || captured?.type === "megaKnight") {
      const changed = new Map();
      const write = (at, value) => {
        if (!changed.has(at)) changed.set(at, board[at]);
        board[at] = value;
      };
      const capturedSquares = move.captures ?? (captured ? [captureAt] : []);
      const victims = [...new Set(capturedSquares.map(i => board[i].anchor ?? i))];
      for (const at of piece.type === "megaKnight" ? megaFootprint(position, move.from) : [move.from]) write(at, null);
      let sacrifice = false;
      for (const at of victims) {
        const victim = board[at];
        if (victim.type === "megaKnight" && victim.hp === 2) {
          write(at, { ...victim, hp: 1 });
          sacrifice = true;
        } else {
          for (const i of victim.type === "megaKnight" ? megaFootprint(position, at) : [at]) write(i, null);
        }
      }
      if (!sacrifice) {
        if (piece.type === "megaKnight") {
          write(move.to, piece);
          for (const i of megaFootprint(position, move.to).slice(1)) write(i, { type: piece.type, side: piece.side, anchor: move.to });
        } else write(move.to, move.promote ? { ...piece, type: move.promotion || "queen" } : piece);
      }
      position.castles = castles.filter(right => !changed.has(right.king) && !changed.has(right.rook));
      position.enPassant = null;
      position.turn = opposite(position.turn);
      return { piece, captured, castles, enPassant, changed, sacrifice };
    }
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
    if (undo.changed) {
      for (const [i, before] of undo.changed) board[i] = before;
      position.castles = undo.castles;
      position.enPassant = undo.enPassant;
      position.turn = opposite(position.turn);
      return;
    }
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

  function visitCastles(position, from, enemy, callback, attackers = null, attackersLen = -1) {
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
        if (attacked(position, from, enemy, attackers, attackersLen)) continue;
        const kingPiece = board[from];
        const direction = Math.sign(kingTo - from);
        board[from] = null;
        for (let through = from + direction; through !== kingTo; through += direction) {
          const previous = board[through];
          board[through] = kingPiece;
          const underAttack = attacked(position, through, enemy, attackers, attackersLen);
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
    const { board, size, turn, pieces, height = size } = position;
    const enemy = opposite(turn);
    const moves = [];
    const king = position.captureRoyals ? -1 : kingSquare(position, turn);
    if (position.captureRoyals ? goalWinner(position) : king < 0) return moves;

    let attackers = null;
    let attackersLen = -1;
    let enemyHasRose = false;
    let enemyHasHop = false;
    let enemyHasUnusualHop = false;
    const enemyMasks = [];
    const kingX = king >= 0 ? king % size : 0;
    const kingY = king >= 0 ? (king - kingX) / size : 0;
    const enemyForward = enemy === "white" ? -1 : 1;

    if (!position.captureRoyals && onlyFrom === null) {
      attackers = [];
      for (let i = 0; i < board.length; i++) {
        const p = board[i];
        if (!p || p.side !== enemy) continue;
        attackers.push(i);
        if (p.type === "rose") {
          const rx = i % size;
          const ry = (i - rx) / size;
          if (Math.abs(kingX - rx) <= 6 && Math.abs(kingY - ry) <= 6) enemyHasRose = true;
        } else if (p.type === "vanguard") {
          const vx = i % size;
          const vy = (i - vx) / size;
          if (inVanguardZone(kingX - vx, (kingY - vy) * enemyForward)) enemyHasRose = true;
        } else {
          const meta = getRuleMeta(pieces[p.type].rules);
          if (meta.hasHop) enemyHasHop = true;
          if (meta.unusualHop) enemyHasUnusualHop = true;
          if (meta.longRange && enemyMasks.indexOf(meta.rayMask) < 0) enemyMasks.push(meta.rayMask);
        }
      }
      attackersLen = attackers.length;
    }
    const canFastPinSkip = !hasMega(position) && !position.captureRoyals && onlyFrom === null && !enemyHasRose && !enemyHasUnusualHop &&
      !attacked(position, king, enemy, attackers, attackersLen);

    const useSharedStamp = !stampBusy;
    if (useSharedStamp) stampBusy = true;
    const stamps = useSharedStamp ? destStamps : new Uint32Array(board.length);

    let grandAllowed = null;
    if (position.promotionLimits) {
      grandAllowed = [];
      const counts = {};
      for (let i = 0; i < board.length; i++) {
        const other = board[i];
        if (other && other.side === turn) counts[other.type] = (counts[other.type] || 0) + 1;
      }
      for (const [type, limit] of Object.entries(position.promotionLimits)) {
        if ((counts[type] || 0) < limit) grandAllowed.push(type);
      }
    }

    try {
      const collect = from => {
        const piece = board[from];
        if (!piece || piece.side !== turn || piece.anchor !== undefined) return;
        stop();
        let stamp;
        if (useSharedStamp) {
          stamp = ++nextStamp;
          if (stamp >= 0xfffffffe) { stamps.fill(0); nextStamp = 1; stamp = 1; }
        } else {
          stamps.fill(0);
          stamp = 1;
        }
        let alignedWithKing = true;
        if (canFastPinSkip && from !== king) {
          alignedWithKing = false;
          if (enemyMasks.length) {
            const fromX = from % size;
            const fromY = (from - fromX) / size;
            const rayIdx = offsetIndex(kingX - fromX, (kingY - fromY) * enemyForward);
            for (let m = 0; m < enemyMasks.length; m++) {
              if (enemyMasks[m][rayIdx]) { alignedWithKing = true; break; }
            }
          }
        }
        const canPromote = piece.type === "pawn" && (turn === "white" ? position.whitePromotes : position.blackPromotes);
        const collectMove = (to, special = noSpecial) => {
          if (!special.castle) {
            if (stamps[to] === stamp) return false;
            stamps[to] = stamp;
          }
          const toRow = (to / size) | 0;
          const distance = canPromote ? (turn === "white" ? toRow : height - 1 - toRow) : height;
          const grand = canPromote && grandAllowed && distance <= 2;
          let promotions = canPromote && distance === 0 ? queenPromotion : keepPiece;
          if (grand) promotions = distance > 0 ? [...grandAllowed, null] : grandAllowed;
          for (let pIdx = 0; pIdx < promotions.length; pIdx++) {
            const promotion = promotions[pIdx];
            const target = board[special.captureAt ?? to];
            if (pieces[piece.type].royal && target?.type === "megaKnight" && board[target.anchor ?? to].hp === 2) continue;
            if (tactical && !promotion && (special.castle || special.pass || (!target && !special.captures))) continue;
            const move = { from, to, promote: Boolean(promotion), ...special };
            if (grand && promotion) move.promotion = promotion;
            let safe = true;
            if (!position.captureRoyals) {
              const skipVerify = canFastPinSkip && from !== king && !alignedWithKing &&
                special.captureAt === undefined && !special.castle &&
                (!enemyHasHop || Math.abs(kingX - (to % size)) > 1 || Math.abs(kingY - toRow) > 1);
              if (!skipVerify) {
                const undo = make(position, move);
                safe = !attacked(position, from === king ? to : king, enemy, attackers, attackersLen);
                unmake(position, move, undo);
              }
            }
            if (safe) {
              moves.push(move);
              if (first) return true;
            }
          }
          return false;
        };
        if (visit(position, from, false, collectMove)) return;
        if (piece.type === "king" && !tactical) visitCastles(position, from, enemy, collectMove, attackers, attackersLen);
        if (piece.type === "pawn") {
          const capture = enPassantCapture(position, from);
          if (capture) collectMove(capture.target, { captureAt: capture.captureAt });
        }
      };
      if (onlyFrom === null) {
        for (let from = 0; from < board.length; from++) {
          if (!board[from] || board[from].side !== turn) continue;
          collect(from);
          if (first && moves.length) break;
        }
      } else {
        collect(onlyFrom);
      }
    } finally {
      if (useSharedStamp) stampBusy = false;
    }
    return moves;
  }

  function centrality(square, size, height) {
    return getGeometry(size, height).centerRaw[square];
  }

  function tacticalFeatures(position, input) {
    const { board, pieces, size, turn, height = size } = position;
    const area = board.length;
    const useShared = !attBusy;
    if (useShared) attBusy = true;
    const white = useShared ? sharedWhiteAtt : new Int16Array(area);
    const black = useShared ? sharedBlackAtt : new Int16Array(area);
    white.fill(0, 0, area);
    black.fill(0, 0, area);
    let activity = 0;
    try {
      for (let from = 0; from < area; from++) {
        const piece = board[from];
        if (!piece) continue;
        const isWhite = piece.side === "white";
        const sign = isWhite ? 1 : -1;
        const map = isWhite ? white : black;
        const definition = pieces[piece.type];
        const attacker = definition.royal ? 15001 : definition.value + 1;
        if (piece.type === "rose" || piece.type === "vanguard") {
          visit(position, from, true, to => {
            if (board[to]) {
              if (!map[to] || attacker < map[to]) map[to] = attacker;
            } else {
              activity += sign;
            }
            return false;
          });
          continue;
        }
        const col = from % size;
        const row = (from - col) / size;
        const forward = isWhite ? -1 : 1;
        const rules = definition.rules;
        for (let r = 0; r < rules.length; r++) {
          const rule = rules[r];
          if (rule.mode === "quiet") continue;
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
            if (target) {
              if (!map[to] || attacker < map[to]) map[to] = attacker;
            } else {
              activity += sign;
            }
            if (target || rule.type !== "slide") break;
          }
        }
      }
      input[22] = activity / (size * 7);
      const toMove = turn === "white" ? 1 : -1;
      for (let at = 0; at < area; at++) {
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
    } finally {
      if (useShared) attBusy = false;
    }
  }

  // Public API features() preserved exact to the bit.
  function features(position, ranged, tactics = true) {
    const { board, size, pieces, height = size } = position;
    const geom = getGeometry(size, height);
    const { colOf, rowOf, centerNorm, extent } = geom;
    const input = Array(tactics ? 29 : 22).fill(0);
    const whitePawns = sharedWhitePawns;
    const blackPawns = sharedBlackPawns;
    for (let f = 0; f < size; f++) { whitePawns[f] = 0; blackPawns[f] = 0; }
    let material = 0;
    let total = 0;
    let whiteKing = -1;
    let blackKing = -1;
    let whiteForce = 0;
    let blackForce = 0;
    for (let square = 0; square < board.length; square++) {
      const piece = board[square];
      if (!piece) continue;
      const definition = pieces[piece.type];
      const white = piece.side === "white";
      const sign = white ? 1 : -1;
      const row = rowOf[square];
      const progress = white ? extent - row : row;
      const center = centerNorm[square];
      if (piece.anchor !== undefined) continue;
      const value = piece.type === "megaKnight" && piece.hp === 1 ? Math.round(definition.value / 2) : definition.value;
      material += sign * value;
      if (piece.type === "king") {
        if (white) whiteKing = square;
        else blackKing = square;
        input[12] += sign * center;
        input[13] += sign * progress / extent;
        continue;
      }
      if (piece.type === "pawn") {
        const file = colOf[square];
        const advance = Math.max(0, progress - position.pawnHome) / Math.max(1, extent - position.pawnHome);
        if (white) whitePawns[file] |= 1 << row;
        else blackPawns[file] |= 1 << row;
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
      const longRange = ranged ? ranged[piece.type] : (getRuleMeta(definition.rules).longRange || piece.type === "vanguard");
      const developed = progress > 0;
      input[longRange ? 7 : 8] += sign / 4;
      input[longRange ? 9 : 10] += sign * center;
      input[11] += sign * Number(developed) / 4;
      input[14] += sign * Number(piece.type === "maharaja" || piece.type === "twin");
      input[15] += sign * Number(piece.type === "queen" || piece.type === "amazon");
      total += sign * (center * (longRange ? 18 : 28) + Number(developed) * (longRange ? 3 : 9));
    }
    for (let file = 0; file < size; file++) {
      const wp = whitePawns[file];
      const bp = blackPawns[file];
      if (wp) {
        const neighbors = (file > 0 ? whitePawns[file - 1] : 0) | (file + 1 < size ? whitePawns[file + 1] : 0);
        const blockers = (file > 0 ? blackPawns[file - 1] : 0) | bp | (file + 1 < size ? blackPawns[file + 1] : 0);
        if (!neighbors) input[16] += 0.25;
        if (wp & (wp - 1)) input[17] += 0.25;
        const front = 31 - Math.clz32(wp & -wp);
        const ahead = (1 << front) - 1;
        if (!(blockers & ahead) && position.whitePromotes) {
          const advance = (extent - front) / extent;
          input[18] += advance;
          total += 14 + 28 * advance;
        }
      }
      if (bp) {
        const neighbors = (file > 0 ? blackPawns[file - 1] : 0) | (file + 1 < size ? blackPawns[file + 1] : 0);
        const blockers = (file > 0 ? whitePawns[file - 1] : 0) | wp | (file + 1 < size ? whitePawns[file + 1] : 0);
        if (!neighbors) input[16] -= 0.25;
        if (bp & (bp - 1)) input[17] -= 0.25;
        const front = 31 - Math.clz32(bp);
        const ahead = ~((1 << (front + 1)) - 1);
        if (!(blockers & ahead) && position.blackPromotes) {
          const advance = front / extent;
          input[18] -= advance;
          total -= 14 + 28 * advance;
        }
      }
    }
    const phase = Math.min(1, (whiteForce + blackForce) / (size * 620));
    if (whiteKing >= 0 && blackKing >= 0 && !position.captureRoyals) {
      const shelter = (king, pawns, forward) => {
        const file = colOf[king];
        const row = rowOf[king] + forward;
        if (row < 0 || row > extent) return 0;
        const cover = 1 << row;
        return (((file > 0 && (pawns[file - 1] & cover)) ? 1 : 0) +
          ((pawns[file] & cover) ? 1 : 0) +
          ((file + 1 < size && (pawns[file + 1] & cover)) ? 1 : 0)) / 3;
      };
      input[19] = (shelter(whiteKing, whitePawns, -1) - shelter(blackKing, blackPawns, 1)) * phase;
      input[20] = input[12] * (1 - phase);
      total += 33 * input[19] - 22 * phase * input[12] + 32 * input[20];
      const lead = Math.sign(material);
      if (Math.abs(material) >= 440 && Math.min(whiteForce, blackForce) < 300) {
        const weak = lead > 0 ? blackKing : whiteKing;
        const gap = Math.max(Math.abs(colOf[whiteKing] - colOf[blackKing]),
          Math.abs(rowOf[whiteKing] - rowOf[blackKing]));
        input[21] = lead * (2 - 0.8 * gap / Math.max(size - 1, extent) - 1.2 * centerNorm[weak]);
        total += 110 * input[21];
      }
    }
    input[0] = Math.max(-2, Math.min(2, material / 1500));
    input[1] = position.turn === "white" ? 1 : -1;
    total += material - input[16] * 25 - input[17] * 30;
    if (tactics) tacticalFeatures(position, input);
    return { base: total, input };
  }

  function computeOddReluContextBias(packed, size, height, usesCustom, captureRoyals) {
    const c0 = size / 24;
    const c1 = height / 24;
    const c2 = (size * height) / 576;
    const c3 = Math.abs(size - height) / 24;
    const c4 = usesCustom ? 1 : 0;
    const c5 = size === height ? 1 : 0;
    const c6 = captureRoyals ? 1 : 0;
    const { k1, b1, flatWc } = packed;
    const b1Eff = new Float64Array(k1);
    for (let k = 0; k < k1; k++) {
      const off = k * 7;
      b1Eff[k] = b1[k] + flatWc[off] * c0 + flatWc[off + 1] * c1 + flatWc[off + 2] * c2 +
        flatWc[off + 3] * c3 + flatWc[off + 4] * c4 + flatWc[off + 5] * c5 + flatWc[off + 6] * c6;
    }
    return b1Eff;
  }

  function runOddRelu(input, packed, b1Eff, captureRoyals) {
    const { inDim, k1, k2, invScale, colW1, flatW2, b2, wOutHalf, bCr, clipCp, zBuf, h1Pos, h1Neg } = packed;
    zBuf.fill(0);
    for (let i = 0; i < inDim; i++) {
      const raw = input[i];
      if (raw === 0) continue;
      let v = raw * invScale[i];
      if (v > 7) v = 7;
      else if (v < -7) v = -7;
      const off = i * k1;
      for (let k = 0; k < k1; k++) zBuf[k] += colW1[off + k] * v;
    }
    if (k2 === 0) {
      let out = captureRoyals ? bCr : 0;
      for (let k = 0; k < k1; k++) {
        const z = zBuf[k];
        const b = b1Eff[k];
        const p = z + b > 0 ? z + b : 0;
        const m = -z + b > 0 ? -z + b : 0;
        out += wOutHalf[k] * (p - m);
      }
      return out > clipCp ? clipCp : out < -clipCp ? -clipCp : out;
    }
    for (let k = 0; k < k1; k++) {
      const z = zBuf[k];
      const b = b1Eff[k];
      h1Pos[k] = z + b > 0 ? z + b : 0;
      h1Neg[k] = -z + b > 0 ? -z + b : 0;
    }
    let out = captureRoyals ? bCr : 0;
    for (let j = 0; j < k2; j++) {
      const off = j * k1;
      const bj = b2[j];
      let vp = bj;
      let vn = bj;
      for (let k = 0; k < k1; k++) {
        const w = flatW2[off + k];
        vp += w * h1Pos[k];
        vn += w * h1Neg[k];
      }
      const hp = vp > 0 ? vp : 0;
      const hn = vn > 0 ? vn : 0;
      out += wOutHalf[j] * (hp - hn);
    }
    return out > clipCp ? clipCp : out < -clipCp ? -clipCp : out;
  }

  function weightsFor(position) {
    if (tierSpec?.oddReluModel) return tierSpec.oddReluModel;
    if (tierSpec?.mlpModel) return tierSpec.mlpModel;
    if (position.size === (position.height ?? position.size)) return weights;
    const usesCustom = position.board.some(piece => piece && !Object.hasOwn(standard, piece.type));
    return (usesCustom ? rectWeights : rectBaseWeights) || weights;
  }

  function runPackedNetwork(input, packed, route = "square", approxTanh = false) {
    if (packed.kind === "mlp") {
      const blend = packed.blendByRoute[route] ?? 1;
      if (!blend) return 0;
      const { inDim, mean, invScale, layers, bufA, bufB, clipCp, scaleOut } = packed;
      for (let i = 0; i < inDim; i++) {
        const z = (input[i] - mean[i]) * invScale[i];
        bufA[i] = z > 7 ? 7 : z < -7 ? -7 : z;
      }
      let cur = bufA;
      let nxt = bufB;
      for (let l = 0; l < layers.length; l++) {
        const { inDim: m, outDim: k, flatW, flatB } = layers[l];
        const isLast = l + 1 === layers.length;
        for (let o = 0; o < k; o++) {
          let sum = flatB[o];
          const off = o * m;
          for (let i = 0; i < m; i++) sum += flatW[off + i] * cur[i];
          nxt[o] = isLast ? sum : (sum > 0 ? sum : 0);
        }
        const tmp = cur;
        cur = nxt;
        nxt = tmp;
      }
      const raw = blend * scaleOut * cur[0];
      return raw > clipCp ? clipCp : raw < -clipCp ? -clipCp : raw;
    }
    const { neurons, cols, stride, flat, clipCp } = packed;
    let result = 0;
    if (approxTanh) {
      for (let n = 0; n < neurons; n++) {
        const offset = n * stride;
        let sum = 0;
        for (let i = 0; i < cols; i++) sum += flat[offset + i + 1] * input[i];
        result += flat[offset] * fastTanh(sum);
      }
    } else {
      for (let n = 0; n < neurons; n++) {
        const offset = n * stride;
        let sum = 0;
        for (let i = 0; i < cols; i++) sum += flat[offset + i + 1] * input[i];
        result += flat[offset] * Math.tanh(sum);
      }
    }
    return result > clipCp ? clipCp : result < -clipCp ? -clipCp : result;
  }

  function correction(input, model) {
    return runPackedNetwork(input, getPackedModel(model), "square", false);
  }

  function evaluate(position, neural = true, ranged) {
    const model = neural && !hasMega(position) ? weightsFor(position) : null;
    if (model && !Array.isArray(model) && model.kind === "odd_relu") {
      const packed = getPackedModel(model);
      if (packed.inDim > 30 || packed.topoWeights) {
        const k = createFastKernel(position, ranged);
        const baseVal = k.evalBaseFast(true, false);
        k.evalTacticalFast(false);
        const b1Eff = computeOddReluContextBias(packed, position.size, position.height ?? position.size, k.usesCustom, Boolean(position.captureRoyals));
        let nn = runOddRelu(sharedInput, packed, b1Eff, Boolean(position.captureRoyals));
        if (packed.topoWeights) {
          const tw = packed.topoWeights;
          const tAdd = tw[0] * sharedInput[30] + tw[1] * sharedInput[31] + tw[2] * sharedInput[32] +
            tw[3] * sharedInput[33] + tw[4] * sharedInput[34];
          nn += Math.max(-25, Math.min(25, tAdd));
        }
        return Math.round(baseVal + nn);
      }
      const { base, input } = features(position, ranged, true);
      const w = position.size;
      const h = position.height ?? w;
      const usesCustom = position.board.some(piece => piece && !Object.hasOwn(standard, piece.type));
      for (let i = 0; i < 29; i++) sharedInput[i] = input[i];
      sharedInput[29] = Math.max(-1800, Math.min(1800, base)) / 600;
      const b1Eff = computeOddReluContextBias(packed, w, h, usesCustom, Boolean(position.captureRoyals));
      return Math.round(base + runOddRelu(sharedInput, packed, b1Eff, Boolean(position.captureRoyals)));
    }
    if (model && !Array.isArray(model) && model.params) {
      const packed = getPackedModel(model);
      const { base, input } = features(position, ranged, true);
      const w = position.size;
      const h = position.height ?? w;
      const usesCustom = position.board.some(piece => piece && !Object.hasOwn(standard, piece.type));
      const route = w === h ? "square" : usesCustom ? "custom" : "rectangle";
      const capBase = Math.max(-1800, Math.min(1800, base));
      for (let i = 0; i < 29; i++) sharedInput[i] = input[i];
      sharedInput[29] = capBase / 600;
      sharedInput[30] = w / 24;
      sharedInput[31] = h / 24;
      sharedInput[32] = (w * h) / 576;
      sharedInput[33] = usesCustom ? 1 : 0;
      sharedInput[34] = w === h ? 1 : 0;
      sharedInput[35] = position.captureRoyals ? 1 : 0;
      return Math.round(base + runPackedNetwork(sharedInput, packed, route, false));
    }
    return evaluateFeatures(position, features(position, ranged, false), model);
  }

  function evaluateFeatures(position, { base, input }, model) {
    if (!model) return Math.round(base);
    if (Array.isArray(model) && model[0].length > 23) {
      input.length = model[0].length - 1;
      input.fill(0, 22);
      tacticalFeatures(position, input);
    }
    return Math.round(base + correction(input, model));
  }

  const defaultLevels = {
    beginner: { milliseconds: 70, maxDepth: 1, variation: 550 },
    quick: { milliseconds: 125, maxDepth: 6, quietDepth: 2, prune: true },
    club: { milliseconds: 420, maxDepth: 16, quietDepth: 3, prune: true },
    strong: { milliseconds: 660, maxDepth: 20, quietDepth: 4, prune: true },
    deep: { milliseconds: 700, maxDepth: 24, quietDepth: 4, prune: true }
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
        const clampedDepth = depth > 63 ? 63 : depth;
        if (entries[i] && (entries[i] >> 2) > clampedDepth && (keys[i] === key || ages[i] === age)) return;
        keys[i] = key;
        scores[i] = value;
        moves[i] = move;
        entries[i] = (clampedDepth << 2) | flag;
        ages[i] = age;
      }
    };
  }

  // ==========================================================================
  // HIGH-SPEED TYPED-ARRAY INTEGER SEARCH KERNEL (ZERO OBJECT ALLOCATION)
  // Move encoding (Uint32):
  //   bits  0..9  : from (0..575)
  //   bits 10..19 : to (0..575)
  //   bits 20..25 : promoType (0 = none, 1..63 = typeId)
  //   bits 26..27 : special (0 = normal, 1 = ep, 2 = castle, 3 = rosePass)
  //   bits 28..30 : castleIdx (0..7)
  // ==========================================================================
  function createFastKernel(position, rangedOverride) {
    const { board, size, pieces, height = size } = position;
    const geom = getGeometry(size, height);
    const { area, extent, colOf, rowOf, centerNorm, centerRawInt, roseHead, roseSq } = geom;
    const captureRoyals = Boolean(position.captureRoyals);
    const whitePromotes = Boolean(position.whitePromotes);
    const blackPromotes = Boolean(position.blackPromotes);
    const pawnHome = position.pawnHome ?? 1;
    const whiteHomeRow = extent - pawnHome;
    const blackHomeRow = pawnHome;

    const typeNames = Object.keys(pieces);
    const numTypes = typeNames.length;
    const nameToId = Object.create(null);
    for (let i = 0; i < numTypes; i++) nameToId[typeNames[i]] = i + 1;

    const kingId = nameToId.king || 0;
    const pawnId = nameToId.pawn || 0;
    const rookId = nameToId.rook || 0;
    const bishopId = nameToId.bishop || 0;
    const queenId = nameToId.queen || 0;
    const roseId = nameToId.rose || 0;
    const vanguardId = nameToId.vanguard || 0;
    const twinId = nameToId.twin || 0;

    const typeValue = new Int32Array(numTypes + 1);
    const typeCapVal = new Float64Array(numTypes + 1);
    const typeAttCode = new Int16Array(numTypes + 1);
    const typeRoyal = new Uint8Array(numTypes + 1);
    const typeLongRange = new Uint8Array(numTypes + 1);
    const typeHasHop = new Uint8Array(numTypes + 1);
    const typeUnusualHop = new Uint8Array(numTypes + 1);
    const typeIsMaharajaTwin = new Uint8Array(numTypes + 1);
    const typeIsQueenAmazon = new Uint8Array(numTypes + 1);
    const typeRulePower = new Float64Array(numTypes + 1);
    const typeMeta = new Array(numTypes + 1);
    const typeMovesW = new Array(numTypes + 1);
    const typeMovesB = new Array(numTypes + 1);
    let usesCustom = false;

    for (let id = 1; id <= numTypes; id++) {
      const name = typeNames[id - 1];
      const def = pieces[name];
      typeValue[id] = def.value;
      typeCapVal[id] = Math.min(1100, def.value);
      typeRoyal[id] = def.royal ? 1 : 0;
      typeAttCode[id] = def.royal ? 15001 : def.value + 1;
      const meta = getRuleMeta(def.rules);
      typeMeta[id] = meta;
      const lr = rangedOverride ? Boolean(rangedOverride[name]) : (meta.longRange || name === "vanguard");
      typeLongRange[id] = lr ? 1 : 0;
      typeHasHop[id] = meta.hasHop ? 1 : 0;
      typeUnusualHop[id] = meta.unusualHop ? 1 : 0;
      typeIsMaharajaTwin[id] = (name === "maharaja" || name === "twin") ? 1 : 0;
      typeIsQueenAmazon[id] = (name === "queen" || name === "amazon") ? 1 : 0;
      typeRulePower[id] = name === "rose" ? 1.2 : name === "vanguard" ? 1.35 :
        (meta.slideCount * 0.22 + meta.leapCount * 0.06 + meta.hopCount * 0.12);
      const compiled = getCompiledMoves(geom, def.rules);
      typeMovesW[id] = compiled[0];
      typeMovesB[id] = compiled[1];
    }

    // Precompute piece-square positional tables & NN linear feature tables [sideIdx 0=W, 1=B][id][sq].
    const stride = (numTypes + 1) * area;
    const pstPos = new Float64Array(2 * stride);
    const pawnAdvTable = new Float64Array(2 * area);
    const pawnAdv2Table = new Float64Array(2 * area);
    const kingProgTable = new Float64Array(2 * area);
    const devTable = new Float64Array(2 * area);
    const denomPawn = Math.max(1, extent - pawnHome);

    for (let sq = 0; sq < area; sq++) {
      const row = rowOf[sq];
      const cNorm = centerNorm[sq];
      for (let sIdx = 0; sIdx < 2; sIdx++) {
        const sign = sIdx === 0 ? 1 : -1;
        const prog = sIdx === 0 ? extent - row : row;
        const dev = prog > 0 ? 1 : 0;
        devTable[sIdx * area + sq] = sign * dev * 0.25;
        kingProgTable[sIdx * area + sq] = sign * prog / extent;
        const adv = Math.max(0, prog - pawnHome) / denomPawn;
        pawnAdvTable[sIdx * area + sq] = sign * adv;
        pawnAdv2Table[sIdx * area + sq] = sign * adv * adv;
        for (let id = 1; id <= numTypes; id++) {
          const idx = sIdx * stride + id * area + sq;
          if (id === kingId) {
            pstPos[idx] = 0;
          } else if (id === pawnId) {
            pstPos[idx] = sign * (adv * 36 + adv * adv * 32 + cNorm * 9);
          } else {
            const lr = typeLongRange[id];
            pstPos[idx] = sign * (cNorm * (lr ? 18 : 28) + dev * (lr ? 3 : 9));
          }
        }
      }
    }

    // Zobrist tokens (board + separate pawn-only Zobrist for PawnHash).
    const tokens = new Uint32Array(numTypes * area * 4);
    let zSeed = 0x6b632c77;
    for (let i = 0; i < tokens.length; i++) {
      zSeed ^= zSeed << 13;
      zSeed ^= zSeed >>> 17;
      zSeed ^= zSeed << 5;
      tokens[i] = zSeed;
    }
    const half = 67108864;
    const evalSaltLow = (Math.imul(size * 31 + height, 0x9e3779b1) ^ (captureRoyals ? 0x5bd1e995 : 0)) >>> 0;

    // Castling rights compiled to flat arrays (up to 8).
    const origCastles = position.castles;
    const numCastles = origCastles.length;
    const cSide = new Int8Array(numCastles);
    const cKing = new Int16Array(numCastles);
    const cRook = new Int16Array(numCastles);
    const cKingTo = new Int16Array(numCastles);
    const cRookTo = new Int16Array(numCastles);
    const cStep = new Int8Array(numCastles);
    const cZLow = new Int32Array(numCastles);
    const cZHigh = new Int32Array(numCastles);
    for (let i = 0; i < numCastles; i++) {
      const r = origCastles[i];
      cSide[i] = r.side === "white" ? 1 : -1;
      cKing[i] = r.king;
      cRook[i] = r.rook;
      cKingTo[i] = r.kingTo;
      cRookTo[i] = r.rookTo;
      cStep[i] = Math.sign(r.kingTo - r.king);
      const k = r.king + area * (r.rook + area * r.kingTo);
      cZLow[i] = Math.imul(k ^ 0xba3d2ab4, 0x27d4eb2d) ^ Math.imul(r.rookTo + 1, 0x9e3779b1);
      cZHigh[i] = Math.imul(k ^ 0x2742d593, 0x165667b1) ^ Math.imul(r.rookTo + 1, 0x85ebca77);
    }
    let castleMask = (1 << numCastles) - 1;

    // Grand Chess promotion limits.
    const hasGrand = Boolean(position.promotionLimits);
    const grandLimitIds = [];
    const grandLimits = [];
    if (hasGrand) {
      for (const [tName, lim] of Object.entries(position.promotionLimits)) {
        if (nameToId[tName]) {
          grandLimitIds.push(nameToId[tName]);
          grandLimits.push(lim);
        }
      }
    }
    const whiteTypeCounts = new Uint8Array(numTypes + 1);
    const blackTypeCounts = new Uint8Array(numTypes + 1);

    // Mutable flat board state + incremental accumulators.
    const bType = new Uint8Array(area);
    const bSide = new Int8Array(area);
    const pieceSquares = new Int16Array(area);
    const squarePos = new Int16Array(area).fill(-1);
    const enemyScratch = new Int16Array(area);
    const ownScratch = new Int16Array(area);
    const wPawns = new Int32Array(size);
    const bPawns = new Int32Array(size);

    let pieceCount = 0;
    let turnSide = position.turn === "white" ? 1 : -1;
    let epFrom = position.enPassant ? position.enPassant.from : -1;
    let epTo = position.enPassant ? position.enPassant.to : -1;
    let whiteKing = -1;
    let blackKing = -1;
    let blackPieces = 0;
    let boardLow = 0;
    let boardHigh = 0;
    let pawnLow = evalSaltLow;
    let pawnHigh = (whitePromotes ? 0x13579bdf : 0) ^ (blackPromotes ? 0x2468ace0 : 0);

    // Incremental eval accumulators.
    let matSum = 0;
    let posSum = 0;
    let whiteForce = 0;
    let blackForce = 0;
    let rulePowerBalance = 0;
    let in2 = 0, in3 = 0, in4 = 0, in5 = 0;
    let in7 = 0, in8 = 0, in9 = 0, in10 = 0, in11 = 0;
    let in12 = 0, in13 = 0, in14 = 0, in15 = 0;

    function addPieceAcc(id, side, sq) {
      const sIdx = side === 1 ? 0 : 1;
      const zOff = (((id - 1) * 2 + sIdx) * area + sq) * 2;
      const tl = tokens[zOff];
      const th = tokens[zOff + 1];
      boardLow ^= tl;
      boardHigh ^= th;
      if (side === 1) whiteTypeCounts[id]++;
      else { blackTypeCounts[id]++; blackPieces++; }

      const val = typeValue[id];
      matSum += side * val;
      posSum += pstPos[sIdx * stride + id * area + sq];
      const cNorm = centerNorm[sq];
      if (id === kingId) {
        if (side === 1) whiteKing = sq;
        else blackKing = sq;
        in12 += side * cNorm;
        in13 += kingProgTable[sIdx * area + sq];
        return;
      }
      if (typeRoyal[id]) {
        if (side === 1) whiteKing = sq;
        else blackKing = sq;
      } else {
        if (side === 1) whiteForce += val;
        else blackForce += val;
        rulePowerBalance += side * typeRulePower[id];
      }
      if (id === pawnId) {
        pawnLow ^= tl;
        pawnHigh ^= th;
        const col = colOf[sq];
        const bit = 1 << rowOf[sq];
        if (side === 1) wPawns[col] |= bit;
        else bPawns[col] |= bit;
        const paIdx = sIdx * area + sq;
        in2 += side * 0.25;
        in3 += pawnAdvTable[paIdx];
        in4 += pawnAdv2Table[paIdx];
        in5 += side * cNorm * 0.25;
        return;
      }
      if (typeLongRange[id]) {
        in7 += side * 0.25;
        in9 += side * cNorm;
      } else {
        in8 += side * 0.25;
        in10 += side * cNorm;
      }
      in11 += devTable[sIdx * area + sq];
      if (typeIsMaharajaTwin[id]) in14 += side;
      if (typeIsQueenAmazon[id]) in15 += side;
    }

    function removePieceAcc(id, side, sq) {
      const sIdx = side === 1 ? 0 : 1;
      const zOff = (((id - 1) * 2 + sIdx) * area + sq) * 2;
      const tl = tokens[zOff];
      const th = tokens[zOff + 1];
      boardLow ^= tl;
      boardHigh ^= th;
      if (side === 1) whiteTypeCounts[id]--;
      else { blackTypeCounts[id]--; blackPieces--; }

      const val = typeValue[id];
      matSum -= side * val;
      posSum -= pstPos[sIdx * stride + id * area + sq];
      const cNorm = centerNorm[sq];
      if (id === kingId) {
        in12 -= side * cNorm;
        in13 -= kingProgTable[sIdx * area + sq];
        return;
      }
      if (!typeRoyal[id]) {
        if (side === 1) whiteForce -= val;
        else blackForce -= val;
        rulePowerBalance -= side * typeRulePower[id];
      }
      if (id === pawnId) {
        pawnLow ^= tl;
        pawnHigh ^= th;
        const col = colOf[sq];
        const bit = ~(1 << rowOf[sq]);
        if (side === 1) wPawns[col] &= bit;
        else bPawns[col] &= bit;
        const paIdx = sIdx * area + sq;
        in2 -= side * 0.25;
        in3 -= pawnAdvTable[paIdx];
        in4 -= pawnAdv2Table[paIdx];
        in5 -= side * cNorm * 0.25;
        return;
      }
      if (typeLongRange[id]) {
        in7 -= side * 0.25;
        in9 -= side * cNorm;
      } else {
        in8 -= side * 0.25;
        in10 -= side * cNorm;
      }
      in11 -= devTable[sIdx * area + sq];
      if (typeIsMaharajaTwin[id]) in14 -= side;
      if (typeIsQueenAmazon[id]) in15 -= side;
    }

    const addSq = sq => {
      const idx = pieceCount++;
      pieceSquares[idx] = sq;
      squarePos[sq] = idx;
    };
    const removeSq = sq => {
      const idx = squarePos[sq];
      const last = pieceSquares[--pieceCount];
      pieceSquares[idx] = last;
      squarePos[last] = idx;
      squarePos[sq] = -1;
    };
    const moveSq = (from, to) => {
      const idx = squarePos[from];
      pieceSquares[idx] = to;
      squarePos[to] = idx;
      squarePos[from] = -1;
    };

    for (let sq = 0; sq < area; sq++) {
      const p = board[sq];
      if (!p) continue;
      if (!Object.hasOwn(standard, p.type)) usesCustom = true;
      const id = nameToId[p.type];
      const side = p.side === "white" ? 1 : -1;
      bType[sq] = id;
      bSide[sq] = side;
      addSq(sq);
      addPieceAcc(id, side, sq);
    }
    const route = size === height ? "square" : usesCustom ? "custom" : "rectangle";

    // Preallocated ply undo stack.
    const uCapType = new Uint8Array(MAX_PLY + 8);
    const uCapSq = new Int16Array(MAX_PLY + 8);
    const uEpFrom = new Int16Array(MAX_PLY + 8);
    const uEpTo = new Int16Array(MAX_PLY + 8);
    const uCastle = new Uint8Array(MAX_PLY + 8);
    const uWK = new Int16Array(MAX_PLY + 8);
    const uBK = new Int16Array(MAX_PLY + 8);

    function stepMake(ply, m) {
      const from = m & 1023;
      const to = (m >>> 10) & 1023;
      const promo = (m >>> 20) & 63;
      const spec = (m >>> 26) & 3;
      const movingId = bType[from];
      const side = turnSide;

      uEpFrom[ply] = epFrom;
      uEpTo[ply] = epTo;
      uCastle[ply] = castleMask;
      uWK[ply] = whiteKing;
      uBK[ply] = blackKing;

      if (spec === 3) {
        // Rose full-circuit pass.
        uCapType[ply] = 0;
        epFrom = -1;
        epTo = -1;
        turnSide = -side;
        return;
      }
      if (spec === 2) {
        // Castling.
        const cIdx = (m >>> 28) & 7;
        const rFrom = cRook[cIdx];
        const rTo = cRookTo[cIdx];
        uCapType[ply] = 0;
        removePieceAcc(kingId, side, from);
        removePieceAcc(rookId, side, rFrom);
        bType[from] = 0; bSide[from] = 0;
        bType[rFrom] = 0; bSide[rFrom] = 0;
        removeSq(from);
        removeSq(rFrom);
        bType[to] = kingId; bSide[to] = side;
        bType[rTo] = rookId; bSide[rTo] = side;
        addSq(to);
        addSq(rTo);
        addPieceAcc(kingId, side, to);
        addPieceAcc(rookId, side, rTo);
        for (let i = 0; i < numCastles; i++) {
          if (cSide[i] === side) castleMask &= ~(1 << i);
        }
        epFrom = -1;
        epTo = -1;
        turnSide = -side;
        return;
      }

      const capSq = spec === 1 ? epTo : to;
      const capId = bType[capSq];
      uCapType[ply] = capId;
      uCapSq[ply] = capSq;

      removePieceAcc(movingId, side, from);
      bType[from] = 0;
      bSide[from] = 0;

      if (capId) {
        removePieceAcc(capId, -side, capSq);
        removeSq(capSq);
        bType[capSq] = 0;
        bSide[capSq] = 0;
        if (typeRoyal[capId]) {
          if (side === 1) blackKing = -1;
          else whiteKing = -1;
        }
      }

      moveSq(from, to);
      const placedId = promo || movingId;
      bType[to] = placedId;
      bSide[to] = side;
      addPieceAcc(placedId, side, to);

      if (castleMask && (movingId === kingId || movingId === rookId || capId === rookId)) {
        for (let i = 0; i < numCastles; i++) {
          if (!(castleMask & (1 << i))) continue;
          if (cKing[i] === from || cRook[i] === from || cRook[i] === capSq) {
            castleMask &= ~(1 << i);
          }
        }
      }

      if (movingId === pawnId && !promo && (from - to === 2 * size || to - from === 2 * size)) {
        epFrom = from;
        epTo = to;
      } else {
        epFrom = -1;
        epTo = -1;
      }
      turnSide = -side;
    }

    function stepUnmake(ply, m) {
      const from = m & 1023;
      const to = (m >>> 10) & 1023;
      const promo = (m >>> 20) & 63;
      const spec = (m >>> 26) & 3;
      const side = -turnSide;
      turnSide = side;
      epFrom = uEpFrom[ply];
      epTo = uEpTo[ply];
      castleMask = uCastle[ply];

      if (spec === 3) return;
      if (spec === 2) {
        const cIdx = (m >>> 28) & 7;
        const rFrom = cRook[cIdx];
        const rTo = cRookTo[cIdx];
        removePieceAcc(rookId, side, rTo);
        removePieceAcc(kingId, side, to);
        removeSq(rTo);
        removeSq(to);
        bType[rTo] = 0; bSide[rTo] = 0;
        bType[to] = 0; bSide[to] = 0;
        bType[from] = kingId; bSide[from] = side;
        bType[rFrom] = rookId; bSide[rFrom] = side;
        addSq(rFrom);
        addSq(from);
        addPieceAcc(rookId, side, rFrom);
        addPieceAcc(kingId, side, from);
        whiteKing = uWK[ply];
        blackKing = uBK[ply];
        return;
      }

      const placedId = bType[to];
      const origId = promo ? pawnId : placedId;
      removePieceAcc(placedId, side, to);
      bType[to] = 0;
      bSide[to] = 0;
      moveSq(to, from);
      bType[from] = origId;
      bSide[from] = side;
      addPieceAcc(origId, side, from);

      const capId = uCapType[ply];
      if (capId) {
        const capSq = uCapSq[ply];
        bType[capSq] = capId;
        bSide[capSq] = -side;
        addSq(capSq);
        addPieceAcc(capId, -side, capSq);
      }
      whiteKing = uWK[ply];
      blackKing = uBK[ply];
    }

    function isRoseAttacking(from, targetSq) {
      const base = from * 16;
      for (let p = 0; p < 16; p++) {
        const start = roseHead[base + p];
        const end = roseHead[base + p + 1];
        for (let k = start; k < end; k++) {
          const sq = roseSq[k];
          if (sq === from) break;
          if (sq === targetSq) return true;
          if (bType[sq]) break;
        }
      }
      return false;
    }

    function isVanguardAttackingFast(from, bySide, square, ignoreSq = -1) {
      const fromX = colOf[from];
      const fromY = rowOf[from];
      const targetX = colOf[square];
      const targetY = rowOf[square];
      const forward = -bySide;
      const dx = targetX - fromX;
      const dy = (targetY - fromY) * forward;
      if (!inVanguardZone(dx, dy)) return false;
      if (dy === -1) return true;
      if (dy === 0) {
        const step = dx > 0 ? 1 : -1;
        for (let x = fromX + step; x !== targetX; x += step) {
          const sq = fromY * size + x;
          if (sq !== ignoreSq && bType[sq]) return false;
        }
        return true;
      }
      const aMax = Math.abs(dx);
      const s = dx > 0 ? 1 : -1;
      const stride = dy + 1;
      vgAttPass[0] = 1;
      for (let y = 1; y <= dy; y++) {
        if (y === dy && aMax === 0) return Boolean(vgAttPass[y - 1]);
        const sq = (fromY + y * forward) * size + fromX;
        vgAttPass[y] = vgAttPass[y - 1] && (sq === ignoreSq || !bType[sq]) ? 1 : 0;
      }
      for (let a = 1; a <= aMax; a++) {
        const sq = fromY * size + fromX + s * a;
        vgAttPass[a * stride] = vgAttPass[(a - 1) * stride] && (sq === ignoreSq || !bType[sq]) ? 1 : 0;
      }
      for (let a = 1; a <= aMax; a++) {
        const x = fromX + s * a;
        const base = a * stride;
        const prev = (a - 1) * stride;
        for (let y = 1; y <= dy; y++) {
          const reach = y === a ? vgAttPass[prev + y - 1] :
            y > a ? (vgAttPass[base + y - 1] | vgAttPass[prev + y - 1]) :
            (vgAttPass[prev + y] | vgAttPass[prev + y - 1]);
          if (a === aMax && y === dy) return Boolean(reach);
          const sq = (fromY + y * forward) * size + x;
          vgAttPass[base + y] = reach && (sq === ignoreSq || !bType[sq]) ? 1 : 0;
        }
      }
      return false;
    }

    function emitVanguardFast(from, side, enemy, onSq) {
      const col = colOf[from];
      const row = rowOf[from];
      const forward = -side;
      const backRow = row - forward;
      if (backRow >= 0 && backRow < height) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = col + dx;
          if (x >= 0 && x < size) {
            const to = backRow * size + x;
            const occSide = bSide[to];
            if (!occSide || (occSide === enemy && (captureRoyals || !typeRoyal[bType[to]]))) {
              if (onSq(to)) return true;
            }
          }
        }
      }
      for (const s of [-1, 1]) {
        for (let x = col + s; x >= 0 && x < size; x += s) {
          const to = row * size + x;
          const occSide = bSide[to];
          if (!occSide || (occSide === enemy && (captureRoyals || !typeRoyal[bType[to]]))) {
            if (onSq(to)) return true;
          }
          if (occSide) break;
        }
      }
      const maxF = Math.min(VANGUARD_CONFIG.forwardMax, forward < 0 ? row : height - 1 - row);
      if (maxF < VANGUARD_CONFIG.forwardMin) return false;
      const maxL = VANGUARD_CONFIG.lateralHalfWidth;
      const stride = maxF + 1;
      vgPass[0] = 1;
      for (let y = 1; y <= maxF; y++) {
        if (!vgPass[y - 1]) { vgPass[y] = 0; continue; }
        const to = (row + y * forward) * size + col;
        const occSide = bSide[to];
        if (!occSide || (occSide === enemy && (captureRoyals || !typeRoyal[bType[to]]))) {
          if (onSq(to)) return true;
        }
        vgPass[y] = occSide ? 0 : 1;
      }
      for (const s of [-1, 1]) {
        const maxA = Math.min(maxL, s < 0 ? col : size - 1 - col);
        if (maxA < 1) continue;
        for (let a = 1; a <= maxA; a++) {
          vgPass[a * stride] = vgPass[(a - 1) * stride] && !bSide[row * size + col + s * a] ? 1 : 0;
        }
        for (let a = 1; a <= maxA; a++) {
          const x = col + s * a;
          const base = a * stride;
          const prev = (a - 1) * stride;
          for (let y = 1; y <= maxF; y++) {
            const reach = y === a ? vgPass[prev + y - 1] :
              y > a ? (vgPass[base + y - 1] | vgPass[prev + y - 1]) :
              (vgPass[prev + y] | vgPass[prev + y - 1]);
            if (!reach) { vgPass[base + y] = 0; continue; }
            const to = (row + y * forward) * size + x;
            const occSide = bSide[to];
            if (!occSide || (occSide === enemy && (captureRoyals || !typeRoyal[bType[to]]))) {
              if (onSq(to)) return true;
            }
            vgPass[base + y] = occSide ? 0 : 1;
          }
        }
      }
      return false;
    }

    function isAttacked(square, bySide, list, listLen) {
      if (square < 0) return false;
      const targetX = colOf[square];
      const targetY = rowOf[square];
      const forward = -bySide; // white (+1) -> -1, black (-1) -> +1
      for (let i = 0; i < listLen; i++) {
        const from = list[i];
        if (bSide[from] !== bySide) continue;
        const id = bType[from];
        const dx = targetX - colOf[from];
        const rawDy = targetY - rowOf[from];
        if (id === roseId) {
          if (dx >= -6 && dx <= 6 && rawDy >= -6 && rawDy <= 6 && isRoseAttacking(from, square)) return true;
          continue;
        }
        if (id === vanguardId) {
          if (isVanguardAttackingFast(from, bySide, square)) return true;
          continue;
        }
        const meta = typeMeta[id];
        const oIdx = offsetIndex(dx, rawDy * forward);
        const fast = meta.attFlat[oIdx];
        if (!fast) continue;
        if (fast === 1) return true;
        if (fast > 1) {
          const hopper = fast & 1;
          const dist = (fast >>> 1) & 31;
          const rdx = ((fast >>> 6) & 63) - 24;
          const rdy = ((fast >>> 12) & 63) - 24;
          const strideSq = rdx + rdy * forward * size;
          if (hopper && !bType[square - strideSq]) continue;
          const clearSteps = dist - hopper;
          let step = 1;
          while (step < clearSteps && !bType[from + step * strideSq]) step++;
          if (step === clearSteps) return true;
          continue;
        }
        for (let path = meta.cells[oIdx]; path; path = path.next) {
          if (path.distance === 1) return true;
          const strideSq = path.dx + path.dy * forward * size;
          if (path.hopper && !bType[square - strideSq]) continue;
          const clearSteps = path.distance - Number(path.hopper);
          let step = 1;
          while (step < clearSteps && !bType[from + step * strideSq]) step++;
          if (step === clearSteps) return true;
        }
      }
      return false;
    }

    function isSideInCheck(side) {
      if (captureRoyals) {
        if (side === 1) return isAttacked(whiteKing, -1, pieceSquares, pieceCount);
        if (blackPieces === 1) {
          let lastSq = -1;
          for (let i = 0; i < pieceCount; i++) {
            const sq = pieceSquares[i];
            if (bSide[sq] === -1) { lastSq = sq; break; }
          }
          return isAttacked(lastSq, 1, pieceSquares, pieceCount);
        }
        return false;
      }
      const kSq = side === 1 ? whiteKing : blackKing;
      return isAttacked(kSq, -side, pieceSquares, pieceCount);
    }

    function goalWinnerSide() {
      if (!captureRoyals) return 0;
      if (whiteKing < 0) return -1;
      return blackPieces > 0 ? 0 : 1;
    }

    function hashKey() {
      const turnBit = turnSide === -1 ? 1 : 0;
      const meta = (epFrom >= 0 ? 1 + epFrom + epTo * area : 0) * 2 + turnBit;
      let low = boardLow ^ Math.imul(meta ^ 0x146ca54f, 0x9e3779b1);
      let high = boardHigh ^ Math.imul(meta ^ 0x29ae871b, 0x85ebca77);
      if (castleMask) {
        for (let i = 0; i < numCastles; i++) {
          if (castleMask & (1 << i)) {
            low ^= cZLow[i];
            high ^= cZHigh[i];
          }
        }
      }
      return (high & (half - 1)) * half + (low & (half - 1));
    }

    function boardOnlyHashKey() {
      const turnBit = turnSide === -1 ? 1 : 0;
      const low = (boardLow ^ (turnBit * 0x9e3779b1)) >>> 0;
      const high = (boardHigh ^ (turnBit * 0x85ebca77)) >>> 0;
      return (high & (half - 1)) * half + (low & (half - 1));
    }

    function hashFromPositionKey(keyStr) {
      if (typeof keyStr !== "string") return -1;
      const parts = keyStr.split("|");
      if (parts.length !== 4) return -1;
      const [arrStr, turnStr, rightsStr, epStr] = parts;
      let cMask = 0;
      if (rightsStr) {
        const rItems = rightsStr.split(",");
        for (let r = 0; r < rItems.length; r++) {
          let found = -1;
          for (let i = 0; i < numCastles; i++) {
            if (cKing[i] + ":" + cRook[i] === rItems[r]) { found = i; break; }
          }
          if (found < 0) return -1;
          cMask |= (1 << found);
        }
      }
      let parsedEpFrom = -1;
      let parsedEpTo = -1;
      if (epStr) {
        const sep = epStr.indexOf(":");
        if (sep < 0) return -1;
        parsedEpFrom = Number(epStr.slice(0, sep));
        parsedEpTo = Number(epStr.slice(sep + 1));
      }
      let bLow = 0;
      let bHigh = 0;
      let sq = 0;
      let start = 0;
      const len = arrStr.length;
      for (let idx = 0; idx <= len; idx++) {
        if (idx === len || arrStr.charCodeAt(idx) === 44) {
          if (idx > start) {
            const sIdx = arrStr.charCodeAt(start) === 119 ? 0 : 1;
            const id = nameToId[arrStr.slice(start + 1, idx)];
            if (!id || sq >= area) return -1;
            const zOff = (((id - 1) * 2 + sIdx) * area + sq) * 2;
            bLow ^= tokens[zOff];
            bHigh ^= tokens[zOff + 1];
          }
          sq++;
          start = idx + 1;
        }
      }
      if (sq !== area) return -1;
      const turnBit = turnStr === "black" ? 1 : 0;
      const meta = (parsedEpFrom >= 0 ? 1 + parsedEpFrom + parsedEpTo * area : 0) * 2 + turnBit;
      let low = bLow ^ Math.imul(meta ^ 0x146ca54f, 0x9e3779b1);
      let high = bHigh ^ Math.imul(meta ^ 0x29ae871b, 0x85ebca77);
      if (cMask) {
        for (let i = 0; i < numCastles; i++) {
          if (cMask & (1 << i)) {
            low ^= cZLow[i];
            high ^= cZHigh[i];
          }
        }
      }
      return (high & (half - 1)) * half + (low & (half - 1));
    }

    // Check legal move safety without stepMake/stepUnmake allocations.
    function isLegalStep(from, to, spec, cIdx, king, enemySide, attackers, attackersLen) {
      const origFromT = bType[from];
      const origFromS = bSide[from];
      if (spec === 3) {
        return !isAttacked(king, enemySide, attackers, attackersLen);
      }
      if (spec === 2) {
        const rFrom = cRook[cIdx];
        const rTo = cRookTo[cIdx];
        bType[from] = 0; bSide[from] = 0;
        bType[rFrom] = 0; bSide[rFrom] = 0;
        bType[to] = kingId; bSide[to] = origFromS;
        bType[rTo] = rookId; bSide[rTo] = origFromS;
        const ok = !isAttacked(to, enemySide, attackers, attackersLen);
        bType[to] = 0; bSide[to] = 0;
        bType[rTo] = 0; bSide[rTo] = 0;
        bType[from] = origFromT; bSide[from] = origFromS;
        bType[rFrom] = rookId; bSide[rFrom] = origFromS;
        return ok;
      }
      const capSq = spec === 1 ? epTo : to;
      const capT = bType[capSq];
      const capS = bSide[capSq];
      bType[from] = 0; bSide[from] = 0;
      bType[capSq] = 0; bSide[capSq] = 0;
      bType[to] = origFromT; bSide[to] = origFromS;
      const testKing = from === king ? to : king;
      const ok = !isAttacked(testKing, enemySide, attackers, attackersLen);
      bType[to] = 0; bSide[to] = 0;
      bType[capSq] = capT; bSide[capSq] = capS;
      bType[from] = origFromT; bSide[from] = origFromS;
      return ok;
    }

    // Generate legal moves directly into MOVE_STACK[baseIdx .. returnEndIdx).
    const enemyMaskScratch = new Array(32);
    const grandPromoIds = new Uint8Array(32);

    function generateMoves(baseIdx, firstOnly, tactical, knownCheckKnown, knownInCheck, stopFn) {
      let out = baseIdx;
      const side = turnSide;
      const enemy = -side;
      const king = captureRoyals ? -1 : (side === 1 ? whiteKing : blackKing);
      if (captureRoyals ? goalWinnerSide() !== 0 : king < 0) return out;

      let attackersLen = 0;
      let enemyHasRose = false;
      let enemyHasHop = false;
      let enemyHasUnusualHop = false;
      let numMasks = 0;
      const kingX = king >= 0 ? colOf[king] : 0;
      const kingY = king >= 0 ? rowOf[king] : 0;
      const enemyForward = -enemy;

      let ownLen = 0;
      for (let i = 0; i < pieceCount; i++) {
        const sq = pieceSquares[i];
        const pSide = bSide[sq];
        if (pSide === side) {
          ownScratch[ownLen++] = sq;
        } else if (!captureRoyals) {
          enemyScratch[attackersLen++] = sq;
          const id = bType[sq];
          if (id === roseId) {
            if (Math.abs(kingX - colOf[sq]) <= 6 && Math.abs(kingY - rowOf[sq]) <= 6) enemyHasRose = true;
          } else if (id === vanguardId) {
            if (inVanguardZone(kingX - colOf[sq], (kingY - rowOf[sq]) * enemyForward)) enemyHasRose = true;
          } else {
            if (typeHasHop[id]) enemyHasHop = true;
            if (typeUnusualHop[id]) enemyHasUnusualHop = true;
            if (typeLongRange[id]) {
              const rm = typeMeta[id].rayMask;
              let seen = false;
              for (let m = 0; m < numMasks; m++) if (enemyMaskScratch[m] === rm) { seen = true; break; }
              if (!seen) enemyMaskScratch[numMasks++] = rm;
            }
          }
        }
      }

      const inChk = !captureRoyals && (knownCheckKnown ? knownInCheck : isAttacked(king, enemy, enemyScratch, attackersLen));
      const canFastPinSkip = !captureRoyals && !inChk && !enemyHasRose && !enemyHasUnusualHop;

      let grandCount = 0;
      if (hasGrand) {
        const ownCounts = side === 1 ? whiteTypeCounts : blackTypeCounts;
        for (let g = 0; g < grandLimitIds.length; g++) {
          const gid = grandLimitIds[g];
          if (ownCounts[gid] < grandLimits[g]) grandPromoIds[grandCount++] = gid;
        }
      }

      const sidePromotes = side === 1 ? whitePromotes : blackPromotes;
      const sideHomeRow = side === 1 ? whiteHomeRow : blackHomeRow;
      const pawnStep = side === 1 ? -size : size;
      const sideTables = side === 1 ? typeMovesW : typeMovesB;

      for (let idx = 0; idx < ownLen; idx++) {
        stopFn();
        const from = ownScratch[idx];
        const id = bType[from];
        let stamp = ++nextStamp;
        if (stamp >= 0xfffffffe) { destStamps.fill(0); nextStamp = 1; stamp = 1; }

        let alignedWithKing = true;
        if (canFastPinSkip && from !== king) {
          alignedWithKing = false;
          if (numMasks > 0) {
            const rayIdx = offsetIndex(kingX - colOf[from], (kingY - rowOf[from]) * enemyForward);
            for (let m = 0; m < numMasks; m++) {
              if (enemyMaskScratch[m][rayIdx]) { alignedWithKing = true; break; }
            }
          }
        }

        const canPromote = id === pawnId && sidePromotes;

        const tryEmit = (to, spec, cIdx) => {
          if (spec !== 2) {
            if (destStamps[to] === stamp) return false;
            destStamps[to] = stamp;
          }
          const toRow = rowOf[to];
          const dist = canPromote ? (side === 1 ? toRow : extent - toRow) : height;
          const grand = canPromote && hasGrand && dist <= 2;
          const capSq = spec === 1 ? epTo : to;
          const isCap = spec !== 2 && spec !== 3 && bType[capSq] !== 0;

          const skipVerify = !captureRoyals && canFastPinSkip && from !== king && !alignedWithKing &&
            spec === 0 && (!enemyHasHop || Math.abs(kingX - colOf[to]) > 1 || Math.abs(kingY - toRow) > 1);

          if (!grand) {
            const promo = (canPromote && dist === 0) ? queenId : 0;
            if (tactical && !promo && !isCap) return false;
            if (!captureRoyals && !skipVerify && !isLegalStep(from, to, spec, cIdx, king, enemy, enemyScratch, attackersLen)) {
              return false;
            }
            MOVE_STACK[out++] = (from | (to << 10) | (promo << 20) | (spec << 26) | (cIdx << 28)) >>> 0;
            return firstOnly;
          }

          // Grand Chess multi-promotion (verify board safety once for all promo choices).
          let checkedSafe = skipVerify || captureRoyals;
          let isSafe = true;
          for (let g = 0; g < grandCount; g++) {
            if (!checkedSafe) {
              isSafe = isLegalStep(from, to, spec, cIdx, king, enemy, enemyScratch, attackersLen);
              checkedSafe = true;
              if (!isSafe) return false;
            }
            const pid = grandPromoIds[g];
            MOVE_STACK[out++] = (from | (to << 10) | (pid << 20) | (spec << 26)) >>> 0;
            if (firstOnly) return true;
          }
          if (dist > 0 && (!tactical || isCap)) {
            if (!checkedSafe) {
              isSafe = isLegalStep(from, to, spec, cIdx, king, enemy, enemyScratch, attackersLen);
              if (!isSafe) return false;
            }
            MOVE_STACK[out++] = (from | (to << 10) | (spec << 26)) >>> 0;
            if (firstOnly) return true;
          }
          return false;
        };

        if (id === roseId) {
          const rBase = from * 16;
          let doneRose = false;
          for (let p = 0; p < 16 && !doneRose; p++) {
            const start = roseHead[rBase + p];
            const end = roseHead[rBase + p + 1];
            for (let k = start; k < end; k++) {
              const to = roseSq[k];
              if (to === from) {
                if (tryEmit(to, 3, 0)) { doneRose = true; break; }
                break;
              }
              const occSide = bSide[to];
              if (!occSide || (occSide === enemy && (captureRoyals || !typeRoyal[bType[to]]))) {
                if (tryEmit(to, 0, 0)) { doneRose = true; break; }
              }
              if (occSide) break;
            }
          }
          if (doneRose) return out;
          continue;
        }
        if (id === vanguardId) {
          if (emitVanguardFast(from, side, enemy, to => tryEmit(to, 0, 0))) return out;
          continue;
        }

        const tbl = sideTables[id];
        if (tbl.pureLeap) {
          const tArr = tbl.targets;
          const end = tbl.head[from + 1];
          for (let k = tbl.head[from]; k < end; k++) {
            const packed = tArr[k];
            const to = packed & 1023;
            const mode = packed >>> 10;
            const occSide = bSide[to];
            if (!occSide) {
              if (mode !== 2 && tryEmit(to, 0, 0)) return out;
            } else if (occSide === enemy && mode !== 1 && (captureRoyals || !typeRoyal[bType[to]])) {
              if (tryEmit(to, 0, 0)) return out;
            }
          }
        } else {
          const { segHead, segInfo, segMeta, sqBuf } = tbl;
          const sEnd = segHead[from + 1];
          for (let s = segHead[from]; s < sEnd; s++) {
            const info = segInfo[s];
            const start = info & 0xfffff;
            const len = info >>> 20;
            const metaByte = segMeta[s];
            const opType = metaByte & 3;
            const mode = metaByte >>> 2;
            if (opType === 0) {
              const to = sqBuf[start];
              const occSide = bSide[to];
              if (!occSide) {
                if (mode !== 2 && tryEmit(to, 0, 0)) return out;
              } else if (occSide === enemy && mode !== 1 && (captureRoyals || !typeRoyal[bType[to]])) {
                if (tryEmit(to, 0, 0)) return out;
              }
            } else if (opType === 1) {
              const end = start + len;
              for (let k = start; k < end; k++) {
                const to = sqBuf[k];
                const occSide = bSide[to];
                if (!occSide) {
                  if (mode !== 2 && tryEmit(to, 0, 0)) return out;
                } else {
                  if (occSide === enemy && mode !== 1 && (captureRoyals || !typeRoyal[bType[to]])) {
                    if (tryEmit(to, 0, 0)) return out;
                  }
                  break;
                }
              }
            } else {
              // Hopper: find first hurdle, then inspect immediate landing square.
              const end = start + len;
              for (let k = start; k < end - 1; k++) {
                if (bSide[sqBuf[k]]) {
                  const to = sqBuf[k + 1];
                  const occSide = bSide[to];
                  if (!occSide) {
                    if (mode !== 2 && tryEmit(to, 0, 0)) return out;
                  } else if (occSide === enemy && mode !== 1 && (captureRoyals || !typeRoyal[bType[to]])) {
                    if (tryEmit(to, 0, 0)) return out;
                  }
                  break;
                }
              }
            }
          }
        }

        // Pawn double push + En Passant.
        if (id === pawnId) {
          if (rowOf[from] === sideHomeRow) {
            const s1 = from + pawnStep;
            const s2 = s1 + pawnStep;
            if (s2 >= 0 && s2 < area && !bSide[s1] && !bSide[s2]) {
              if (tryEmit(s2, 0, 0)) return out;
            }
          }
          if (epFrom >= 0) {
            const adj = colOf[epTo] - colOf[from];
            if (adj === 1 || adj === -1) {
              const target = from + pawnStep + adj;
              if (target > Math.min(epFrom, epTo) && target < Math.max(epFrom, epTo) &&
                  !bSide[target] && bType[epTo] === pawnId && bSide[epTo] === enemy) {
                if (tryEmit(target, 1, 0)) return out;
              }
            }
          }
        }

        // Castling.
        if (id === kingId && !tactical && castleMask && !inChk) {
          for (let c = 0; c < numCastles; c++) {
            if (!(castleMask & (1 << c))) continue;
            if (cKing[c] !== from || cSide[c] !== side) continue;
            const rFrom = cRook[c];
            if (bType[rFrom] !== rookId || bSide[rFrom] !== side) continue;
            const kTo = cKingTo[c];
            const rTo = cRookTo[c];
            let blk = false;
            const a1 = from < kTo ? from : kTo;
            const b1 = from < kTo ? kTo : from;
            for (let sq = a1; sq <= b1; sq++) {
              if (sq !== from && sq !== rFrom && bSide[sq]) { blk = true; break; }
            }
            if (blk) continue;
            const a2 = rFrom < rTo ? rFrom : rTo;
            const b2 = rFrom < rTo ? rTo : rFrom;
            for (let sq = a2; sq <= b2; sq++) {
              if (sq !== from && sq !== rFrom && bSide[sq]) { blk = true; break; }
            }
            if (blk) continue;
            let safe = true;
            if (!captureRoyals) {
              const dir = cStep[c];
              bType[from] = 0; bSide[from] = 0;
              for (let through = from + dir; through !== kTo; through += dir) {
                const prevT = bType[through];
                const prevS = bSide[through];
                bType[through] = kingId; bSide[through] = side;
                const hit = isAttacked(through, enemy, enemyScratch, attackersLen);
                bType[through] = prevT; bSide[through] = prevS;
                if (hit) { safe = false; break; }
              }
              bType[from] = kingId; bSide[from] = side;
            }
            if (safe && tryEmit(kTo, 2, c)) return out;
          }
        }
      }
      return out;
    }

    // Fast O(1)-amortized base features via incremental accumulators + PawnHashTable.
    function evalBaseFast(writeVector, enhanced, writeTopo = writeVector) {
      let pScore, in16, in17, in18;
      const pKey = ((pawnHigh >>> 0) & (half - 1)) * half + ((pawnLow >>> 0) & (half - 1));
      const pSlot = (pawnLow >>> 0) & PAWN_HASH_MASK;
      if (pawnHashKeys[pSlot] === pKey) {
        const off = pSlot * 4;
        pScore = pawnHashData[off];
        in16 = pawnHashData[off + 1];
        in17 = pawnHashData[off + 2];
        in18 = pawnHashData[off + 3];
      } else {
        pScore = 0; in16 = 0; in17 = 0; in18 = 0;
        for (let file = 0; file < size; file++) {
          const wp = wPawns[file];
          const bp = bPawns[file];
          if (wp) {
            const neighbors = (file > 0 ? wPawns[file - 1] : 0) | (file + 1 < size ? wPawns[file + 1] : 0);
            const blockers = (file > 0 ? bPawns[file - 1] : 0) | bp | (file + 1 < size ? bPawns[file + 1] : 0);
            if (!neighbors) in16 += 0.25;
            if (wp & (wp - 1)) in17 += 0.25;
            const front = 31 - Math.clz32(wp & -wp);
            const ahead = (1 << front) - 1;
            if (!(blockers & ahead) && whitePromotes) {
              const adv = (extent - front) / extent;
              in18 += adv;
              pScore += 14 + 28 * adv;
            }
          }
          if (bp) {
            const neighbors = (file > 0 ? bPawns[file - 1] : 0) | (file + 1 < size ? bPawns[file + 1] : 0);
            const blockers = (file > 0 ? wPawns[file - 1] : 0) | wp | (file + 1 < size ? wPawns[file + 1] : 0);
            if (!neighbors) in16 -= 0.25;
            if (bp & (bp - 1)) in17 -= 0.25;
            const front = 31 - Math.clz32(bp);
            const ahead = ~((1 << (front + 1)) - 1);
            if (!(blockers & ahead) && blackPromotes) {
              const adv = front / extent;
              in18 -= adv;
              pScore -= 14 + 28 * adv;
            }
          }
        }
        pawnHashKeys[pSlot] = pKey;
        const off = pSlot * 4;
        pawnHashData[off] = pScore;
        pawnHashData[off + 1] = in16;
        pawnHashData[off + 2] = in17;
        pawnHashData[off + 3] = in18;
      }

      const phase = Math.min(1, (whiteForce + blackForce) / (size * 620));
      let total = matSum + posSum + pScore - in16 * 25 - in17 * 30;
      let in19 = 0, in20 = 0, in21 = 0;

      if (whiteKing >= 0 && blackKing >= 0 && !captureRoyals) {
        const wkFile = colOf[whiteKing];
        const wkRow = rowOf[whiteKing] - 1;
        let wSh = 0;
        if (wkRow >= 0 && wkRow <= extent) {
          const cov = 1 << wkRow;
          wSh = (((wkFile > 0 && (wPawns[wkFile - 1] & cov)) ? 1 : 0) +
            ((wPawns[wkFile] & cov) ? 1 : 0) +
            ((wkFile + 1 < size && (wPawns[wkFile + 1] & cov)) ? 1 : 0)) / 3;
        }
        const bkFile = colOf[blackKing];
        const bkRow = rowOf[blackKing] + 1;
        let bSh = 0;
        if (bkRow >= 0 && bkRow <= extent) {
          const cov = 1 << bkRow;
          bSh = (((bkFile > 0 && (bPawns[bkFile - 1] & cov)) ? 1 : 0) +
            ((bPawns[bkFile] & cov) ? 1 : 0) +
            ((bkFile + 1 < size && (bPawns[bkFile + 1] & cov)) ? 1 : 0)) / 3;
        }
        in19 = (wSh - bSh) * phase;
        in20 = in12 * (1 - phase);
        total += 33 * in19 - 22 * phase * in12 + 32 * in20;
        const lead = Math.sign(matSum);
        if (Math.abs(matSum) >= 440 && Math.min(whiteForce, blackForce) < 300) {
          const weak = lead > 0 ? blackKing : whiteKing;
          const gap = Math.max(Math.abs(wkFile - bkFile), Math.abs(rowOf[whiteKing] - rowOf[blackKing]));
          in21 = lead * (2 - 0.8 * gap / Math.max(size - 1, extent) - 1.2 * centerNorm[weak]);
          total += 110 * in21;
        }
      }

      let strategic = 0;
      if (enhanced) {
        if (bishopId && whiteTypeCounts[bishopId] >= 2) strategic += 22;
        if (bishopId && blackTypeCounts[bishopId] >= 2) strategic -= 22;
        if (!captureRoyals && Math.abs(matSum) >= 250) {
          const lead = Math.sign(matSum);
          strategic += lead * (1 - phase) * 36;
          // Fix the K+Commoner / minor-piece mop-up gap (< 440cp) and 2-piece conversion.
          if (whiteKing >= 0 && blackKing >= 0 &&
              ((Math.abs(matSum) >= 250 && Math.abs(matSum) < 440 && Math.min(whiteForce, blackForce) === 0) ||
               (Math.abs(matSum) >= 650 && Math.min(whiteForce, blackForce) >= 300 && Math.min(whiteForce, blackForce) <= 680))) {
            const weak = lead > 0 ? blackKing : whiteKing;
            const gap = Math.max(Math.abs(colOf[whiteKing] - colOf[blackKing]),
              Math.abs(rowOf[whiteKing] - rowOf[blackKing]));
            strategic += lead * 65 * (2 - 0.8 * gap / Math.max(size - 1, extent) - 1.2 * centerNorm[weak]);
          }
        } else if (captureRoyals && whiteKing >= 0) {
          const wkFile = colOf[whiteKing];
          const wkRow = rowOf[whiteKing] - 1;
          if (wkRow >= 0) {
            const cov = 1 << wkRow;
            const sh = ((wkFile > 0 && (wPawns[wkFile - 1] & cov)) ? 1 : 0) +
              ((wPawns[wkFile] & cov) ? 1 : 0) +
              ((wkFile + 1 < size && (wPawns[wkFile + 1] & cov)) ? 1 : 0);
            strategic += sh * 16;
          }
        }
      }

      if (writeVector) {
        let in6 = 0;
        if (pawnId && (whiteTypeCounts[pawnId] || blackTypeCounts[pawnId])) {
          for (let i = 0; i < pieceCount; i++) {
            const sq = pieceSquares[i];
            if (bType[sq] !== pawnId) continue;
            const r = rowOf[sq];
            if (r === 0 || r === extent) continue;
            const side = bSide[sq];
            const nxt = sq + (side === 1 ? -size : size);
            if (!bSide[nxt]) in6 += pawnAdvTable[(side === 1 ? 0 : area) + sq];
          }
        }
        sharedInput[0] = Math.max(-2, Math.min(2, matSum / 1500));
        sharedInput[1] = turnSide;
        sharedInput[2] = in2;
        sharedInput[3] = in3;
        sharedInput[4] = in4;
        sharedInput[5] = in5;
        sharedInput[6] = in6;
        sharedInput[7] = in7;
        sharedInput[8] = in8;
        sharedInput[9] = in9;
        sharedInput[10] = in10;
        sharedInput[11] = in11;
        sharedInput[12] = in12;
        sharedInput[13] = in13;
        sharedInput[14] = in14;
        sharedInput[15] = in15;
        sharedInput[16] = in16;
        sharedInput[17] = in17;
        sharedInput[18] = in18;
        sharedInput[19] = in19;
        sharedInput[20] = in20;
        sharedInput[21] = in21;
        sharedInput[29] = Math.max(-1800, Math.min(1800, total)) / 600;
        if (writeTopo) {
          sharedInput[30] = rulePowerBalance / 6;
          // Compute signed royal tropism & promotion urgency for 35-dim V3 models.
          let tropism = 0;
          const invSpan = 1 / Math.max(4, Math.max(size - 1, extent));
          const wkX = whiteKing >= 0 ? colOf[whiteKing] : -1;
          const wkY = whiteKing >= 0 ? rowOf[whiteKing] : -1;
          const bkX = blackKing >= 0 ? colOf[blackKing] : -1;
          const bkY = blackKing >= 0 ? rowOf[blackKing] : -1;
          for (let i = 0; i < pieceCount; i++) {
            const sq = pieceSquares[i];
            const id = bType[sq];
            if (id === pawnId || typeRoyal[id]) continue;
            const side = bSide[sq];
            const tx = side === 1 ? bkX : wkX;
            if (tx < 0) continue;
            const ty = side === 1 ? bkY : wkY;
            const dist = Math.max(Math.abs(colOf[sq] - tx), Math.abs(rowOf[sq] - ty));
            tropism += side * typeRulePower[id] * (1 - dist * invSpan);
          }
          sharedInput[31] = tropism / 3;
          sharedInput[32] = 0;
          sharedInput[33] = 0;
          sharedInput[34] = in18 * Math.abs(in18);
        }
      }
      return total + strategic;
    }

    // Fast precompiled tactical features using flat move tables.
    function evalTacticalFast(enhanced) {
      sharedWhiteAtt.fill(0, 0, area);
      sharedBlackAtt.fill(0, 0, area);
      let activity = 0;
      for (let i = 0; i < pieceCount; i++) {
        const from = pieceSquares[i];
        const side = bSide[from];
        const id = bType[from];
        const map = side === 1 ? sharedWhiteAtt : sharedBlackAtt;
        const att = typeAttCode[id];
        if (id === roseId) {
          const rBase = from * 16;
          for (let p = 0; p < 16; p++) {
            const start = roseHead[rBase + p];
            const end = roseHead[rBase + p + 1];
            for (let k = start; k < end; k++) {
              const to = roseSq[k];
              if (to === from) break;
              if (bSide[to]) {
                if (!map[to] || att < map[to]) map[to] = att;
                break;
              }
              activity += side;
            }
          }
          continue;
        }
        if (id === vanguardId) {
          const col = colOf[from];
          const row = rowOf[from];
          const forward = -side;
          const backRow = row - forward;
          const markSq = to => {
            if (bSide[to]) {
              if (!map[to] || att < map[to]) map[to] = att;
            } else {
              activity += side;
            }
          };
          if (backRow >= 0 && backRow < height) {
            for (let dx = -1; dx <= 1; dx++) {
              const x = col + dx;
              if (x >= 0 && x < size) markSq(backRow * size + x);
            }
          }
          for (const s of [-1, 1]) {
            for (let x = col + s; x >= 0 && x < size; x += s) {
              const to = row * size + x;
              markSq(to);
              if (bSide[to]) break;
            }
          }
          const maxF = Math.min(VANGUARD_CONFIG.forwardMax, forward < 0 ? row : height - 1 - row);
          if (maxF >= VANGUARD_CONFIG.forwardMin) {
            const maxL = VANGUARD_CONFIG.lateralHalfWidth;
            const stride = maxF + 1;
            vgPass[0] = 1;
            for (let y = 1; y <= maxF; y++) {
              if (!vgPass[y - 1]) { vgPass[y] = 0; continue; }
              const to = (row + y * forward) * size + col;
              markSq(to);
              vgPass[y] = bSide[to] ? 0 : 1;
            }
            for (const s of [-1, 1]) {
              const maxA = Math.min(maxL, s < 0 ? col : size - 1 - col);
              if (maxA < 1) continue;
              for (let a = 1; a <= maxA; a++) {
                vgPass[a * stride] = vgPass[(a - 1) * stride] && !bSide[row * size + col + s * a] ? 1 : 0;
              }
              for (let a = 1; a <= maxA; a++) {
                const x = col + s * a;
                const base = a * stride;
                const prev = (a - 1) * stride;
                for (let y = 1; y <= maxF; y++) {
                  const reach = y === a ? vgPass[prev + y - 1] :
                    y > a ? (vgPass[base + y - 1] | vgPass[prev + y - 1]) :
                    (vgPass[prev + y] | vgPass[prev + y - 1]);
                  if (!reach) { vgPass[base + y] = 0; continue; }
                  const to = (row + y * forward) * size + x;
                  markSq(to);
                  vgPass[base + y] = bSide[to] ? 0 : 1;
                }
              }
            }
          }
          continue;
        }
        const tbl = side === 1 ? typeMovesW[id] : typeMovesB[id];
        if (tbl.pureLeap) {
          const aTargets = tbl.attTargets;
          const end = tbl.attHead[from + 1];
          for (let k = tbl.attHead[from]; k < end; k++) {
            const to = aTargets[k];
            if (bSide[to]) {
              if (!map[to] || att < map[to]) map[to] = att;
            } else {
              activity += side;
            }
          }
        } else {
          const { segHead, segInfo, segMeta, sqBuf } = tbl;
          const sEnd = segHead[from + 1];
          for (let s = segHead[from]; s < sEnd; s++) {
            const metaByte = segMeta[s];
            const mode = metaByte >>> 2;
            if (mode === 1) continue;
            const opType = metaByte & 3;
            const info = segInfo[s];
            const start = info & 0xfffff;
            const len = info >>> 20;
            if (opType === 0) {
              const to = sqBuf[start];
              if (bSide[to]) {
                if (!map[to] || att < map[to]) map[to] = att;
              } else {
                activity += side;
              }
            } else if (opType === 1) {
              const end = start + len;
              for (let k = start; k < end; k++) {
                const to = sqBuf[k];
                if (bSide[to]) {
                  if (!map[to] || att < map[to]) map[to] = att;
                  break;
                }
                activity += side;
              }
            } else {
              const end = start + len;
              for (let k = start; k < end - 1; k++) {
                if (bSide[sqBuf[k]]) {
                  const to = sqBuf[k + 1];
                  if (bSide[to]) {
                    if (!map[to] || att < map[to]) map[to] = att;
                  } else {
                    activity += side;
                  }
                  break;
                }
              }
            }
          }
        }
      }

      for (let j = 22; j < 29; j++) sharedInput[j] = 0;
      sharedInput[22] = activity / (size * 7);
      const toMove = turnSide;
      let bestOwnLoss = 0;
      let secondOwnLoss = 0;
      let extra = 0;
      let defendedDiff = 0;

      for (let i = 0; i < pieceCount; i++) {
        const at = pieceSquares[i];
        const sign = bSide[at];
        const id = bType[at];
        const support = sign === 1 ? sharedWhiteAtt[at] : sharedBlackAtt[at];
        if (support && !typeRoyal[id]) defendedDiff += sign * typeCapVal[id];
        const threat = sign === 1 ? sharedBlackAtt[at] : sharedWhiteAtt[at];
        if (!threat) continue;
        const active = sign !== toMove;
        if (typeRoyal[id]) {
          sharedInput[27] -= sign;
          continue;
        }
        const rawVal = typeValue[id];
        const capVal = typeCapVal[id];
        const defSub = support ? threat - 1 : 0;
        const net = Math.max(0, capVal - defSub) / 650;
        const idx = active ? 23 : 24;
        const curAbs = Math.abs(sharedInput[idx]);
        sharedInput[idx] = -sign * (curAbs > net ? curAbs : net);
        if (!support) sharedInput[25] -= sign * capVal / 900;
        sharedInput[26] -= sign * net;
        if (active) {
          sharedInput[28] += toMove * net;
          if (enhanced && captureRoyals && id === twinId) {
            const netCp = Math.max(0, rawVal - defSub);
            if (netCp > 0) extra -= sign * Math.min(650, netCp * 0.45);
          }
        } else if (enhanced) {
          const netCp = Math.max(0, rawVal - defSub);
          if (netCp >= 180) {
            if (netCp >= bestOwnLoss) { secondOwnLoss = bestOwnLoss; bestOwnLoss = netCp; }
            else if (netCp > secondOwnLoss) secondOwnLoss = netCp;
          }
        }
      }
      if (enhanced && secondOwnLoss > 0) {
        extra -= toMove * Math.min(520, secondOwnLoss * 0.55);
      }
      if (enhanced && captureRoyals && whiteKing >= 0) {
        const kx = colOf[whiteKing];
        const ky = rowOf[whiteKing];
        let danger = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = ky + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = kx + dx;
            if (nx < 0 || nx >= size) continue;
            const sq = ny * size + nx;
            if (sharedBlackAtt[sq]) danger += sq === whiteKing ? 42 : (!sharedWhiteAtt[sq] ? 18 : 8);
          }
        }
        extra -= danger;
      }
      // Populate V3 tactical king-zone pressure & defended-force features (slots 32..33).
      let kzDiff = 0;
      if (blackKing >= 0) {
        const bkx = colOf[blackKing], bky = rowOf[blackKing];
        for (let dy = -1; dy <= 1; dy++) {
          const ny = bky + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = bkx + dx;
            if (nx >= 0 && nx < size && sharedWhiteAtt[ny * size + nx]) {
              kzDiff += !sharedBlackAtt[ny * size + nx] ? 2 : 1;
            }
          }
        }
      }
      if (whiteKing >= 0) {
        const wkx = colOf[whiteKing], wky = rowOf[whiteKing];
        for (let dy = -1; dy <= 1; dy++) {
          const ny = wky + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = wkx + dx;
            if (nx >= 0 && nx < size && sharedBlackAtt[ny * size + nx]) {
              kzDiff -= !sharedWhiteAtt[ny * size + nx] ? 2 : 1;
            }
          }
        }
      }
      sharedInput[32] = kzDiff / 8;
      sharedInput[33] = defendedDiff / 2500;
      return extra;
    }

    // Fast 1-exchange / least-valuable-attacker SEE approximation for capture ordering & qsearch pruning.
    function lowestAttackerValue(square, bySide) {
      const targetX = colOf[square];
      const targetY = rowOf[square];
      const forward = -bySide;
      let best = 0;
      for (let i = 0; i < pieceCount; i++) {
        const from = pieceSquares[i];
        if (bSide[from] !== bySide) continue;
        const id = bType[from];
        const val = typeRoyal[id] ? 15000 : typeValue[id];
        if (best && val >= best) continue;
        const dx = targetX - colOf[from];
        const rawDy = targetY - rowOf[from];
        if (id === roseId) {
          if (dx >= -6 && dx <= 6 && rawDy >= -6 && rawDy <= 6 && isRoseAttacking(from, square)) best = val;
          continue;
        }
        if (id === vanguardId) {
          if (isVanguardAttackingFast(from, bySide, square)) best = val;
          continue;
        }
        const meta = typeMeta[id];
        const oIdx = offsetIndex(dx, rawDy * forward);
        const fast = meta.attFlat[oIdx];
        if (!fast) continue;
        if (fast === 1) { best = val; continue; }
        if (fast > 1) {
          const hopper = fast & 1;
          const dist = (fast >>> 1) & 31;
          const rdx = ((fast >>> 6) & 63) - 24;
          const rdy = ((fast >>> 12) & 63) - 24;
          const strideSq = rdx + rdy * forward * size;
          if (hopper && !bType[square - strideSq]) continue;
          const clearSteps = dist - hopper;
          let step = 1;
          while (step < clearSteps && !bType[from + step * strideSq]) step++;
          if (step === clearSteps) best = val;
          continue;
        }
        for (let path = meta.cells[oIdx]; path; path = path.next) {
          if (path.distance === 1) { best = val; break; }
          const strideSq = path.dx + path.dy * forward * size;
          if (path.hopper && !bType[square - strideSq]) continue;
          const clearSteps = path.distance - Number(path.hopper);
          let step = 1;
          while (step < clearSteps && !bType[from + step * strideSq]) step++;
          if (step === clearSteps) { best = val; break; }
        }
      }
      return best;
    }

    function quickSee(m) {
      const from = m & 1023;
      const to = (m >>> 10) & 1023;
      const promo = (m >>> 20) & 63;
      const spec = (m >>> 26) & 3;
      if (spec === 2 || spec === 3) return 0;
      const capSq = spec === 1 ? epTo : to;
      const capId = bType[capSq];
      const attId = bType[from];
      const gain = (capId ? (typeRoyal[capId] ? MATE : typeValue[capId]) : 0) +
        (promo ? typeValue[promo] - typeValue[pawnId] : 0);
      const placedVal = typeRoyal[attId] ? 15000 : (promo ? typeValue[promo] : typeValue[attId]);
      if (gain >= placedVal) return gain;
      // Simulate capture on board to check enemy recapture.
      const side = turnSide;
      const origFromT = bType[from];
      const origCapT = bType[capSq];
      const origCapS = bSide[capSq];
      bType[from] = 0; bSide[from] = 0;
      bType[capSq] = 0; bSide[capSq] = 0;
      bType[to] = promo || origFromT; bSide[to] = side;
      const enemyLva = lowestAttackerValue(to, -side);
      let net = gain;
      if (enemyLva > 0) {
        const ownDef = lowestAttackerValue(to, side);
        net = ownDef > 0 ? gain - placedVal + Math.min(placedVal, enemyLva) : gain - placedVal;
      }
      bType[to] = 0; bSide[to] = 0;
      bType[capSq] = origCapT; bSide[capSq] = origCapS;
      bType[from] = origFromT; bSide[from] = side;
      return net;
    }

    function encodeMoveObject(move) {
      const promoId = move.promote ? (nameToId[move.promotion || "queen"] || queenId) : 0;
      let spec = 0;
      let cIdx = 0;
      if (move.captureAt !== undefined) spec = 1;
      else if (move.castle) {
        spec = 2;
        for (let i = 0; i < numCastles; i++) {
          if (cKing[i] === move.from && cRook[i] === move.castle.from) { cIdx = i; break; }
        }
      } else if (move.pass) spec = 3;
      return (move.from | (move.to << 10) | (promoId << 20) | (spec << 26) | (cIdx << 28)) >>> 0;
    }

    function hasLegalMoveFast(knownInCheck) {
      const side = turnSide;
      if (captureRoyals) {
        if (goalWinnerSide() !== 0) return false;
        const scratchBase = (MAX_PLY - 1) * 512;
        return generateMoves(scratchBase, true, false, false, false, () => {}) > scratchBase;
      }
      const king = side === 1 ? whiteKing : blackKing;
      if (king < 0) return false;
      if (!knownInCheck) {
        const enemy = -side;
        const sideTables = side === 1 ? typeMovesW : typeMovesB;
        for (let i = 0; i < pieceCount; i++) {
          const from = pieceSquares[i];
          if (bSide[from] !== side) continue;
          const id = bType[from];
          if (id === roseId || id === vanguardId) continue;
          const tbl = sideTables[id];
          if (tbl.pureLeap) {
            const tArr = tbl.targets;
            const end = tbl.head[from + 1];
            for (let k = tbl.head[from]; k < end; k++) {
              const packed = tArr[k];
              const to = packed & 1023;
              const mode = packed >>> 10;
              const occS = bSide[to];
              if (occS ? (occS === enemy && mode !== 1 && !typeRoyal[bType[to]]) : (mode !== 2)) {
                if (isLegalStep(from, to, 0, 0, king, enemy, pieceSquares, pieceCount)) return true;
              }
            }
          } else {
            const { segHead, segInfo, segMeta, sqBuf } = tbl;
            const sEnd = segHead[from + 1];
            for (let s = segHead[from]; s < sEnd; s++) {
              const metaByte = segMeta[s];
              const opType = metaByte & 3;
              if (opType === 2) continue;
              const mode = metaByte >>> 2;
              const to = sqBuf[segInfo[s] & 0xfffff];
              const occS = bSide[to];
              if (occS ? (occS === enemy && mode !== 1 && !typeRoyal[bType[to]]) : (mode !== 2)) {
                if (isLegalStep(from, to, 0, 0, king, enemy, pieceSquares, pieceCount)) return true;
              }
            }
          }
        }
      }
      const scratchBase = (MAX_PLY - 1) * 512;
      return generateMoves(scratchBase, true, false, true, knownInCheck, () => {}) > scratchBase;
    }

    // Fast O(1) check whether a move (already known legal) delivers direct check to the opponent.
    function moveGivesDirectCheck(m) {
      if (captureRoyals) return false;
      const side = turnSide;
      const enemyKing = side === 1 ? blackKing : whiteKing;
      if (enemyKing < 0) return false;
      const spec = (m >>> 26) & 3;
      if (spec === 2 || spec === 3) return false;
      const from = m & 1023;
      const to = (m >>> 10) & 1023;
      const promo = (m >>> 20) & 63;
      const id = promo || bType[from];
      if (id === roseId) return false;
      if (id === vanguardId) return isVanguardAttackingFast(to, side, enemyKing, from);
      const dx = colOf[enemyKing] - colOf[to];
      const rawDy = rowOf[enemyKing] - rowOf[to];
      const forward = -side;
      const meta = typeMeta[id];
      const oIdx = offsetIndex(dx, rawDy * forward);
      const fast = meta.attFlat[oIdx];
      if (!fast) return false;
      if (fast === 1) return true;
      if (fast > 1) {
        const hopper = fast & 1;
        const dist = (fast >>> 1) & 31;
        const rdx = ((fast >>> 6) & 63) - 24;
        const rdy = ((fast >>> 12) & 63) - 24;
        const strideSq = rdx + rdy * forward * size;
        const hurdleSq = enemyKing - strideSq;
        if (hopper && (hurdleSq === from || !bType[hurdleSq])) return false;
        const clearSteps = dist - hopper;
        for (let step = 1; step < clearSteps; step++) {
          const sq = to + step * strideSq;
          if (sq !== from && bType[sq]) return false;
        }
        return true;
      }
      return false;
    }

    // Validate whether a cached 32-bit TT move is legal in the current state without full move generation.
    function isCachedMoveLegal(m, knownInCheck) {
      if (!m) return false;
      const from = m & 1023;
      const to = (m >>> 10) & 1023;
      if (from >= area || to >= area) return false;
      const side = turnSide;
      if (bSide[from] !== side) return false;
      const id = bType[from];
      const promo = (m >>> 20) & 63;
      const spec = (m >>> 26) & 3;
      if (spec !== 0 || promo !== 0 || id === pawnId || id === roseId || id === vanguardId) {
        // Fall back to exact single-piece check via generateMoves only when needed.
        return false;
      }
      const enemy = -side;
      const occS = bSide[to];
      if (occS === side) return false;
      if (occS === enemy && !captureRoyals && typeRoyal[bType[to]]) return false;
      const tbl = side === 1 ? typeMovesW[id] : typeMovesB[id];
      let pseudoOk = false;
      if (tbl.pureLeap) {
        const tArr = tbl.targets;
        const end = tbl.head[from + 1];
        for (let k = tbl.head[from]; k < end; k++) {
          const packed = tArr[k];
          if ((packed & 1023) === to) {
            const mode = packed >>> 10;
            if (occS ? mode !== 1 : mode !== 2) { pseudoOk = true; break; }
          }
        }
      } else {
        const { segHead, segInfo, segMeta, sqBuf } = tbl;
        const sEnd = segHead[from + 1];
        for (let s = segHead[from]; s < sEnd && !pseudoOk; s++) {
          const metaByte = segMeta[s];
          const mode = metaByte >>> 2;
          if (occS ? mode === 1 : mode === 2) continue;
          const opType = metaByte & 3;
          const info = segInfo[s];
          const start = info & 0xfffff;
          const len = info >>> 20;
          if (opType === 0) {
            if (sqBuf[start] === to) pseudoOk = true;
          } else if (opType === 1) {
            const end = start + len;
            for (let k = start; k < end; k++) {
              const sq = sqBuf[k];
              if (sq === to) { pseudoOk = true; break; }
              if (bSide[sq]) break;
            }
          } else {
            const end = start + len;
            for (let k = start; k < end - 1; k++) {
              if (bSide[sqBuf[k]]) {
                if (sqBuf[k + 1] === to) pseudoOk = true;
                break;
              }
            }
          }
        }
      }
      if (!pseudoOk) return false;
      if (captureRoyals) return true;
      const king = side === 1 ? whiteKing : blackKing;
      return isLegalStep(from, to, 0, 0, king, enemy, pieceSquares, pieceCount);
    }

    // Append legal quiet direct checks into MOVE_STACK[startOut .. returnEnd) for qply === 0 mate/fork discovery.
    function generateQuietChecks(startOut, stopFn) {
      if (captureRoyals) return startOut;
      const side = turnSide;
      const enemy = -side;
      const king = side === 1 ? whiteKing : blackKing;
      const enemyKing = side === 1 ? blackKing : whiteKing;
      if (king < 0 || enemyKing < 0) return startOut;
      let out = startOut;
      const sideTables = side === 1 ? typeMovesW : typeMovesB;
      let ownLen = 0;
      for (let i = 0; i < pieceCount; i++) {
        const sq = pieceSquares[i];
        if (bSide[sq] === side) ownScratch[ownLen++] = sq;
      }
      const ekX = colOf[enemyKing];
      const ekY = rowOf[enemyKing];
      for (let idx = 0; idx < ownLen; idx++) {
        stopFn();
        const from = ownScratch[idx];
        const id = bType[from];
        if (id === kingId || id === roseId) continue;
        if (id === vanguardId) {
          let stamp = ++nextStamp;
          if (stamp >= 0xfffffffe) { destStamps.fill(0); nextStamp = 1; stamp = 1; }
          emitVanguardFast(from, side, enemy, to => {
            if (bSide[to] || destStamps[to] === stamp) return false;
            destStamps[to] = stamp;
            const m = (from | (to << 10)) >>> 0;
            if (moveGivesDirectCheck(m) && isLegalStep(from, to, 0, 0, king, enemy, pieceSquares, pieceCount)) {
              MOVE_STACK[out++] = m;
            }
            return false;
          });
          continue;
        }
        if (!typeLongRange[id]) {
          const maxReach = typeMeta[id].maxSpan * 2 + (id === pawnId ? 1 : 0);
          if (Math.abs(colOf[from] - ekX) > maxReach || Math.abs(rowOf[from] - ekY) > maxReach) continue;
        }
        let stamp = ++nextStamp;
        if (stamp >= 0xfffffffe) { destStamps.fill(0); nextStamp = 1; stamp = 1; }
        const canPromote = id === pawnId && (side === 1 ? whitePromotes : blackPromotes);
        const tbl = sideTables[id];
        const tryQuietCheck = to => {
          if (destStamps[to] === stamp) return;
          destStamps[to] = stamp;
          if (canPromote && (side === 1 ? rowOf[to] === 0 : rowOf[to] === extent)) return;
          if (hasGrand && canPromote && (side === 1 ? rowOf[to] <= 2 : extent - rowOf[to] <= 2)) return;
          const m = (from | (to << 10)) >>> 0;
          if (!moveGivesDirectCheck(m)) return;
          if (isLegalStep(from, to, 0, 0, king, enemy, pieceSquares, pieceCount)) {
            MOVE_STACK[out++] = m;
          }
        };
        if (tbl.pureLeap) {
          const tArr = tbl.targets;
          const end = tbl.head[from + 1];
          for (let k = tbl.head[from]; k < end; k++) {
            const packed = tArr[k];
            if ((packed >>> 10) === 2) continue;
            const to = packed & 1023;
            if (!bSide[to]) tryQuietCheck(to);
          }
        } else {
          const { segHead, segInfo, segMeta, sqBuf } = tbl;
          const sEnd = segHead[from + 1];
          for (let s = segHead[from]; s < sEnd; s++) {
            const metaByte = segMeta[s];
            if ((metaByte >>> 2) === 2) continue;
            const opType = metaByte & 3;
            const info = segInfo[s];
            const start = info & 0xfffff;
            const len = info >>> 20;
            if (opType === 0) {
              const to = sqBuf[start];
              if (!bSide[to]) tryQuietCheck(to);
            } else if (opType === 1) {
              const end = start + len;
              for (let k = start; k < end; k++) {
                const to = sqBuf[k];
                if (bSide[to]) break;
                tryQuietCheck(to);
              }
            } else {
              const end = start + len;
              for (let k = start; k < end - 1; k++) {
                if (bSide[sqBuf[k]]) {
                  const to = sqBuf[k + 1];
                  if (!bSide[to]) tryQuietCheck(to);
                  break;
                }
              }
            }
          }
        }
      }
      return out;
    }

    return {
      geom, area, size, height, captureRoyals, usesCustom, route, numTypes, pawnId, centerRawInt,
      bType, bSide, pieceSquares, typeValue, typeRoyal,
      get pieceCount() { return pieceCount; },
      get turnSide() { return turnSide; },
      set turnSide(v) { turnSide = v; },
      get epFrom() { return epFrom; },
      set epFrom(v) { epFrom = v; },
      get epTo() { return epTo; },
      set epTo(v) { epTo = v; },
      get whiteForce() { return whiteForce; },
      get blackForce() { return blackForce; },
      get blackPieces() { return blackPieces; },
      get pawnSlot() { return ((pawnLow >>> 0) & 2047); },
      stepMake, stepUnmake, isSideInCheck, goalWinnerSide,
      hashKey, boardOnlyHashKey, hashFromPositionKey, generateMoves, generateQuietChecks,
      hasLegalMoveFast, moveGivesDirectCheck, isCachedMoveLegal,
      evalBaseFast, evalTacticalFast, quickSee, encodeMoveObject
    };
  }

  // The packed single-square engine cannot represent a footprint or a sacrificed attacker.
  // Use the same legal-move rules for both sides whenever a Mega Knight is on the board.
  function searchMega(position, root, { deadline, maxDepth, maxNodes, onIteration, collectIterations }) {
    const timeout = Symbol("mega search deadline");
    const sign = side => side === "white" ? 1 : -1;
    const rootSign = sign(position.turn);
    const scorePosition = () => evaluate(position, false);
    let nodes = 0;
    const stop = () => {
      if (performance.now() >= deadline || nodes >= maxNodes) throw timeout;
    };
    const score = (depth, alpha, beta, ply) => {
      stop();
      nodes++;
      const winner = goalWinner(position);
      if (winner) return sign(winner) * sign(position.turn) * (MATE - ply);
      if (!depth) {
        if (inCheck(position) && !legalMoves(position, null, stop, true).length) return -MATE + ply;
        return sign(position.turn) * scorePosition();
      }
      const moves = legalMoves(position, null, stop);
      if (!moves.length) return inCheck(position) ? -MATE + ply : 0;
      let best = -Infinity;
      for (const move of moves) {
        const undo = make(position, move);
        let child;
        try { child = -score(depth - 1, -beta, -alpha, ply + 1); }
        finally { unmake(position, move, undo); }
        best = Math.max(best, child);
        if (best >= beta) break;
        alpha = Math.max(best, alpha);
      }
      return best;
    };
    let result = { move: root[0], score: scorePosition(), depth: 0, winner: null };
    const iterations = [result];
    try {
      for (let depth = 1; depth <= maxDepth; depth++) {
        let best = -Infinity, picked = result.move;
        for (const move of [picked, ...root.filter(m => m !== picked)]) {
          stop();
          const undo = make(position, move);
          let child;
          try { child = -score(depth - 1, -Infinity, -best, 1); }
          finally { unmake(position, move, undo); }
          if (child > best) { best = child; picked = move; }
        }
        const matePlies = Math.abs(best) >= MATE - 512 ? MATE - Math.abs(best) : null;
        result = { move: picked, score: best * rootSign, depth,
          winner: matePlies === null ? null : best > 0 ? position.turn : opposite(position.turn),
          ...(matePlies !== null && { matePlies }) };
        iterations.push(result);
        onIteration?.(result);
        if (matePlies !== null) break;
      }
    } catch (error) {
      if (error !== timeout) throw error;
    }
    return { ...result, ...(collectIterations && { iterations }), diagnostics: { nodes } };
  }

  function ratingFromResults(prior, results) {
    const weight = results.reduce((sum,row) => sum + row.weight, 0);
    if (!weight) return prior;
    // Find the pawn value whose predicted scores best fit the observed scores against known benchmarks.
    // A weak prior avoids a runaway estimate from a handful of lopsided games.
    const expected = (v, reference) => 1 / (1 + Math.exp((reference - v) / 190));
    let low = 50, high = 2000;
    for (let i = 0; i < 16; i++) {
      const mid = (low + high) / 2;
      let residual = 2 * (expected(mid,prior) - 0.5);
      for (const row of results) residual += row.weight * expected(mid,row.reference) - row.weightedScore;
      if (residual > 0) high = mid;
      else low = mid;
    }
    return Math.round((low + high) / 20) * 10;
  }

  function ratingPair({ type, piece, reference, size, height = size, seed = 1, plies = 64, nodes = 125 }) {
    const known = standard[reference];
    if (!known || known.royal) throw new Error("Invalid rating benchmark");
    let rand = seed | 0 || 1;
    function pick(n) {
      rand ^= rand << 13; rand ^= rand >>> 17; rand ^= rand << 5;
      return Math.floor((rand >>> 0) / 4294967296 * n);
    }
    // Hide the current rating from both pilots. A candidate and its comparator are worth the
    // same to their pilot; the fitted rating only sees the games' outcomes.
    const candidate = type === "megaKnight" || type === "rose" || type === "vanguard" ? type : "ratingCandidate";
    const benchmark = reference === "pawn" ? "pawn" : "ratingBenchmark";
    const catalog = { ...standard, [candidate]: { ...piece, value: 320 },
      [benchmark]: { ...known, value: 320 } };
    // Pawn is also used in the symmetric supporting army. Its game score otherwise stays fixed.
    const fields = [];
    for (let j=0; j<18; j++) {
      const kingX = pick(size), pieceX = pick(size - 1);
      const back = 1 + pick(Math.max(1, Math.min(3, Math.floor(height / 2) - 1)));
      const helper = ["rook", "bishop", "knight"][pick(3)];
      fields.push({ kingX, pieceX, back, helper, shift: 1 + pick(size - 1), pawn: pick(size) });
    }
    function positionFor(side, f) {
      const pos = empty(size, "white", catalog, height);
      const { board } = pos;
      const put = (who, file, rank, kind) => {
        const at = (who === "white" ? height - 1 - rank : rank) * size + file;
        if (board[at]) return false;
        if (kind === "megaKnight") {
          const top = who === "white" ? at - size : at;
          return placeMegaKnight(pos, top, who);
        }
        board[at] = { type: kind, side: who };
        return true;
      };
      for (const who of ["white","black"]) {
        if (!put(who, f.kingX, 0, "king") ||
            !put(who, f.pieceX, f.back, who === side ? candidate : benchmark)) return null;
      }
      return pos;
    }
    let games = null;
    for (const f of fields) {
      const white = positionFor("white",f), black = positionFor("black",f);
      if (!white || !black) continue;
      const pair = [white,black];
      const maybe = (file,rank,kind) => {
        const top = rank * size + file, bottom = (height - 1 - rank) * size + file;
        if (pair.some(p => p.board[top] || p.board[bottom])) return;
        for (const p of pair) {
          p.board[top] = { type: kind, side:"black" };
          p.board[bottom] = { type: kind, side:"white" };
        }
      };
      maybe((f.kingX + f.shift) % size,0,f.helper);
      for (let n=0;n<Math.min(3, size-2);n++) maybe((f.pawn + 2*n) % size,1,"pawn");
      if (pair.some(p => inCheck(p,"white") || inCheck(p,"black"))) continue;
      games = pair;
      break;
    }
    if (!games) return { games:0, weight:0, weightedScore:0, finished:0, capped:0 };
    function run(pos, side) {
      const seen = new Map();
      for (let ply=0;ply<=plies;ply++) {
        const legal = legalMoves(pos);
        if (!legal.length) return { score:inCheck(pos) ? Number(pos.turn !== side) : 0.5, weight:1, finished:1 };
        if (ply===plies) break;
        const key = positionKey(pos);
        const visits = 1 + (seen.get(key) || 0);
        if (visits === 3) return { score:0.5, weight:1, finished:1 };
        seen.set(key,visits);
        const result = searchMega(pos, legal, { deadline:Infinity, maxDepth:2, maxNodes:nodes });
        make(pos,result.move);
      }
      const delta = evaluate(pos,false) * (side === "white" ? 1 : -1);
      return { score:0.5 + 0.45 * Math.tanh(delta / 340), weight:0.4, finished:0 };
    }
    const results = [run(games[0],"white"), run(games[1],"black")];
    const finished = results[0].finished + results[1].finished;
    return { games:2, finished, capped:2-finished,
      weight:results[0].weight + results[1].weight,
      weightedScore:results.reduce((sum,row)=>sum + row.score * row.weight,0) };
  }

  function search(position, options = {}) {
    const tierDefaults = tierSpec ? {
      maxDepth: tierSpec.maxDepth,
      quietDepth: tierSpec.quietDepth,
      skipDeepTactical: Boolean(tierSpec.skipDeepTactical),
      prune: true
    } : null;
    const tierOpts = tierSpec?.levels?.[options.skill] || tierSpec?.defaultOptions || tierDefaults;
    const { milliseconds = 350, maxDepth = 3, quietDepth = 0, variation = 0, maxNodes = Infinity,
      random = Math.random, neural = true, repeatedPositions = [], seenPositions = [], prune = false,
      neuralOrder = Boolean(options.skill), cache, onIteration,
      skipDeepTactical = false, contempt: customContempt } = { ...defaultLevels[options.skill], ...tierOpts, ...options };
    const startedAt = performance.now();
    const deadline = startedAt + milliseconds;
    const root = options.rootPart ?
      legalMoves(position).filter((_, i) => i % options.rootPart.count === options.rootPart.index) :
      legalMoves(position);
    if (!root.length) return { move: null, depth: 0, score: 0,
      winner: goalWinner(position) || (inCheck(position) ? opposite(position.turn) : null) };

    if (hasMega(position)) return searchMega(position, root, { deadline, maxDepth, maxNodes, onIteration,
      collectIterations: options.rootPart || options.collectIterations });

    const expired = Symbol("search deadline");
    let nodes = 0;
    let cacheHits = 0;
    let reductions = 0;
    let clockTicks = 0;
    const stop = () => {
      if ((++clockTicks & 127) === 0 && performance.now() >= deadline) throw expired;
    };
    const stopNow = () => { if (performance.now() >= deadline) throw expired; };

    const { size, turn, height = size } = position;
    const area = size * height;
    const effectiveQuietDepth = (options.skill && options.quietDepth === undefined && (position.captureRoyals || area >= 196)) ?
      Math.min(quietDepth, 2) : Math.min(quietDepth, 4);

    const model = neural ? weightsFor(position) : null;
    const packedModel = model ? getPackedModel(model) : null;
    const fastQPacked = (neural && tierSpec?.fastQModel) ? getPackedModel(tierSpec.fastQModel) : null;
    const enhancedEval = Boolean(neural && !variation);
    const approxTanh = Boolean(prune && !variation);
    const kernel = createFastKernel(position, null);
    const { bType, bSide, typeValue, typeRoyal, pawnId, centerRawInt, route } = kernel;
    const b1EffMain = (packedModel?.kind === "odd_relu") ?
      computeOddReluContextBias(packedModel, size, height, kernel.usesCustom, Boolean(position.captureRoyals)) : null;
    const b1EffFastQ = (fastQPacked?.kind === "odd_relu") ?
      computeOddReluContextBias(fastQPacked, size, height, kernel.usesCustom, Boolean(position.captureRoyals)) : null;

    const useTable = maxDepth >= 3 && !variation;
    const table = useTable ? (cache || createSearchCache(16)) : null;
    const allowNullPruning = prune && !position.captureRoyals;
    const evalCacheSalt = (tierSpec?.salt || 0) ^ (enhancedEval ? 0x1a2b3c4d : 0) ^ (model ? 0x55aa55aa : 0);
    if (cache && useTable) cache.begin(JSON.stringify([
      size, height, position.pieces, position.pawnHome, position.whitePromotes, position.blackPromotes,
      position.captureRoyals, position.promotionLimits, effectiveQuietDepth, neural, prune, enhancedEval,
      tierSpec?.id || (model === rectWeights ? "rw" : "std")
    ]));

    const killer1 = new Uint32Array(MAX_PLY + 4);
    const killer2 = new Uint32Array(MAX_PLY + 4);
    const historyTable = new Int32Array(area * area * 2);
    const counterMoves = new Uint32Array((kernel.numTypes + 1) * area * 2);
    const pathKeys = new Float64Array(MAX_PLY + 16);
    const prevMoveKey = new Int32Array(MAX_PLY + 4);
    const staticEvalStack = new Int32Array(MAX_PLY + 4);

    // Compact 1-ply continuation history + Pawn-Key static eval correction history.
    const contHist = prune ? new Int16Array(256 * 256) : null;
    const corrHist = prune ? new Int16Array(4096) : null;
    const bucketOf = (pType, to, side) => (((pType * 37 + to) ^ (side === 1 ? 0 : 128)) & 255);

    const unshiftMate = (value, ply) => Math.abs(value) > MATE - 256 ? value - Math.sign(value) * ply : value;
    const lazyClip = packedModel ? packedModel.clipCp : 0;
    const rootSide = turn === "white" ? 1 : -1;

    // Open-addressed Zobrist table for game-history repetitions across all search plies.
    let histKeys = null;
    let histLevel = null;
    let histMask = -1;
    if (repeatedPositions.length || seenPositions.length) {
      let cap = 64;
      const needed = (repeatedPositions.length + seenPositions.length) * 4;
      while (cap < needed) cap <<= 1;
      histKeys = new Float64Array(cap).fill(-1);
      histLevel = new Uint8Array(cap);
      histMask = cap - 1;
      const insertHist = (keyStr, level) => {
        const hKey = kernel.hashFromPositionKey(keyStr);
        if (hKey < 0) return;
        let slot = Math.floor(hKey) & histMask;
        while (histLevel[slot]) {
          if (histKeys[slot] === hKey) {
            if (level > histLevel[slot]) histLevel[slot] = level;
            return;
          }
          slot = (slot + 1) & histMask;
        }
        histKeys[slot] = hKey;
        histLevel[slot] = level;
      };
      for (let i = 0; i < seenPositions.length; i++) insertHist(seenPositions[i], 1);
      for (let i = 0; i < repeatedPositions.length; i++) insertHist(repeatedPositions[i], 2);
    }
    const needRepKey = useTable || histMask >= 0 || maxDepth >= 2;
    let lastChildDraw = false;

    function evalPositionWhite(skipTactical = false) {
      if (useTable && !skipTactical) {
        const eKey = kernel.boardOnlyHashKey() + evalCacheSalt;
        const slot = (eKey | 0) & EVAL_HASH_MASK;
        if (evalHashKeys[slot] === eKey) return evalHashVals[slot];
        const val = computeFullEval(false);
        evalHashKeys[slot] = eKey;
        evalHashVals[slot] = val;
        return val;
      }
      return computeFullEval(skipTactical);
    }

    function computeFullEval(skipTactical) {
      const needVec = Boolean(packedModel);
      const needTopo = Boolean(packedModel?.topoWeights) && !skipTactical;
      let total = kernel.evalBaseFast(needVec, enhancedEval, needTopo);
      if (!packedModel) return Math.round(total);
      if (packedModel.kind === "odd_relu") {
        if (skipTactical && fastQPacked) {
          // Pack [0..21] + [29, 30, 31, 34] depending on fastQPacked.inDim (23 or 25).
          sharedInput[22] = sharedInput[29];
          if (fastQPacked.inDim >= 25) {
            sharedInput[23] = sharedInput[30];
            sharedInput[24] = sharedInput[31];
          }
          return Math.round(total + runOddRelu(sharedInput, fastQPacked, b1EffFastQ, Boolean(position.captureRoyals)));
        }
        if (!skipTactical) total += kernel.evalTacticalFast(enhancedEval);
        else {
          for (let j = 22; j < 29; j++) sharedInput[j] = 0;
          sharedInput[32] = 0;
          sharedInput[33] = 0;
        }
        let nn = runOddRelu(sharedInput, packedModel, b1EffMain, Boolean(position.captureRoyals));
        if (packedModel.topoWeights) {
          const tw = packedModel.topoWeights;
          const tAdd = tw[0] * sharedInput[30] + tw[1] * sharedInput[31] + tw[2] * sharedInput[32] +
            tw[3] * sharedInput[33] + tw[4] * sharedInput[34];
          nn += Math.max(-25, Math.min(25, tAdd));
        }
        return Math.round(total + nn);
      }
      if (packedModel.kind === "mlp") {
        if (!skipTactical) total += kernel.evalTacticalFast(enhancedEval);
        else for (let j = 22; j < 29; j++) sharedInput[j] = 0;
        const capBase = Math.max(-1800, Math.min(1800, total));
        sharedInput[29] = capBase / 600;
        sharedInput[30] = size / 24;
        sharedInput[31] = height / 24;
        sharedInput[32] = area / 576;
        sharedInput[33] = kernel.usesCustom ? 1 : 0;
        sharedInput[34] = size === height ? 1 : 0;
        sharedInput[35] = position.captureRoyals ? 1 : 0;
        return Math.round(total + runPackedNetwork(sharedInput, packedModel, route, approxTanh));
      }
      if (packedModel.cols > 22) {
        if (!skipTactical) total += kernel.evalTacticalFast(enhancedEval);
        else for (let j = 22; j < packedModel.cols; j++) sharedInput[j] = 0;
      }
      return Math.round(total + runPackedNetwork(sharedInput, packedModel, route, approxTanh));
    }

    let beliefSelf = Math.max(-2000, Math.min(2000, rootSide * evalPositionWhite(false)));
    function drawScore(nodeSide, immediateThreefold = false) {
      if (customContempt !== undefined) {
        return nodeSide === rootSide ? -customContempt : customContempt;
      }
      const base = Math.max(65, Math.min(450, Math.round(75 + Math.max(0, beliefSelf) * 0.5)));
      const penalty = (immediateThreefold && beliefSelf >= -65) ? base + 60 : base;
      return nodeSide === rootSide ? -penalty : penalty;
    }

    function scoreMoves(start, end, cachedMove, ply, tacticalMode) {
      const side = kernel.turnSide;
      const sideBase = side === 1 ? 0 : area * area;
      const k1 = tacticalMode ? 0 : killer1[ply];
      const k2 = tacticalMode ? 0 : killer2[ply];
      const pmKey = ply > 0 ? prevMoveKey[ply - 1] : -1;
      const cm = (!tacticalMode && pmKey >= 0) ? counterMoves[pmKey] : 0;
      const chBase = (!tacticalMode && contHist && pmKey >= 0) ? ((pmKey & 255) << 8) : -1;

      for (let i = start; i < end; i++) {
        const m = MOVE_STACK[i];
        if (m === cachedMove) {
          SCORE_STACK[i] = 2000000000;
          continue;
        }
        const from = m & 1023;
        const to = (m >>> 10) & 1023;
        const promo = (m >>> 20) & 63;
        const spec = (m >>> 26) & 3;
        const capSq = spec === 1 ? kernel.epTo : to;
        const capId = (spec !== 2 && spec !== 3) ? bType[capSq] : 0;
        if (capId || promo) {
          if (capId && (typeRoyal[capId] || (position.captureRoyals && side === 1 && kernel.blackPieces === 1))) {
            SCORE_STACK[i] = 1500000000;
            continue;
          }
          const capVal = capId ? typeValue[capId] : 0;
          const attId = bType[from];
          const attVal = typeValue[attId];
          const promoVal = promo ? typeValue[promo] : 0;
          let tier = 300000;
          if (prune && capId && !promo && capVal + 50 < attVal) {
            if (kernel.moveGivesDirectCheck(m)) {
              tier = 260000;
            } else {
              const see = kernel.quickSee(m);
              if (see < -50) tier = -80000 + see;
            }
          }
          SCORE_STACK[i] = tier + 12 * capVal + 10 * promoVal - attVal;
        } else if (m === k1) {
          SCORE_STACK[i] = 190000;
        } else if (m === k2) {
          SCORE_STACK[i] = 180000;
        } else if (m === cm) {
          SCORE_STACK[i] = 170000;
        } else if (tacticalMode) {
          SCORE_STACK[i] = 195000 + (centerRawInt[to] - centerRawInt[from]);
        } else {
          let h = historyTable[sideBase + from * area + to];
          if (chBase >= 0) h += contHist[chBase | bucketOf(bType[from], to, side)] * 2;
          SCORE_STACK[i] = h + (spec === 2 ? 1400 : 0) + (centerRawInt[to] - centerRawInt[from]);
        }
      }
    }

    function pickNextMove(cur, end) {
      let bestIdx = cur;
      let bestS = SCORE_STACK[cur];
      for (let i = cur + 1; i < end; i++) {
        const s = SCORE_STACK[i];
        if (s > bestS) {
          bestS = s;
          bestIdx = i;
        }
      }
      if (bestIdx !== cur) {
        const tm = MOVE_STACK[cur]; MOVE_STACK[cur] = MOVE_STACK[bestIdx]; MOVE_STACK[bestIdx] = tm;
        const ts = SCORE_STACK[cur]; SCORE_STACK[cur] = SCORE_STACK[bestIdx]; SCORE_STACK[bestIdx] = ts;
      }
      return MOVE_STACK[cur];
    }

    function score(depth, alpha, beta, ply, tacticalDepth = effectiveQuietDepth, allowNull = true, extUsed = 0, revPlies = 0, inCheckHint = -1) {
      stop();
      if (++nodes > maxNodes) throw expired;
      const winSide = kernel.goalWinnerSide();
      if (winSide !== 0) {
        lastChildDraw = false;
        return winSide === kernel.turnSide ? MATE - ply : -MATE + ply;
      }
      if (ply >= MAX_PLY - 2) {
        lastChildDraw = false;
        return kernel.turnSide * evalPositionWhite(false);
      }

      const key = needRepKey ? kernel.hashKey() : 0;
      if (needRepKey) {
        pathKeys[ply] = key;
        if (ply >= 1) {
          if (histMask >= 0) {
            let hSlot = Math.floor(key) & histMask;
            while (histLevel[hSlot]) {
              if (histKeys[hSlot] === key) {
                lastChildDraw = true;
                return drawScore(kernel.turnSide, histLevel[hSlot] >= 2);
              }
              hSlot = (hSlot + 1) & histMask;
            }
          }
          if (revPlies >= 2) {
            const limit = ply - revPlies;
            for (let p = ply - 2; p >= limit; p -= 2) {
              if (pathKeys[p] === key) {
                lastChildDraw = true;
                return drawScore(kernel.turnSide, false);
              }
            }
          }
        }
      }

      const origDepth = depth;
      const isPV = beta - alpha > 1;
      const cached = table ? table.get(key) : undefined;
      if (cached) {
        cacheHits++;
        if (cached.depth >= origDepth && (!isPV || ply > 1)) {
          const bound = unshiftMate(cached.value, ply);
          if (cached.flag === 0 || (cached.flag === 1 ? bound >= beta : bound <= alpha)) {
            lastChildDraw = false;
            return bound;
          }
        }
      }

      const side = kernel.turnSide;
      const nodeInCheck = inCheckHint >= 0 ? Boolean(inCheckHint) : kernel.isSideInCheck(side);
      const bufStart = ply * 512;

      // Internal Iterative Reduction on uncached high-depth nodes.
      if (prune && depth >= 4 && !cached && !nodeInCheck) {
        depth--;
      }

      if (depth === 0) {
        const checkEvasion = tacticalDepth > 0 && nodeInCheck;
        let best = -Infinity;
        let qAnyDraw = false;
        if (!checkEvasion) {
          if (!kernel.hasLegalMoveFast(nodeInCheck)) {
            if (!position.captureRoyals && nodeInCheck) {
              lastChildDraw = false;
              return -MATE + ply;
            }
            lastChildDraw = true;
            return drawScore(side, false);
          }

          const approx = Math.round(kernel.evalBaseFast(false, enhancedEval)) * side;
          const lazyHigh = position.captureRoyals ? 780 : (lazyClip + (packedModel?.topoWeights ? 38 : 25));
          const lazyLow = position.captureRoyals ? 780 : (lazyClip + (packedModel?.topoWeights ? 22 : 5));
          if (packedModel && approx - lazyHigh >= beta) { lastChildDraw = false; return approx - lazyHigh; }
          if (packedModel && !tacticalDepth && approx + lazyLow <= alpha) { lastChildDraw = false; return approx + lazyLow; }

          // If far below alpha in deeper quiescence plies (where quiet checks are not generated), check capture swing early.
          const allowQuietChecksHere = prune && !position.captureRoyals && tacticalDepth === effectiveQuietDepth && effectiveQuietDepth >= 2 && (revPlies === 0 || ply <= 3);
          if (packedModel && prune && !position.captureRoyals && tacticalDepth > 0 && !allowQuietChecksHere && approx + lazyLow + 170 < alpha) {
            const candEndEarly = kernel.generateMoves(bufStart, false, true, true, false, stop);
            if (candEndEarly === bufStart) { lastChildDraw = false; return approx + lazyLow; }
            let maxSwingEarly = 0;
            for (let i = bufStart; i < candEndEarly; i++) {
              const m = MOVE_STACK[i];
              const to = (m >>> 10) & 1023;
              const promo = (m >>> 20) & 63;
              const spec = (m >>> 26) & 3;
              const capId = bType[spec === 1 ? kernel.epTo : to];
              const gain = (capId ? typeValue[capId] : 0) + (promo ? typeValue[promo] : 0);
              if (gain > maxSwingEarly) maxSwingEarly = gain;
            }
            if (approx + lazyLow + maxSwingEarly + 175 <= alpha) { lastChildDraw = false; return approx + lazyLow + maxSwingEarly + 175; }
          }

          const skipTact = skipDeepTactical && tacticalDepth < effectiveQuietDepth - 1;
          const standPat = side * evalPositionWhite(skipTact);
          if (!tacticalDepth || standPat >= beta) { lastChildDraw = false; return standPat; }
          best = standPat;
          if (best > alpha) alpha = best;
        }

        let candEnd = kernel.generateMoves(bufStart, false, !checkEvasion, !position.captureRoyals, nodeInCheck, stop);
        // At the first quiescence ply (qply === 0), also include quiet direct checks so horizon M3/M4s and royal forks resolve cleanly!
        const qChecksStart = candEnd;
        if (!checkEvasion && prune && !position.captureRoyals && tacticalDepth === effectiveQuietDepth && effectiveQuietDepth >= 2 &&
            (revPlies === 0 || (ply <= 3 && best >= alpha - 220))) {
          candEnd = kernel.generateQuietChecks(candEnd, stop);
        }
        if (candEnd === bufStart) {
          lastChildDraw = false;
          return (checkEvasion && !position.captureRoyals) ? -MATE + ply : best;
        }
        // Quiescence delta pruning (only when no quiet checks were generated).
        if (!checkEvasion && prune && !position.captureRoyals && candEnd === qChecksStart && best + 170 < alpha) {
          let maxSwing = 0;
          for (let i = bufStart; i < candEnd; i++) {
            const m = MOVE_STACK[i];
            const to = (m >>> 10) & 1023;
            const promo = (m >>> 20) & 63;
            const spec = (m >>> 26) & 3;
            const capId = bType[spec === 1 ? kernel.epTo : to];
            const gain = (capId ? typeValue[capId] : 0) + (promo ? typeValue[promo] : 0);
            if (gain > maxSwing) maxSwing = gain;
          }
          if (best + maxSwing + 185 <= alpha) { lastChildDraw = false; return best + maxSwing + 185; }
        }
        scoreMoves(bufStart, candEnd, cached ? cached.move : 0, ply, true);
        let qChecksTried = 0;
        for (let i = bufStart; i < candEnd; i++) {
          const m = pickNextMove(i, candEnd);
          const isQuietQCheck = !checkEvasion && ((m >>> 20) & 63) === 0 && ((m >>> 26) & 3) === 0 && !bType[(m >>> 10) & 1023];
          if (isQuietQCheck) {
            if (++qChecksTried > 2) continue;
            if (kernel.quickSee(m) < -25) continue;
          } else if (!checkEvasion && prune && !position.captureRoyals && SCORE_STACK[i] < -80200) {
            continue;
          }
          prevMoveKey[ply] = bucketOf(bType[m & 1023], (m >>> 10) & 1023, side);
          kernel.stepMake(ply, m);
          let val;
          try {
            lastChildDraw = false;
            val = -score(0, -beta, -alpha, ply + 1, tacticalDepth - 1, true, extUsed, isQuietQCheck ? revPlies + 1 : 0, isQuietQCheck ? 1 : -1);
          } finally {
            kernel.stepUnmake(ply, m);
          }
          if (lastChildDraw) qAnyDraw = true;
          if (val > best) best = val;
          if (best > alpha) alpha = best;
          if (alpha >= beta) break;
        }
        lastChildDraw = qAnyDraw;
        return best;
      }

      // Staged TT Hash-Move Probe: on non-PV, non-check nodes with a valid TT move, test it BEFORE calling generateMoves!
      const ttMove = cached ? cached.move : 0;
      if (prune && !isPV && !nodeInCheck && depth >= 1 && ttMove && kernel.isCachedMoveLegal(ttMove, false)) {
        const ttFrom = ttMove & 1023;
        const ttTo = (ttMove >>> 10) & 1023;
        const ttId = bType[ttFrom];
        const ttQuiet = !bType[ttTo];
        const ttNextRev = (ttQuiet && ttId !== pawnId) ? revPlies + 1 : 0;
        const ttBucket = ((ttId - 1) * 2 + (side === 1 ? 0 : 1)) * area + ttTo;
        prevMoveKey[ply] = (ttBucket << 8) | bucketOf(ttId, ttTo, side);
        kernel.stepMake(ply, ttMove);
        let ttVal;
        let ttDraw = false;
        try {
          const ttChk = kernel.isSideInCheck(kernel.turnSide) ? 1 : 0;
          lastChildDraw = false;
          ttVal = -score(depth - 1, -beta, -alpha, ply + 1, tacticalDepth, true, extUsed, ttNextRev, ttChk);
          ttDraw = lastChildDraw;
        } finally {
          kernel.stepUnmake(ply, ttMove);
        }
        if (ttVal >= beta) {
          if (ttQuiet) {
            if (killer1[ply] !== ttMove) { killer2[ply] = killer1[ply]; killer1[ply] = ttMove; }
            const sideBaseTT = side === 1 ? 0 : area * area;
            const bonusTT = Math.min(800, origDepth * origDepth * 6);
            const hIdxTT = sideBaseTT + ttFrom * area + ttTo;
            historyTable[hIdxTT] += bonusTT - ((historyTable[hIdxTT] * bonusTT) >> 15);
          }
          const storedD = depth < origDepth ? depth : origDepth;
          if (table && !ttDraw && (!cached || cached.depth <= storedD)) {
            table.set(key, { depth: storedD, move: ttMove, value: unshiftMate(ttVal, -ply), flag: 1 });
          }
          lastChildDraw = ttDraw;
          return ttVal;
        }
      }

      // Interior node (depth >= 1).
      const candEnd = kernel.generateMoves(bufStart, false, false, !position.captureRoyals, nodeInCheck, stop);
      const numMoves = candEnd - bufStart;
      if (numMoves === 0) {
        if (!position.captureRoyals && nodeInCheck) {
          lastChildDraw = false;
          return -MATE + ply;
        }
        lastChildDraw = true;
        return drawScore(side, false);
      }

      // Check & single-reply extensions.
      if (prune && ((nodeInCheck && (extUsed < 2 || (numMoves <= 3 && extUsed < 6))) ||
          (numMoves === 1 && extUsed < 4))) {
        depth++;
        extUsed++;
      }

      let staticEval = 0;
      let improving = false;
      const corrIdx = corrHist ? (((side === 1 ? 0 : 2048) | kernel.pawnSlot) & 4095) : 0;
      if (prune && !nodeInCheck && !position.captureRoyals) {
        const fastBase = Math.round(kernel.evalBaseFast(false, enhancedEval)) * side;
        let rawStatic = (depth <= 3 || !isPV) ? side * evalPositionWhite(false) : fastBase;
        if (corrHist) rawStatic += (corrHist[corrIdx] >> 4);
        staticEval = rawStatic;
        staticEvalStack[ply] = staticEval;
        improving = ply >= 2 && staticEval > staticEvalStack[ply - 2];

        if (!isPV && Math.abs(beta) < MATE - 256) {
          // Reverse futility pruning.
          if (depth <= 3) {
            const rfpMargin = (improving ? 95 : 125) * depth;
            if (staticEval - rfpMargin >= beta) { lastChildDraw = false; return staticEval - rfpMargin; }
          }
          // Razoring at depth 1.
          if (depth === 1 && staticEval + 310 <= alpha) {
            lastChildDraw = false;
            const qVal = score(0, alpha, beta, ply, tacticalDepth, false, extUsed, revPlies);
            if (qVal <= alpha) return qVal;
          }
          // Null-move pruning across all board sizes.
          const ownForce = side === 1 ? kernel.whiteForce : kernel.blackForce;
          if (allowNullPruning && allowNull && depth >= 3 && ownForce >= 500 && staticEval >= beta - 20) {
            const savedEpF = kernel.epFrom;
            const savedEpT = kernel.epTo;
            kernel.turnSide = -side;
            kernel.epFrom = -1;
            kernel.epTo = -1;
            prevMoveKey[ply] = -1;
            const R = 2 + ((depth >= 6 ? 1 : 0) + (staticEval - beta >= 220 ? 1 : 0));
            let probe;
            try {
              lastChildDraw = false;
              probe = -score(Math.max(0, depth - 1 - R), -beta, 1 - beta, ply + 1, tacticalDepth, false, extUsed, 0);
            } finally {
              kernel.turnSide = side;
              kernel.epFrom = savedEpF;
              kernel.epTo = savedEpT;
            }
            if (probe >= beta && !lastChildDraw) {
              reductions++;
              lastChildDraw = false;
              return probe >= MATE - 256 ? beta : probe;
            }
          }
        }
      } else {
        staticEvalStack[ply] = 0;
      }

      const futilityPrune = prune && depth <= 2 && !nodeInCheck && !position.captureRoyals &&
        !isPV && Math.abs(alpha) < MATE - 256 && staticEval + 145 * depth <= alpha;
      const lmpLimit = (prune && depth <= 2 && !nodeInCheck && !position.captureRoyals && !isPV) ?
        (depth === 1 ? (improving ? 12 : 9) : (improving ? 20 : 15)) : 9999;
      const canReduce = prune && depth >= 3 && !position.captureRoyals && numMoves > 4 && !nodeInCheck;

      const originalAlpha = alpha;
      const sideBase = side === 1 ? 0 : area * area;
      const pmKey = ply > 0 ? prevMoveKey[ply - 1] : -1;
      const chBase = (contHist && pmKey >= 0) ? ((pmKey & 255) << 8) : -1;

      scoreMoves(bufStart, candEnd, cached ? cached.move : 0, ply, false);

      let best = -Infinity;
      let bestMove = 0;
      let bestDraw = false;
      let anyDrawInSubtree = false;
      let tried = 0;
      let quietsCount = 0;

      for (let i = bufStart; i < candEnd; i++) {
        const m = pickNextMove(i, candEnd);
        const from = m & 1023;
        const to = (m >>> 10) & 1023;
        const promo = (m >>> 20) & 63;
        const spec = (m >>> 26) & 3;
        const movingId = bType[from];
        const capSq = spec === 1 ? kernel.epTo : to;
        const isCap = spec !== 2 && spec !== 3 && bType[capSq] !== 0;
        const quiet = !promo && spec === 0 && !isCap;
        const nextRev = ((quiet || spec === 3) && movingId !== pawnId) ? revPlies + 1 : 0;
        tried++;

        const mBucket = ((movingId - 1) * 2 + (side === 1 ? 0 : 1)) * area + to;
        prevMoveKey[ply] = (mBucket << 8) | bucketOf(movingId, to, side);

        kernel.stepMake(ply, m);
        let value;
        let moveDraw = false;
        try {
          const checkHint = prune ? (kernel.isSideInCheck(kernel.turnSide) ? 1 : 0) : -1;
          const givesCheck = checkHint === 1;
          if (best > -MATE + 256 && quiet && !givesCheck) {
            if (futilityPrune || (quietsCount >= lmpLimit && SCORE_STACK[i] < 4000)) {
              continue;
            }
          }
          if (quiet) quietsCount++;

          const remaining = depth - 1;
          const probe = depth > 1 && bestMove !== 0 && Number.isFinite(alpha);
          let r = 0;
          if (probe && canReduce && tried > 3 && quiet && !givesCheck &&
              m !== killer1[ply] && m !== killer2[ply] && Math.abs(alpha) < MATE - 256) {
            r = LMR_TABLE[depth < 31 ? depth : 31][tried < 63 ? tried : 63];
            if (isPV) r = Math.max(0, r - 1);
            if (!improving && r > 0 && tried > 8) r++;
            if (SCORE_STACK[i] > 12000) r = Math.max(0, r - 1);
            if (r > remaining - 1) r = Math.max(0, remaining - 1);
          }
          if (r > 0) {
            reductions++;
            lastChildDraw = false;
            value = -score(remaining - r, -alpha - 1, -alpha, ply + 1, tacticalDepth, true, extUsed, nextRev, checkHint);
            moveDraw = lastChildDraw;
          }
          if (r === 0 || value > alpha) {
            if (probe && alpha + 1 < beta) {
              lastChildDraw = false;
              value = -score(remaining, -alpha - 1, -alpha, ply + 1, tacticalDepth, true, extUsed, nextRev, checkHint);
              moveDraw = lastChildDraw;
              if (value > alpha && value < beta) {
                lastChildDraw = false;
                value = -score(remaining, -beta, -alpha, ply + 1, tacticalDepth, true, extUsed, nextRev, checkHint);
                moveDraw = lastChildDraw;
              }
            } else {
              lastChildDraw = false;
              value = -score(remaining, -beta, -alpha, ply + 1, tacticalDepth, true, extUsed, nextRev, checkHint);
              moveDraw = lastChildDraw;
            }
          }
        } finally {
          kernel.stepUnmake(ply, m);
        }

        if (moveDraw) anyDrawInSubtree = true;
        if (value > best) {
          best = value;
          bestMove = m;
          bestDraw = moveDraw;
        }
        if (best > alpha) alpha = best;
        if (alpha >= beta) {
          if (quiet) {
            if (killer1[ply] !== m) {
              killer2[ply] = killer1[ply];
              killer1[ply] = m;
            }
            if (pmKey >= 0) counterMoves[pmKey >>> 8] = m;
            const bonus = Math.min(800, origDepth * origDepth * 6);
            const hIdx = sideBase + from * area + to;
            historyTable[hIdx] += bonus - ((historyTable[hIdx] * bonus) >> 15);
            if (chBase >= 0) {
              const cIdx2 = chBase | bucketOf(movingId, to, side);
              contHist[cIdx2] += (bonus >> 1) - ((contHist[cIdx2] * (bonus >> 1)) >> 13);
            }
            const penalty = bonus >> 1;
            for (let q = bufStart; q < i; q++) {
              const qm = MOVE_STACK[q];
              const qSpec = (qm >>> 26) & 3;
              const qPromo = (qm >>> 20) & 63;
              const qTo = (qm >>> 10) & 1023;
              if (qPromo || qSpec !== 0 || bType[qTo]) continue;
              const qFrom = qm & 1023;
              const qIdx = sideBase + qFrom * area + qTo;
              historyTable[qIdx] -= penalty + ((historyTable[qIdx] * penalty) >> 15);
              if (chBase >= 0) {
                const qcIdx = chBase | bucketOf(bType[qFrom], qTo, side);
                contHist[qcIdx] -= (penalty >> 1) + ((contHist[qcIdx] * (penalty >> 1)) >> 13);
              }
            }
          }
          break;
        }
      }

      // Update Pawn-Key static eval correction history when search result cleanly refines staticEval.
      const outFlag = best >= beta ? 1 : best <= originalAlpha ? 2 : 0;
      const outTainted = outFlag === 1 ? bestDraw : anyDrawInSubtree;
      if (corrHist && !outTainted && !nodeInCheck && !position.captureRoyals && bestMove !== 0 && Math.abs(best) < MATE - 256) {
        const bestSpec = (bestMove >>> 26) & 3;
        const bestPromo = (bestMove >>> 20) & 63;
        const bestCap = bestSpec !== 2 && bestSpec !== 3 && bType[bestSpec === 1 ? kernel.epTo : ((bestMove >>> 10) & 1023)];
        if (!bestCap && !bestPromo) {
          if (outFlag === 0 || (outFlag === 1 && best > staticEval) || (outFlag === 2 && best < staticEval)) {
            const diff = Math.max(-240, Math.min(240, best - staticEval)) * 16;
            const w = Math.min(16, origDepth + 1);
            corrHist[corrIdx] = Math.max(-2048, Math.min(2048, corrHist[corrIdx] + (((diff - corrHist[corrIdx]) * w) >> 6)));
          }
        }
      }

      const storedDepth = depth < origDepth ? depth : origDepth;
      if (table && !outTainted && bestMove !== 0 && (!cached || cached.depth <= storedDepth)) {
        table.set(key, {
          depth: storedDepth,
          move: bestMove,
          value: unshiftMate(best, -ply),
          flag: outFlag
        });
      }
      lastChildDraw = outTainted;
      return best;
    }

    // Map root move objects <-> encoded 32-bit integers.
    const codeToRootMove = new Map();
    const rootCodes = new Uint32Array(root.length);
    for (let i = 0; i < root.length; i++) {
      const c = kernel.encodeMoveObject(root[i]);
      rootCodes[i] = c;
      codeToRootMove.set(c, root[i]);
      MOVE_STACK[i] = c;
    }

    const rootKey = kernel.hashKey();
    pathKeys[0] = rootKey;
    const rootCached = table ? table.get(rootKey) : undefined;
    let orderedCodes;
    if (variation) {
      const rootPriority = mv => {
        const captured = !mv.castle && !mv.pass && position.board[mv.captureAt ?? mv.to];
        const capVal = captured ? (position.pieces[captured.type].royal ? MATE : position.pieces[captured.type].value) : 0;
        return (captured ? 10 * capVal - position.pieces[position.board[mv.from].type].value : 0) +
          (mv.promote ? position.pieces[mv.promotion || "queen"].value : 0) +
          (mv.castle ? 35 : 0) + kernel.geom.centerRaw[mv.to] - kernel.geom.centerRaw[mv.from];
      };
      orderedCodes = root.map((mv, idx) => [rootPriority(mv), rootCodes[idx]])
        .sort((a, b) => b[0] - a[0]).map(([, c]) => c);
    } else {
      scoreMoves(0, root.length, rootCached ? rootCached.move : 0, 0, false);
      orderedCodes = Array.from({ length: root.length }, (_, i) => pickNextMove(i, root.length));
    }

    let neuralRootMoves = 0;
    let preliminary;
    if (packedModel && neuralOrder && orderedCodes.length > 1 && !(tierSpec?.skipRootPreview)) {
      const orderDeadline = performance.now() + Math.min(18, milliseconds * 0.12);
      const previews = [];
      for (let i = 0; i < orderedCodes.length; i++) {
        if (performance.now() >= orderDeadline) break;
        const c = orderedCodes[i];
        kernel.stepMake(0, c);
        const winSide = kernel.goalWinnerSide();
        const pScore = winSide !== 0 ? (winSide === kernel.turnSide ? -MATE : MATE) :
          (turn === "white" ? 1 : -1) * evalPositionWhite(false);
        kernel.stepUnmake(0, c);
        previews.push([pScore, c]);
      }
      neuralRootMoves = previews.length;
      previews.sort((a, b) => b[0] - a[0]);
      if (previews.length) {
        preliminary = (turn === "white" ? 1 : -1) *
          Math.max(-MATE + 256, Math.min(MATE - 256, previews[0][0]));
      }
      orderedCodes = [...previews.map(([, c]) => c), ...orderedCodes.slice(neuralRootMoves)];
    }

    const drawCodes = new Set();
    const seenCodes = new Set();
    if (repeatedPositions.length || seenPositions.length) {
      const repeats = new Set(repeatedPositions);
      const seenOnce = new Set(seenPositions);
      for (const c of orderedCodes) {
        const mv = codeToRootMove.get(c);
        const undo = make(position, mv);
        const pk = positionKey(position);
        if (repeats.has(pk)) drawCodes.add(c);
        else if (seenOnce.has(pk)) seenCodes.add(c);
        unmake(position, mv, undo);
      }
    }

    const bias = new Map(orderedCodes.map(c => [c, variation ? variation * random() : 0]));
    let bestRootCode = orderedCodes[0];
    let result = {
      move: codeToRootMove.get(bestRootCode),
      depth: 0,
      score: preliminary ?? evalPositionWhite(false),
      winner: null
    };
    const iterations = options.rootPart ? [result] : null;
    const reportPosition = variation && options.reportEvaluation;
    const whiteSign = turn === "white" ? 1 : -1;
    const useSoftBudget = !variation && !options.rootPart && Boolean(options.skill || tierSpec);
    const softRatio = tierSpec?.softRatio ?? 0.62;

    function evaluation(raw, depth) {
      const s = whiteSign * raw;
      const matePlies = MATE - Math.abs(s);
      const winner = Math.abs(s) > MATE - 256 ? (s > 0 ? "white" : "black") : null;
      return { depth, score: s, winner, ...(winner && { mate: Math.ceil(matePlies / 2), matePlies }) };
    }

    function searchRootWindow(depth, alphaBound, betaBound, rootList) {
      let bestScore = -Infinity;
      let bestRaw = -Infinity;
      let bestIsDraw = false;
      let positionRaw = -Infinity;
      let positionCode = rootList[0];
      let bestCode = rootList[0];
      const scoredOrder = [];
      const side = kernel.turnSide;
      for (let i = 0; i < rootList.length; i++) {
        stopNow();
        const c = rootList[i];
        const from = c & 1023;
        const to = (c >>> 10) & 1023;
        const promo = (c >>> 20) & 63;
        const spec = (c >>> 26) & 3;
        const movingId = bType[from];
        const quiet = !promo && (spec === 0 || spec === 3) && !bType[to];
        const mBucket = ((movingId - 1) * 2 + (side === 1 ? 0 : 1)) * area + to;
        prevMoveKey[0] = (mBucket << 8) | ((movingId * 37 + to) & 255);
        kernel.stepMake(0, c);
        let next;
        let childDraw = false;
        try {
          if (drawCodes.has(c)) {
            next = -drawScore(-side, true);
            childDraw = true;
          } else if (seenCodes.has(c)) {
            next = -drawScore(-side, false);
            childDraw = true;
          } else if (!variation && i > 0 && depth >= 2 && Number.isFinite(bestScore)) {
            const searchAlpha = Math.max(alphaBound, bestScore);
            if (searchAlpha >= betaBound) {
              next = searchAlpha;
            } else {
              lastChildDraw = false;
              next = -score(depth - 1, -searchAlpha - 1, -searchAlpha, 1, effectiveQuietDepth, true, 0, (quiet && movingId !== pawnId) ? 1 : 0);
              childDraw = lastChildDraw;
              if (next > searchAlpha && next < betaBound) {
                lastChildDraw = false;
                next = -score(depth - 1, -betaBound, -searchAlpha, 1, effectiveQuietDepth, true, 0, (quiet && movingId !== pawnId) ? 1 : 0);
                childDraw = lastChildDraw;
              }
            }
          } else if (!variation) {
            const searchAlpha = Math.max(alphaBound, bestScore);
            lastChildDraw = false;
            next = -score(depth - 1, -betaBound, -searchAlpha, 1, effectiveQuietDepth, true, 0, (quiet && movingId !== pawnId) ? 1 : 0);
            childDraw = lastChildDraw;
          } else {
            const choiceThreshold = bestScore - bias.get(c);
            const threshold = reportPosition ? Math.min(choiceThreshold, positionRaw) : choiceThreshold;
            lastChildDraw = false;
            next = -score(depth - 1, -Infinity, -threshold, 1, effectiveQuietDepth, true, 0, (quiet && movingId !== pawnId) ? 1 : 0);
            childDraw = lastChildDraw;
          }
        } finally {
          kernel.stepUnmake(0, c);
        }
        if (reportPosition && next > positionRaw) {
          positionRaw = next;
          positionCode = c;
        }
        const moveBias = (variation && childDraw && beliefSelf > -65) ? 0 : bias.get(c);
        const adjusted = next + moveBias;
        scoredOrder.push([adjusted, c]);
        if (adjusted > bestScore) {
          bestScore = adjusted;
          bestRaw = next;
          bestIsDraw = childDraw;
          bestCode = c;
        }
        if (!variation && bestScore >= betaBound) break;
      }
      return { bestScore, bestRaw, bestIsDraw, positionRaw, positionCode, bestCode, scoredOrder };
    }

    let stableCount = 0;
    let prevRaw = null;
    try {
      for (let depth = 1; depth <= maxDepth; depth++) {
        stopNow();
        const rootList = [bestRootCode, ...orderedCodes.filter(c => c !== bestRootCode)];
        let pass;
        if (!variation && !options.rootPart && depth >= 4 && prevRaw !== null && Math.abs(prevRaw) < MATE - 512) {
          let delta = 65;
          let a = prevRaw - delta;
          let b = prevRaw + delta;
          while (true) {
            pass = searchRootWindow(depth, a, b, rootList);
            if (pass.bestRaw <= a) {
              b = Math.floor((a + b) / 2);
              a = delta >= 400 ? -Infinity : prevRaw - (delta *= 3);
            } else if (pass.bestRaw >= b) {
              b = delta >= 400 ? Infinity : prevRaw + (delta *= 3);
            } else {
              break;
            }
          }
        } else {
          pass = searchRootWindow(depth, -Infinity, Infinity, rootList);
        }

        const sameBest = result.depth > 0 && pass.bestCode === bestRootCode;
        stableCount = sameBest ? stableCount + 1 : 0;
        const scoreDrop = prevRaw !== null ? prevRaw - pass.bestRaw : 0;
        prevRaw = pass.bestRaw;
        bestRootCode = pass.bestCode;
        if (!pass.bestIsDraw && Math.abs(pass.bestRaw) < MATE - 512) {
          beliefSelf = pass.bestRaw;
        }

        if (!variation && pass.scoredOrder.length === rootList.length) {
          pass.scoredOrder.sort((x, y) => y[0] - x[0]);
          orderedCodes = pass.scoredOrder.map(([, c]) => c);
        }

        const displayRaw = drawCodes.has(bestRootCode) ? 0 : pass.bestRaw;
        result = {
          move: codeToRootMove.get(bestRootCode),
          ...evaluation(displayRaw, depth),
          ...(reportPosition && {
            positionEvaluation: {
              ...evaluation(pass.positionRaw, depth),
              move: codeToRootMove.get(pass.positionCode)
            }
          })
        };
        if (table && !pass.bestIsDraw) {
          table.set(rootKey, {
            depth,
            move: bestRootCode,
            value: pass.bestRaw,
            flag: 0
          });
        }
        if (iterations) iterations.push(result);
        onIteration?.(result);
        if (result.winner === turn && result.matePlies <= depth * 2 - 1) break;
        if (useSoftBudget && orderedCodes.length === 1 && depth >= (options.reportEvaluation ? 6 : 2)) break;
        if (useSoftBudget && depth >= 5 && stableCount >= 2 && scoreDrop < 25 &&
            performance.now() - startedAt >= milliseconds * softRatio) {
          break;
        }
      }
    } catch (error) {
      if (error !== expired) throw error;
    }
    return {
      ...result,
      ...(iterations && { iterations }),
      diagnostics: { nodes, cacheHits, reductions, neuralRootMoves }
    };
  }

  function selectRootResult(results, turn) {
    const sign = turn === "white" ? 1 : -1;
    const wins = results.filter(result => result.winner === turn);
    const depth = Math.min(...results.map(result => result.depth));
    const comparable = wins.length ? wins : results.map(result => result.iterations[depth]);
    return comparable.reduce((best, result) => sign * result.score > sign * best.score ? result : best);
  }

  Object.assign(exports, {
    MIN_SIZE, MAX_SIZE, VANGUARD_CONFIG, empty, starter, resize, definePiece, estimatePieceValue, revalue, ratingFromResults, ratingPair, demoMoves, opposite, placeMegaKnight, removeAt, megaFootprint,
    inCheck, kingSquare, goalWinner, setupError, legalMoves, make, unmake, evaluate, search, features, positionKey,
    createSearchCache, selectRootResult,
    tierSpec: tierSpec || null,
    withWeights: (square, customRectangle, rectangle, customTierSpec = null) => {
      const isolated = {};
      createEngine(isolated, square, customRectangle, rectangle, customTierSpec);
      return isolated;
    },
    createTierEngines: modelsObj => {
      if (!modelsObj) return null;
      const out = {};
      for (const [k, spec] of Object.entries(modelsObj)) out[k] = exports.withTierModel(spec);
      return out;
    },
    withTierModel: spec => {
      const isolated = {};
      createEngine(isolated, spec.squareWeights ?? weights, spec.rectWeights ?? rectWeights, spec.rectBaseWeights ?? rectBaseWeights, spec);
      return isolated;
    },
    workerSource: () => `const engine = {}; (${createEngine.toString()})(engine, ${JSON.stringify(weights || null)}, ${JSON.stringify(rectWeights || null)}, ${JSON.stringify(rectBaseWeights || null)}, ${JSON.stringify(tierSpec || null)});
      let cache;
      let warm = false;
      const tier = engine.tierSpec;
      self.onmessage = ({ data }) => {
        const options = { ...data.options };
        const skill = options.skill;
        if (tier || skill === "quick" || skill === "club" || skill === "strong" || skill === "deep" || (!skill && (options.maxDepth ?? 3) >= 3)) {
          options.cache = cache ||= engine.createSearchCache(tier?.cacheLog2 || 19);
        }
        if (tier && options.milliseconds === undefined && skill !== "beginner") {
          const { size, height = size } = data.position;
          const bigTrim = (size * height >= 256 && tier.budgetMs <= 250) ? 14 : 0;
          options.milliseconds = Math.max(25, (warm ? tier.warmMs : tier.coldMs) - bigTrim);
          options.maxDepth = tier.maxDepth;
          options.quietDepth = tier.quietDepth;
          options.prune = true;
        } else if (!warm && options.reportEvaluation && (skill === "strong" || skill === "deep" || (!skill && (options.milliseconds ?? 0) >= 650))) {
          const baseMs = options.milliseconds ?? (skill === "deep" ? 700 : 660);
          options.milliseconds = Math.max(200, baseMs - 45);
        }
        warm = true;
        if (options.reportEvaluation) {
          let last = -Infinity;
          options.onIteration = result => {
            const now = performance.now();
            if (!(result.positionEvaluation ?? result).winner && (now - last < 140 || (!skill && !tier && result.depth < 2))) return;
            last = now;
            self.postMessage({ progress: result });
          };
        }
        self.postMessage(engine.search(data.position, options));
      };`
  });
})(typeof module === "object" ? module.exports : (globalThis.FairyChess = {}),
  typeof module === "object" ? require("./neural-weights.js") : globalThis.FairyWeights,
  typeof module === "object" ? require("./neural-rect-weights.js") : globalThis.FairyRectWeights,
  typeof module === "object" ? require("./neural-rect-base-weights.js") : globalThis.FairyRectBaseWeights,
  null);
