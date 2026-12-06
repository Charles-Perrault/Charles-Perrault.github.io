const slots = 12;
export const step = Math.PI / 6;
export const sideColors = ['#43b76e', '#e9574e', '#5188e5', '#f08e42'];
const faceColors = ['#f5d953', '#f5f2e8'];

export const pieces = Array.from({ length: 16 }, (_, id) => {
  const layer = Math.floor(id / 8), position = id % 8;
  const side = Math.floor(position / 2);
  return {
    layer,
    width: position % 2 ? 1 : 2,
    start: side * 3 + (position % 2) * 2,
    color: faceColors[layer],
    sides: position % 2 ? [sideColors[side]] : [sideColors[(side + 3) % 4], sideColors[side]],
  };
});

const home = faceColors.map((_, layer) =>
  Array.from({ length: 8 }, (_, position) => Array(pieces[layer * 8 + position].width).fill(layer * 8 + position)).flat());
// Continue the existing progression: alternate splitting the corner and edge
// wedges. Orders above 3 are a geometric extrapolation, not a physical claim.
export function validOrder(order, layers = 3) {
  if (!Number.isSafeInteger(order) || order < 1 || !Number.isSafeInteger(layers) || layers < 2) return false;
  if (order === 1) return layers * 12 <= 250000;
  const corners = Math.ceil((order + 1) / 2), edges = Math.ceil(order / 2);
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  const slots = 12 * corners * edges / gcd(corners, 2 * edges);
  return Number.isSafeInteger(slots) && slots <= 8192 && slots * layers <= 250000;
}

function cutWidths(order) {
  if (order === 1) return [2, 1];
  const corners = Math.ceil((order + 1) / 2), edges = Math.ceil(order / 2);
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  const quarter = 3 * corners * edges / gcd(corners, 2 * edges);
  return [...Array(corners).fill(quarter * 2 / (3 * corners)),
    ...Array(edges).fill(quarter / (3 * edges))];
}
const modulo = (value, slots) => ((value % slots) + slots) % slots;

function turnRing(ring, steps) {
  return ring.map((_, i) => ring[modulo(i - steps, ring.length)]);
}

function atCut(ring, shift = 0) {
  const half = ring.length / 2, start = modulo(-shift, ring.length);
  const opposite = (start + half) % ring.length;
  return ring[modulo(start - 1, ring.length)] !== ring[start] &&
    ring[modulo(opposite - 1, ring.length)] !== ring[opposite];
}

export function readRing(ring) {
  return ring.flatMap((id, i) => {
    if (ring[modulo(i - 1, ring.length)] === id) return [];
    let width = 1;
    while (ring[(i + width) % ring.length] === id) width++;
    return [{ id, start: i, width }];
  });
}

function stackGeometry(variant, layers) {
  const widths = cutWidths(variant);
  const quarter = widths.reduce((sum, width) => sum + width, 0);
  const corner = quarter / 3;
  const pieces = [];
  const home = Array.from({ length: layers }, (_, layer) => {
    const ring = [];
    for (let side = 0; side < 4; side++) {
      let start = 0;
      for (const width of widths) {
        const id = pieces.length, sides = [];
        for (let offset = start; offset < start + width; offset++) {
          const color = sideColors[(side + (offset < corner ? 3 : 0)) % 4];
          if (sides.at(-1) !== color) sides.push(color);
        }
        pieces.push({ layer, width, start: side * quarter + start, sides,
          color: layer === 0 ? faceColors[0] : layer === layers - 1 ? faceColors[1] : null });
        for (let unit = 0; unit < width; unit++) ring.push(id);
        start += width;
      }
    }
    return ring;
  });
  return { pieces, home };
}

export class Square1 {
  constructor(split = false, layers = 3, variant = split ? 2 : 1) {
    if (!validOrder(variant, layers)) throw new RangeError('Square order and layer count exceed the geometry limit.');
    this.split = variant === 2;
    this.variant = variant;
    this.layers = layers;
    this.hasMiddle = layers % 2 !== 0;
    this.slots = 4 * cutWidths(variant).reduce((sum, width) => sum + width, 0);
    this.ringCount = layers - Number(this.hasMiddle);
    if (variant === 1 && this.ringCount === 2) {
      this.home = home;
      this.pieces = pieces;
    } else {
      Object.assign(this, stackGeometry(variant, this.ringCount));
    }
    this.reset();
  }

  get rings() { return [this.top, ...this.inner, this.bottom]; }
  set rings(rings) {
    this.top = rings[0];
    this.bottom = rings.at(-1);
    this.inner = rings.slice(1, -1);
  }

  reset() {
    this.rings = this.home.map(ring => ring.slice());
    this.flipped = false;
  }

  get canSlash() {
    return this.rings.every(ring => atCut(ring));
  }

  get solved() {
    return !this.flipped && this.rings.every((ring, layer) => ring.every((id, i) => id === this.home[layer][i]));
  }

  turn(top, bottom) {
    if (!Number.isInteger(top) || !Number.isInteger(bottom)) return false;
    this.top = turnRing(this.top, top);
    this.bottom = turnRing(this.bottom, -bottom);
    return true;
  }

  turnLayers(turns) {
    if (turns.length !== this.ringCount || !turns.every(Number.isInteger)) return false;
    this.rings = this.rings.map((ring, index) => turns[index] ? turnRing(ring, turns[index]) : ring);
    return true;
  }

  slash() {
    if (!this.canSlash) return false;
    const rings = this.rings, half = this.slots / 2;
    this.rings = rings.map((ring, layer) => [...rings[this.ringCount - 1 - layer].slice(0, half).reverse(), ...ring.slice(half)]);
    if (this.hasMiddle) this.flipped = !this.flipped;
    return true;
  }

  planScramble(length = 12, random = Math.random) {
    const draft = new Square1(this.split, this.layers, this.variant);
    draft.rings = this.rings.map(ring => ring.slice());
    draft.flipped = this.flipped;
    const sequence = [];
    const offsets = Array.from({ length: this.slots }, (_, i) => i + 1 - this.slots / 2);
    for (let i = 0; i < length; i++) {
      let move;
      if (this.ringCount === 2) {
        const top = offsets.filter(step => atCut(draft.top, step));
        const bottom = offsets.filter(step => atCut(draft.bottom, -step));
        const zeroTop = top.indexOf(0), zeroBottom = bottom.indexOf(0);
        const skip = zeroTop < 0 || zeroBottom < 0 ? Infinity : zeroTop * bottom.length + zeroBottom;
        const count = top.length * bottom.length - Number(Number.isFinite(skip));
        let index = Math.floor(random() * count);
        if (index >= skip) index++;
        move = count ? { top: top[Math.floor(index / bottom.length)], bottom: bottom[index % bottom.length] }
          : { top: 0, bottom: 0 };
        draft.turn(move.top, move.bottom);
      } else {
        const turns = draft.rings.map(ring => {
          const available = offsets.filter(step => atCut(ring, step));
          return available[Math.floor(random() * available.length)];
        });
        move = { turns };
        draft.turnLayers(turns);
      }
      draft.slash();
      sequence.push(move, { slash: true });
    }
    return sequence;
  }
}
