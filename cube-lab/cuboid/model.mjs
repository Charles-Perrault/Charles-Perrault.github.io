const axes = [0, 1, 2];

// Row and column directions are fixed in world space for both opposing faces.
export const faces = axes.flatMap(axis => [1, -1].map(sign => ({
  axis, sign, u: (axis + 1) % 3, v: (axis + 2) % 3,
})));

export const faceColors = ['#e44b51', '#f89842', '#f4d649', '#f4f4ed', '#54bd79', '#488eea'];

export class Cuboid {
  constructor(dimensions) {
    if (dimensions.length !== 3 || dimensions.some(value => !Number.isSafeInteger(value) || value < 1)
        || !faces.every(({ u, v }) => Number.isSafeInteger(dimensions[u] * dimensions[v]))) {
      throw new RangeError('Enter three positive whole dimensions.');
    }
    this.dimensions = dimensions.slice();
    this.sides = faces.map(({ u, v }, id) => new Uint8Array(dimensions[u] * dimensions[v]).fill(id));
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
        changes.push([target, index, this.sides[side][row * dims[u] + col]]);
      }
    }
    for (const [side, index, color] of changes) this.sides[side][index] = color;
    return true;
  }

  scramble(random = Math.random) {
    return Array.from({ length: Math.max(12, 6 * Math.max(...this.dimensions)) }, () => {
      const axis = Math.floor(random() * 3);
      return { axis, layer: Math.floor(random() * this.dimensions[axis]), direction: random() < .5 ? -1 : 1 };
    });
  }
}
