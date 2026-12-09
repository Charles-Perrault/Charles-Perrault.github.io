// Hand-transcribed declarative definitions for shard 4/10 (k=3) static puzzles.
// Each value below is copied from literal XML attributes of the pinned public
// pCubes archive; nothing is computed from upstream Script. The archive itself
// and any converted data are NOT redistributed; only these numbers + citations.
//
// Archive: https://pmetro.su/pCubes.zip
//   SHA256 c78c45cd547e7339d73d19fb3ab31f9a0d30404de8a06efd232a411a39b06fb3
// Shard ordering: Puzzles/ *.xml, casefold sort, N=5845, owned range [1753,2338).

export const ARCHIVE = {
  url: 'https://pmetro.su/pCubes.zip',
  sha256: 'c78c45cd547e7339d73d19fb3ab31f9a0d30404de8a06efd232a411a39b06fb3',
};

// Default box colors, transcribed from the literal hex constants in
// Figures/Cube.xml and Figures/Cuboid.xml (face order -X,+X,-Y,+Y,-Z,+Z).
// Neither puzzle below overrides Colors[], so the defaults apply.
export const DEFAULT_BOX_COLORS = ['#C80000', '#FF800A', '#0000C8', '#009600', '#FFFF00', '#FFFFFF'];

export const FIGURE_PINS = {
  'Figures/Cube.xml': '02b345c3637828da7a69cc565b76b792e6a638e9b3eb4af90f7b1c95df549f32',
  'Figures/Cuboid.xml': '4b2d737bf64fea4b78bf7758773e350eb1c54c7d78ce74c144c77f73d6389b13',
  'Figures/Scripts/Cube_Coordinates.inc': '8575e134e0ac2d2645561037f15c52bb2a5329c50e4a8966f409f45d5eb45506',
  'Figures/Scripts/Cuboid_Coordinates.inc': '3377a3c083764c6d4d94504b545b258543e098f32075cb385af21faedb0139fa',
};

const SQRT3 = Math.sqrt(3);

export const PUZZLES = [
  {
    id: 'four-corners',
    name: '4 Corners',
    source: {
      path: 'Puzzles/Other cubes/Vertex Turning/4 Corners.xml',
      index: 2070,
      bytes: 811,
      sha256: '855875e47edbaa8a0616b5df4e47cb03bb22f1e2e533accc1990fdc2845cda86',
      inventor: 'Sigurd Wedel',
      museum: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=2793',
      script: null, // file has no <Script>
    },
    // <LoadFrom File="Figures\Cube.xml" W="0.5"/>  -> half-width 0.5
    body: { kind: 'box', wx: 0.5, wy: 0.5, wz: 0.5, colors: DEFAULT_BOX_COLORS },
    // <Axes TurningAngles="Pi * 2 / 3" PlaneDistances="sqrt(3) / 6" FixedLayers="0">
    axes: [[1, 1, 1], [1, -1, -1], [-1, -1, 1], [-1, 1, -1]].map(normal => ({
      normal, planes: [SQRT3 / 6], turning: [Math.PI * 2 / 3], fixed: [0],
    })),
  },
  {
    id: 'alpha-cube',
    name: 'Alpha cube',
    source: {
      path: 'Puzzles/Other cubes/Unclassified/Alpha cube.xml',
      index: 1964,
      bytes: 869,
      sha256: '07750741a163ad8e318ae7a77ce0180f9d41d5ddceb1a118da9fbde2da043cf0',
      museum: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=1237',
      script: null, // file has no <Script>
    },
    // <LoadFrom File="Figures\Cube.xml" W="0.5"/>
    body: { kind: 'box', wx: 0.5, wy: 0.5, wz: 0.5, colors: DEFAULT_BOX_COLORS },
    axes: [
      // <Axes TurningAngles="Pi / 3" PlaneDistances="-sqrt(3)/6; 0; sqrt(3)/6"> <Axis NormVector="1; 1; 1"/>
      { normal: [1, 1, 1], planes: [-SQRT3 / 6, 0, SQRT3 / 6], turning: [Math.PI / 3] },
      // <Axes TurningAngles="Pi" PlaneDistances="0">
      { normal: [-1, -1, 2], planes: [0], turning: [Math.PI] },
      { normal: [-1, 2, -1], planes: [0], turning: [Math.PI] },
      { normal: [2, -1, -1], planes: [0], turning: [Math.PI] },
    ],
  },
  {
    id: 'x-block',
    name: 'X-Block',
    source: {
      path: 'Puzzles/Other cubes/Morph/X-Block.xml',
      index: 1827,
      bytes: 901,
      sha256: '5fbd54bf1861be4aa92ac056e5ed16b4c63aade17788700d91f6c42b10470d4a',
      museum: 'https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=2051',
      // The only Script statement is the literal constant below (not executed;
      // the source-pin test rejects the file if the Script text differs).
      script: 'W := 0.6;',
    },
    // <LoadFrom File="Figures\Cuboid.xml" WX="W * 0.5" WY="W" WZ="W * 0.5"/> with W = 0.6
    body: { kind: 'box', wx: 0.3, wy: 0.6, wz: 0.3, colors: DEFAULT_BOX_COLORS },
    // <Axes TurningAngles="Pi * 2 / 3" PlaneDistances="0">
    axes: [[1, 1, 1], [-1, 1, 1], [-1, -1, 1], [1, -1, 1]].map(normal => ({
      normal, planes: [0], turning: [Math.PI * 2 / 3],
    })),
  },
];

export const PUZZLE_BY_ID = Object.fromEntries(PUZZLES.map(p => [p.id, p]));
