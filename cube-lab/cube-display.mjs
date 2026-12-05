import { Cube, faceCoordinates } from './cube.mjs';
export function pictureFaces(count) {
  if (![1, 2, 3, 6].includes(count)) throw new RangeError('Choose 1, 2, 3, or 6 images.');
  return Array.from({length: 6}, (_, face) => face % count);
}
export class PictureState {
  constructor(size) {
    if (size > 255) throw new RangeError('Picture cubes support up to 255 layers.');
    this.size = size;
    this.channels = [0, 1, 2, 3].map(channel => new Cube(size, Array.from({length: 6}, (_, face) => {
      const result = new Uint8Array(size * size);
      for (let row = 0; row < size; row++) for (let col = 0; col < size; col++)
        result[row * size + col] = channel === 0 ? col : channel === 1 ? row : channel === 2 ? face : 0;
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
      for (let row=0;row<n;row++) for (let col=0;col<n;col++) {
        const coord = info.normal[axis] ? (info.normal[axis] > 0 ? n-1 : 0)
          : info.row[axis] ? (info.row[axis] > 0 ? row : n-1-row)
          : info.col[axis] > 0 ? col : n-1-col;
        if (coord>=layer && coord<=end) orient.setSticker(f,row,col,(orient.stickerAt(f,row,col)+delta)%4);
      }
    }
    for (const channel of this.channels) channel.apply(move);
  }
  bytes(face) {
    const area = this.size * this.size, result = new Uint8Array(area * 4);
    for (let i = 0; i < area; i++) {
      for (let c = 0; c < 3; c++) result[i * 4 + c] = this.channels[c].faces[face][i];
      result[i * 4 + 3] = this.channels[3].faces[face][i];
    }
    return result;
  }
}
