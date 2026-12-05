import { Cube, faceCoordinates } from './cube.mjs';
export function pictureFaces(count) {
  if (![1, 2, 3, 6].includes(count)) throw new RangeError('Choose 1, 2, 3, or 6 images.');
  return Array.from({length: 6}, (_, face) => face % count);
}
export class PictureState {
  constructor(size, snapshot) {
    this.size = size;
    this.wide = size > 256;
    if (snapshot) {
      this.channels = snapshot.faces.map(faces => new Cube(size, faces, snapshot.orientations.slice()));
      return;
    }
    this.channels = Array.from({length: this.wide ? 6 : 4}, (_, channel) => new Cube(size, Array.from({length: 6}, (_, face) => {
      const result = new Uint8Array(size * size);
      for (let row = 0; row < size; row++) for (let col = 0; col < size; col++)
        result[row * size + col] = channel === 0 ? col : channel === 1 ? row : channel === 2 ? face
          : channel === 4 ? col >>> 8 : channel === 5 ? row >>> 8 : 0;
      return result;
    })));
  }
  apply(move) {
    const {axis, layer, turns} = move, end = move.endLayer ?? layer, n = this.size;
    const orient = this.channels[3], old = orient.orientations;
    const rotate = vector => {
      const v = [...vector];
      for (let t = 0; t < (turns + 4) % 4; t++) {
        const a = (axis + 1) % 3, b = (axis + 2) % 3, x = v[a];
        v[a] = -v[b]; v[b] = x;
      }
      return v;
    };
    const equal = (a,b) => a.every((v,i) => v === b[i]);
    const negative = v => v.map(x => -x);
    const basis = (face, r) => {
      const {col, row} = faceCoordinates[face];
      return r === 0 ? [col,row] : r === 1 ? [row,negative(col)] : r === 2 ? [negative(col),negative(row)] : [negative(row),col];
    };
    for (let f=0; f<6; f++) {
      const info=faceCoordinates[f];
      const destination=faceCoordinates.findIndex(other => equal(other.normal,rotate(info.normal)));
      let nextOrientation=old[destination];
      if (layer===0 && faceCoordinates[destination].normal[axis]===-1) nextOrientation=(nextOrientation+turns+4)%4;
      if (end===n-1 && faceCoordinates[destination].normal[axis]===1) nextOrientation=(nextOrientation-turns+4)%4;
      const transformed=rotate(basis(f,old[f])[0]), [dc,dr]=basis(destination,nextOrientation);
      const delta=equal(transformed,dc)?0:equal(transformed,dr)?1:equal(transformed,negative(dc))?2:3;
      if (!delta) continue;
      if (info.normal[axis] && (info.normal[axis] < 0 ? layer !== 0 : end !== n - 1)) continue;
      const lower = direction => direction > 0 ? layer : direction < 0 ? n - 1 - end : 0;
      const upper = direction => direction > 0 ? end : direction < 0 ? n - 1 - layer : n - 1;
      const firstRow = lower(info.row[axis]), lastRow = upper(info.row[axis]);
      const firstCol = lower(info.col[axis]), lastCol = upper(info.col[axis]);
      for (let row = firstRow; row <= lastRow; row++) {
        for (let col = firstCol; col <= lastCol; col++) {
          orient.setSticker(f, row, col, (orient.stickerAt(f, row, col) + delta) % 4);
        }
      }
    }
    for (const channel of this.channels) channel.apply(move);
  }
  isSolved() {
    const [cols, rows, faces, turns, highCols, highRows] = this.channels;
    const n = this.size;
    for (let f = 0; f < 6; f++) {
      const rotation = cols.orientations[f];
      for (let row = 0; row < n; row++) {
        for (let col = 0; col < n; col++) {
          if (cols.stickerAt(f, row, col) !== (col & 255)
            || rows.stickerAt(f, row, col) !== (row & 255)
            || faces.stickerAt(f, row, col) !== f
            || ((turns.stickerAt(f, row, col) + rotation) & 3) !== 0
            || (this.wide && (highCols.stickerAt(f, row, col) !== col >>> 8
              || highRows.stickerAt(f, row, col) !== row >>> 8))) return false;
        }
      }
    }
    return true;
  }
  bytes(face) {
    const area = this.size * this.size;
    const result = this.wide ? new Uint16Array(area * 4) : new Uint8Array(area * 4);
    for (let i = 0; i < area; i++) {
      for (let c = 0; c < 3; c++) result[i * 4 + c] = this.channels[c].faces[face][i];
      result[i * 4 + 3] = this.channels[3].faces[face][i];
      if (this.wide) {
        result[i * 4] |= this.channels[4].faces[face][i] << 8;
        result[i * 4 + 1] |= this.channels[5].faces[face][i] << 8;
      }
    }
    return result;
  }
}
