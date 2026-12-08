export function centerOrbitLayers(id, row, col, last, layers = []) {
  layers[0] = 0;
  layers[1] = row;
  layers[2] = id === 0 ? last - row : id === 3 ? last - col : col;
  layers[3] = id === 0 ? last : id === 1 ? last - col : id === 3 ? col : last - row;
  if (id !== 0) layers[4] = id === 2 ? last : last - row;
  if (id === 1 || id === 3) layers[5] = last;
  return layers;
}

// Each shot uses two words: two slice indices, then the template ID (low
// 12 bits) and exclusive move end within the batch (high 20 bits).
// Ends allow direct access in either playback direction and in the move list.
export class OrbitTurns {
  constructor(last, opening) {
    this.last = last;
    this.opening = opening;
    this.length = opening?.length ?? 0;
    this.batches = [];
    this.templates = [];
    this.layers = [];
  }

  append({ words, templates }) {
    for (const [id, template] of templates) this.templates[id] = template;
    const start = this.length;
    this.length += words[words.length - 1] >>> 12;
    this.batches.push({ start, words, end: this.length });
  }

  at(index) {
    if (index < 0 || index >= this.length) return;
    if (this.opening && index < this.opening.length) return this.opening.at(index);
    let low = 0, high = this.batches.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (this.batches[mid].end <= index) low = mid + 1;
      else high = mid;
    }
    const { start, words } = this.batches[low];
    const offset = index - start;
    low = 0;
    high = words.length / 2;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if ((words[mid * 2 + 1] >>> 12) <= offset) low = mid + 1;
      else high = mid;
    }
    const word = low * 2;
    const coords = words[word], id = words[word + 1] & 4095;
    const template = this.templates[id];
    const shotStart = word === 0 ? 0 : words[word - 1] >>> 12;
    const { axis, layer, turns } = template[offset - shotStart];
    const layers = centerOrbitLayers(Math.floor(id / 576), coords & 65535, coords >>> 16, this.last, this.layers);
    return { axis, layer: layers[layer], turns };
  }
}
