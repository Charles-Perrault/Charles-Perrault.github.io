const axes = [0, 1, 2];

// Row and column directions are fixed in world space for both opposing faces.
export const faces = axes.flatMap(axis => [1, -1].map(sign => ({
  axis, sign, u: (axis + 1) % 3, v: (axis + 2) % 3,
})));

export const faceColors = ['#e44b51', '#f89842', '#f4d649', '#f4f4ed', '#54bd79', '#488eea'];
export const shapePieceLimit = 1000;
export const trackedStickerLimit = 4096;

function validateDimensions(dimensions) {
  if (dimensions.length !== 3 || dimensions.some(value => !Number.isSafeInteger(value) || value < 1)
      || !faces.every(({ u, v }) => Number.isSafeInteger(dimensions[u] * dimensions[v]))) {
    throw new RangeError('Enter three positive whole dimensions.');
  }
}

export class Cuboid {
  constructor(dimensions, trackStickers = false) {
    validateDimensions(dimensions);
    this.dimensions = dimensions.slice();
    this.sides = faces.map(({ u, v }, id) => new Uint8Array(dimensions[u] * dimensions[v]).fill(id));
    const count = this.sides.reduce((sum, side) => sum + side.length, 0);
    if (trackStickers && count <= trackedStickerLimit) {
      let nextId = 0;
      this.identities = this.sides.map(side => Uint16Array.from(side, () => nextId++));
    }
  }

  factor(axis) {
    return this.dimensions[(axis + 1) % 3] === this.dimensions[(axis + 2) % 3] ? 1 : 2;
  }

  get solved() {
    return this.sides.every(side => side.every(color => color === side[0]));
  }

  turn({ axis, layer, direction }) {
    const dims = this.dimensions;
    if (!axes.includes(axis) || !Number.isInteger(layer) || layer < 0 || layer >= dims[axis]
        || ![1, -1].includes(direction)) return false;
    const a = (axis + 1) % 3, b = (axis + 2) % 3;
    const halfTurn = this.factor(axis) === 2;
    const changes = [];
    for (const [side, face] of faces.entries()) {
      const { axis: normal, sign, u, v } = face;
      const depth = sign > 0 ? dims[normal] - 1 : 0;
      if (normal === axis && depth !== layer) continue;
      const fromU = u === axis ? layer : 0, toU = u === axis ? layer + 1 : dims[u];
      const fromV = v === axis ? layer : 0, toV = v === axis ? layer + 1 : dims[v];
      for (let row = fromV; row < toV; row++) for (let col = fromU; col < toU; col++) {
        const point = [];
        point[normal] = depth;
        point[u] = col;
        point[v] = row;
        const x = point[a], y = point[b];
        if (halfTurn) {
          point[a] = dims[a] - 1 - x;
          point[b] = dims[b] - 1 - y;
        } else if (direction > 0) {
          point[a] = dims[a] - 1 - y;
          point[b] = x;
        } else {
          point[a] = y;
          point[b] = dims[b] - 1 - x;
        }
        const nextNormal = halfTurn || normal === axis ? normal : normal === a ? b : a;
        const nextSign = normal === axis ? sign : sign * (halfTurn ? -1 : normal === a ? direction : -direction);
        const target = 2 * nextNormal + Number(nextSign < 0);
        const targetFace = faces[target];
        const index = point[targetFace.v] * dims[targetFace.u] + point[targetFace.u];
        const source = row * dims[u] + col;
        changes.push([target, index, this.sides[side][source], this.identities?.[side][source]]);
      }
    }
    for (const [side, index, color, id] of changes) {
      this.sides[side][index] = color;
      if (this.identities) this.identities[side][index] = id;
    }
    return true;
  }

  scramble(random = Math.random, length = Math.max(12, 6 * Math.max(...this.dimensions))) {
    return Array.from({ length }, () => {
      const axis = Math.floor(random() * 3);
      return { axis, layer: Math.floor(random() * this.dimensions[axis]), direction: random() < .5 ? -1 : 1 };
    });
  }
}

// Piece centers use doubled coordinates so even and odd dimensions remain exact.
export class ShapeCuboid {
  constructor(dimensions) {
    validateDimensions(dimensions);
    if (dimensions.reduce((a, b) => a * b, 1) > shapePieceLimit) {
      throw new RangeError('Shape shifting supports up to 1,000 pieces. Use Rectangular mode for larger puzzles.');
    }
    this.dimensions = dimensions.slice();
    this.pieces = [];
    for (let x = 0; x < dimensions[0]; x++) for (let y = 0; y < dimensions[1]; y++) for (let z = 0; z < dimensions[2]; z++) {
      const index = [x, y, z];
      this.pieces.push({ position: index.map((n, axis) => 2 * n - dimensions[axis] + 1),
        stickers: faces.map(({axis, sign}, id) => index[axis] === (sign > 0 ? dimensions[axis] - 1 : 0) ? id : -1) });
    }
    this.initial = JSON.stringify(this.pieces);
  }
  factor(axis, levels = this.levels(axis)) {
    const { position } = this.pieces[0], a = (axis + 1) % 3, b = (axis + 2) % 3;
    // An odd/even mix cannot rejoin the stationary cubies after a quarter turn.
    return levels.length > 1 && (position[a] - position[b]) % 2 !== 0 ? 2 : 1;
  }
  levels(axis) { return [...new Set(this.pieces.map(piece => piece.position[axis]))].sort((a, b) => a - b); }
  bounds() { return [0,1,2].map(axis => { const l = this.levels(axis); return [l[0], l.at(-1)]; }); }
  get solved() { return JSON.stringify(this.pieces) === this.initial; }
  turn({axis, layer, direction}) {
    if (!axes.includes(axis) || !Number.isInteger(layer) || ![1, -1].includes(direction)) return false;
    const levels = this.levels(axis), level = levels[layer];
    if (level === undefined) return false;
    const a = (axis + 1) % 3, b = (axis + 2) % 3;
    const halfTurn = this.factor(axis, levels) === 2;
    const next = this.pieces.map(piece => {
      if (piece.position[axis] !== level) return piece;
      const position = piece.position.slice(), stickers = piece.stickers.slice();
      position[a] = halfTurn ? -piece.position[a] : -direction * piece.position[b];
      position[b] = halfTurn ? -piece.position[b] : direction * piece.position[a];
      for (const [id, face] of faces.entries()) {
        if (face.axis === axis) continue;
        const nextAxis = halfTurn ? face.axis : face.axis === a ? b : a;
        const nextSign = face.sign * (halfTurn ? -1 : face.axis === a ? direction : -direction);
        stickers[2 * nextAxis + Number(nextSign < 0)] = piece.stickers[id];
      }
      return { position, stickers };
    });
    // A shared lattice is required: otherwise later slice planes would cut pieces.
    if (axes.some(i => next.some(p => Math.abs(p.position[i] - next[0].position[i]) % 2))) return false;
    if (new Set(next.map(p => p.position.join(','))).size !== next.length) return false;
    this.pieces = next;
    return true;
  }
  scramble(random = Math.random, length = Math.max(12, 6 * Math.max(...this.dimensions))) {
    const simulation = Object.create(ShapeCuboid.prototype);
    simulation.dimensions = this.dimensions;
    simulation.pieces = this.pieces;
    const moves = [];
    for (let i = 0; moves.length < length && i < length * 20; i++) {
      const axis = Math.floor(random() * 3);
      const move = {
        axis, layer: Math.floor(random() * simulation.levels(axis).length), direction: random() < .5 ? -1 : 1,
      };
      if (simulation.turn(move)) moves.push(move);
    }
    return moves;
  }
}
