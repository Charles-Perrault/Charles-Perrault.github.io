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
    this.addresses = [];
    this.cycle = Array.from({ length: 3 }, () => [0, 0, 0]);
    this.layers = [];
  }

  append({ words, templates }) {
    for (const [id, template, addresses] of templates) {
      this.templates[id] = template;
      this.addresses[id] = addresses;
    }
    const start = this.length;
    this.length += words[words.length - 1] >>> 12;
    this.batches.push({ start, words, end: this.length });
  }

  at(index) {
    if (index < 0 || index >= this.length) return;
    if (this.opening && index < this.opening.length) return this.opening.at(index);
    const { start, words } = this.locate(index);
    const word = this.word;
    const id = words[word + 1] & 4095;
    const shotStart = word === 0 ? 0 : words[word - 1] >>> 12;
    const { axis, layer, turns } = this.templates[id][index - start - shotStart];
    return { axis, layer: this.layersFor(words[word], id)[layer], turns };
  }

  layersFor(coords, id) {
    const kind = Math.floor(id / 576);
    return centerOrbitLayers(kind === 4 ? 0 : kind, coords & 65535, coords >>> 16, this.last, this.layers);
  }

  // Only take the shortcut at a complete shot boundary. Mid-shot playback,
  // including a speed change, uses individual turns. A negative length
  // means the current frame should carry its credit into the next.
  applyShot(cube, renderer, cursor, direction, credit) {
    const index = direction > 0 ? cursor : cursor - 1;
    if (index < (this.opening?.length ?? 0) || index >= this.length) return 0;
    const { start, words } = this.locate(index);
    const word = this.word, id = words[word + 1] & 4095;
    const targets = this.addresses[id];
    if (!targets) return 0;
    const first = start + (word === 0 ? 0 : words[word - 1] >>> 12);
    const end = start + (words[word + 1] >>> 12);
    const length = end - first;
    if (cursor !== (direction > 0 ? first : end)) return 0;
    if (credit < length) return -length;

    const layers = this.layersFor(words[word], id);
    for (let offset = 0; offset < targets.length; offset += 3) {
      for (let i = 0; i < 3; i++) {
        const [face, row, col] = targets[offset + (direction > 0 || i === 0 ? i : 3 - i)];
        const square = this.cycle[i];
        square[0] = face;
        square[1] = layers[row];
        square[2] = layers[col];
      }
      renderer?.recordCenterCycle(cube, this.cycle);
      cube.cycleCenterStickers(this.cycle);
    }
    return length;
  }

  locate(index) {
    let batch = this.recentBatch;
    if (!batch || index < batch.start || index >= batch.end) {
      let low = 0, high = this.batches.length;
      while (low < high) {
        const mid = (low + high) >>> 1;
        if (this.batches[mid].end <= index) low = mid + 1;
        else high = mid;
      }
      batch = this.batches[low];
      this.recentBatch = batch;
      this.word = 0;
    }
    const { start, words } = batch;
    const offset = index - start;
    const current = this.word;
    // Sequential playback mostly stays in the current or adjacent shot.
    for (let word = Math.max(0, current - 2); word <= current + 2 && word < words.length; word += 2) {
      if ((word === 0 || (words[word - 1] >>> 12) <= offset) && offset < (words[word + 1] >>> 12)) {
        this.word = word;
        return batch;
      }
    }
    let low = 0, high = words.length / 2;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if ((words[mid * 2 + 1] >>> 12) <= offset) low = mid + 1;
      else high = mid;
    }
    this.word = low * 2;
    return batch;
  }
}
