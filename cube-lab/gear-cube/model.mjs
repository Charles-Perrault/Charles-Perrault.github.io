// The four gears in the middle slice turn through 60 degrees for each
// outer half-turn. Positions and sticker normals are signed axis vectors.
// References: https://www.jaapsch.net/puzzles/gearcube.htm
// https://www.cs.brandeis.edu/~storer/JimPuzzles/RUBIK/GearCube/GearCube.pdf
const rotate = (v, axis, quarters) => {
  let out = v.slice();
  for (let i = 0; i < ((quarters % 4) + 4) % 4; i++) {
    const a = (axis + 1) % 3, b = (axis + 2) % 3;
    [out[a], out[b]] = [-out[b], out[a]];
  }
  return out;
};
export class GearCube {
  constructor() { this.reset(); }
  reset() {
    this.pieces = [];
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      const position = [x, y, z], count = position.filter(Boolean).length;
      if (!count) continue;
      const stickers = position.flatMap((value, axis) => value ? [{ normal: [0, 1, 2].map(i => i === axis ? value : 0), color: axis * 2 + Number(value > 0) }] : []);
      const spindle = count === 2 ? [0, 1, 2].map(i => position[i] === 0 ? 1 : 0) : null;
      this.pieces.push({ position, stickers, spindle, gear: 0 });
    }
  }
  get solved() {
    return this.pieces.every(piece => piece.gear === 0 && piece.stickers.every(({ normal, color }) => {
      const axis = normal.findIndex(Boolean);
      return axis * 2 + Number(normal[axis] > 0) === color;
    }));
  }
  turn(axis, direction = 1, side = 1) {
    if (![0, 1, 2].includes(axis) || ![-1, 1].includes(direction) || ![-1, 1].includes(side)) throw new RangeError('Invalid Gear Cube turn.');
    for (const piece of this.pieces) {
      const middle = piece.position[axis] === 0;
      const quarters = middle ? direction * side : piece.position[axis] === side ? direction * side * 2 : 0;
      if (middle && piece.spindle) piece.gear = ((piece.gear + direction * side * piece.spindle[axis]) % 6 + 6) % 6;
      piece.position = rotate(piece.position, axis, quarters);
      for (const sticker of piece.stickers) sticker.normal = rotate(sticker.normal, axis, quarters);
      if (piece.spindle) piece.spindle = rotate(piece.spindle, axis, quarters);
    }
  }
}
