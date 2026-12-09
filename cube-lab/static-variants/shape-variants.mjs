// Batch 2 of shard 4/10 (k=3): hand-transcribed declarative definitions.
// Every number is copied from literal XML attributes of the pinned public
// pCubes archive, plus the file's own constant-only <Script> assignments,
// which are matched verbatim by source-pins.test.mjs (never executed). The
// archive and any converted data are NOT redistributed.
//
// Archive: https://pmetro.su/pCubes.zip
//   SHA256 c78c45cd547e7339d73d19fb3ab31f9a0d30404de8a06efd232a411a39b06fb3
// Shard ordering: Puzzles/ *.xml, casefold sort, N=5845, owned range [1753,2338).

export { ARCHIVE, DEFAULT_BOX_COLORS, FIGURE_PINS } from './puzzles.mjs';
import { DEFAULT_BOX_COLORS } from './puzzles.mjs';

const SQRT2 = Math.sqrt(2);

export const PUZZLES = [
  {
    id: 'fisher-mental-block',
    name: 'Fisher Mental Block',
    source: {
      path: 'Puzzles/Other cubes/Morph/Fisher Mental Block.xml',
      index: 1812,
      bytes: 967,
      sha256: 'b8d5eb49bfba5fb2ff7488d0eb80a1a8cd85b6f16161065fafd95a8224ced3a4',
      inventor: 'Joachim Solborg',
      museum: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=6890',
      // Constant-only Script, compared verbatim (whitespace-normalised).
      script: 'W := 0.5; H := W * sqrt(2) / 3;',
    },
    // <LoadFrom File="Figures\Cuboid.xml" WX="W" WY="W" WZ="H"/>, W = 0.5, H = 0.5*sqrt(2)/3
    body: { kind: 'box', wx: 0.5, wy: 0.5, wz: 0.5 * SQRT2 / 3, colors: DEFAULT_BOX_COLORS },
    // <Axes TurningAngles="2 * Pi / 3" PlaneDistances="0">
    axes: [[1, 1, 1], [-1, 1, 1], [-1, -1, 1], [1, -1, 1]].map(normal => ({
      normal, planes: [0], turning: [Math.PI * 2 / 3],
    })),
  },
  {
    id: 'mental-flop-junior',
    name: 'Mental Flop Junior',
    source: {
      path: 'Puzzles/Other cubes/Morph/Mental Flop Junior.xml',
      index: 1820,
      bytes: 832,
      sha256: 'f105730584af6c8e0a431968802f142b422a84091f08e95d111b67ea09fb089d',
      inventor: 'Grégoire Pfennig',
      museum: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=5391',
      script: 'W := 0.5; D := W / 3;',
    },
    // <LoadFrom File="Figures\Cuboid.xml" WX="W" WY="D * 2" WZ="D"/>, W = 0.5, D = 1/6
    body: { kind: 'box', wx: 0.5, wy: 1 / 3, wz: 1 / 6, colors: DEFAULT_BOX_COLORS },
    // <Axes TurningAngles="Pi / 2" PlaneDistances="0">
    axes: [[0, 1, 0], [1, 0, 1], [1, 0, -1]].map(normal => ({
      normal, planes: [0], turning: [Math.PI / 2],
    })),
  },
];

export const PUZZLE_BY_ID = Object.fromEntries(PUZZLES.map(p => [p.id, p]));
