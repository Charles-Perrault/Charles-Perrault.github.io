// Catalog routes are relative to the Cube Lab mount (not to this page).
const entry = (name, href, description, ...aliases) => ({ name, href, description, aliases });

export const catalogSections = [
  {
    id: 'cube-variants',
    title: 'Cube variants',
    description: 'Familiar cube turns, but with different cuts, shapes, or missing pieces.',
    puzzles: [
      entry('Mirror Cube', 'mirror-cube/', 'Uneven piece thicknesses make the cube change shape. Choose your own size.', 'mirror blocks', 'bump cube', 'nxn mirror', 'n by n', '3x3'),
      entry('Barrel Cube', 'barrel/', 'A barrel-shaped puzzle that changes outline as you turn its layers.', 'octagonal barrel', '3x3 barrel'),
      entry('Staircase Cube', 'staircase-cube/', 'Eight turning blocks form stepped or crossed shapes. Includes Master and Linked Trominoes.', 'staircase cube master', 'linked trominoes'),
      entry('Mastermorphix', 'mastermorphix/', 'A tetrahedral shape mod with layers that turn across its silhouette.', 'master morphix', 'master pyramorphix', 'tetrahedron'),
      entry('Ghost Cube', 'shape-mods/?puzzle=ghost', 'Align the offset layers before making a turn across them.', 'offset', 'ghost 3x3'),
      entry('Fisher Cube', 'shape-mods/?puzzle=fisher', 'Diagonal cuts make familiar turns break the cube’s outline.', 'fisher 3x3'),
      entry('Axis Cube', 'shape-mods/?puzzle=axis', 'Skewed cuts turn a plain-looking cube into irregular pieces.', 'axis 3x3', 'axel cube'),
      entry('Void Cube', 'void-cube/', 'An open 3×3 with no face centers.', 'void 3x3', 'hollow cube'),
    ],
  },
  {
    id: 'blocked-and-shifting',
    title: 'Blocked and shape-changing',
    description: 'Pieces can share a joint, change roles, or block the next turn.',
    puzzles: [
      entry('Bandaged 3', 'bandaged-3/', 'Glued pieces have to move together, so not every face turn is legal.', 'bandaged 3x3', 'bandage'),
      entry('Devil’s Bandage Cube', 'devils-bandage-cube/', 'Five fixed center-edge pairs restrict face turns and unlock middle slices.', 'devils bandage cube'),
      entry('Latch Cube', 'latch-cube/', 'Edge arrows can allow one direction, both, or lock a face entirely.', 'okamoto latch', 'directional cube', 'ratchet cube'),
      entry('BiCube', 'bicube/', 'A bandaged cube whose glued pairs change which faces are free to turn.', 'bi cube', 'bandaged'),
      entry('BiCopter', 'bicopter/', 'Two offset rotors let a planar puzzle jumble and block turns.', 'two rotor planar puzzle'),
      entry('Floppy Super Square-1', 'floppy-super-square-1/', 'Turn a single wedge ring and line up both gaps to flip the cap.', 'floppy square 1', 'cme super square'),
      entry('Penta Floppy', 'penta-floppy/', 'Five edge flips move three pieces at a time on a flat pentagon.', 'pentagonal floppy'),
      entry('Triangular Circle Floppy Prism', 'triangular-circle-floppy-prism/', 'The triangular body rotates around fixed circles, which can also flip with a side turn.', 'circle floppy triangle'),
      entry('Floppy Square-Equal', 'floppy-square-equal/', 'Eight wedges flip around four axes, changing the outline without ring turns.', 'square equal floppy'),
      entry('Floppy Pentagonal Super', 'floppy-pentagonal-super/', 'Quarter turns change the silhouette without locking any of the five caps.', 'super pentagonal floppy'),
      entry('Square-2 Shift', 'square-2-shift/', 'An archived Square-2 variant where a quarter slice parks and locks both rings.', 'square two shift'),
      entry('Floppy Comet', 'floppy-comet/', 'A six-sided puzzle whose offset half-turns can block neighboring turns.', 'comet', 'floppy prism'),
      entry('Floppy Comet Plus', 'floppy-comet-plus/', 'Extra cuts create 19 pieces and let four offset pivots remain turnable.', 'comet plus', 'floppy decagonal prism'),
      entry('Hexashift', 'hexashift/', 'Two cap turns unlock six tilted layers that can lock again mid-turn.', 'hexa shift'),
      entry('Penta Mixup', 'penta-mixup/', 'A five-sided mixup with turning rings and five side half-turns.', 'pentagonal mixup'),
      entry('Penta Mixup Wall', 'penta-mixup-wall/', 'An 18-degree middle-ring turn unlocks the side pivots.', 'pentagonal mixup wall'),
      entry('Penta Mixup Gimmick', 'penta-mixup-gimmick/', 'The center ring unlocks shallow side caps that move two equator pieces.', 'pentagonal mixup gimmick'),
      entry('Dreidel Cube', 'dreidel-cube/', 'Twist the corner caps or turn the faces to change the cube outline.', 'dreidel 3x3x3', 'face and vertex turning'),
      entry('Super X-Cube', 'super-x-cube/', 'An X-shaped puzzle with a 3x3 core, bulky arms and split cylindrical caps.', 'super x cube', 'super x cuboid'),
      entry('Floppy Cube', 'floppy-cube/', 'The classic 1×3×3 with half-turn sides.', 'classic floppy', '3x3x1', '1x3x3'),
      entry('Sliced Floppy Cube', 'sliced-floppy-cube/', 'Diagonal flips and independent middle slices add turns to a flat cube.', 'sliced floppy'),
      entry('Dual Fold Floppy Cube', 'dual-fold-floppy/', 'Two adjacent full faces turn on a fixed L-shaped shell.', 'dual fold floppy'),
      entry('Floppy Case Cube', 'floppy-case-cube/', 'Six diagonal strip turns change the outline of an asymmetric plate.', 'case floppy cube'),
      entry('Super Floppy', 'floppy-cube/?mode=super', 'Quarter turns let the same 1×3×3 puzzle leave its flat shape.', 'super floppy cube', 'shapeshifting floppy', '3x3x1', '1x3x3'),
      entry('Mixup Cube', 'mixup-cube/', 'Half-angle middle-slice turns let edges and centers trade places.', 'mixup 3x3x3', 'mix up', '45 degrees'),
      entry('Mixup Triangular Prism', 'mixup-triangular-prism/', 'A hexagonal outline hides side flips that unlock after outer layer turns.', 'mixup hexagonal prism'),
      entry('Trimixup Prism', 'trimixup-prism/', 'A triangular prism whose outer twists change shape and block the side flips.', 'triangular trimixup'),
      entry('Trimixup Super', 'trimixup-super/', 'Forty-degree cap turns and nine middle cuts create new side-flip locks.', 'super trimixup'),
      entry('Fused Clock', 'fused-clock/', 'A bandaged 3×3 with a fixed block and fused dominoes that restrict which faces can turn.', 'fused clock cube', 'bandaged 3x3'),
      entry('Fused Fork', 'fused-fork/', 'A fork-shaped fused block restricts which faces can turn.', 'bandaged fork cube'),
      entry('Fused Twist', 'fused-twist/', 'An asymmetric fusion pattern initially allows only one face to turn.', 'bandaged twist cube'),
      entry('Fused Swing', 'fused-swing/', 'A fixed core and swinging fused blocks open and close faces.', 'bandaged swing'),
      entry('Fused Spindle', 'fused-spindle/', 'A spindle-shaped fusion changes which faces can turn.', 'bandaged spindle'),
      entry('Fused Block', 'fused-block/', 'A large fused block leaves only a few ways to unlock the next face.', 'bandaged fused block'),
      entry('Fused, 3 Stripes', 'fused-3-stripes/', 'Three fused stripes restrict the legal faces in changing combinations.', 'fused three stripes'),
      entry('Fused 2×2×2', 'fused-2x2/', 'Two pocket cubes share one rigid corner.', 'fused 2x2', 'double fused', 'two cores'),
      entry('Fused 3×3×3', 'fused-3x3/', 'Two overlapping 3×3 chambers share a fixed eight-piece joint.', 'fused 3x3 double cube'),
      entry('Fused Cubes 2', 'fused-cubes-2/', 'Joined 2×2 and 3×3 chambers with nine axes, including three middle slices.', 'multicore fused cubes two'),
      entry('Triple Fused Domino', 'triple-fused-domino/', 'A shared turning hub transfers pieces between three Domino arms.', 'three fused dominoes'),
    ],
  },
  {
    id: 'corner-edge-turning',
    title: 'Corner and edge turning',
    description: 'The turns start at an edge or a corner instead of the middle of a face.',
    puzzles: [
      entry('Dino Cube', 'dino-cube/', 'Corner turns cycle the edge pieces.', 'vertex turning', 'dinosaur cube'),
      entry('Redi Cube Plus', 'redi-cube-plus/', 'Corner twists and central face caps can turn independently.', 'redi plus'),
      entry('Latch Compy Cube', 'latch-compy-cube/', 'Colored edge arrows constrain the rounded corner circles.', 'one-way corner locks', 'latch compy'),
      entry('Compy Cube', 'compy-cube/', 'Shallow corner cuts expose a fixed core and eight independently orientable tips.', 'shallow dino', 'sausages cube'),
      entry('Skewb Compy', 'skewb-compy/', 'Compy caps and middle slices, with separate pCubes and physical rules.', 'compy skewb', 'tom van der zanden'),
      entry('Curvy Mosaic Cube', 'curvy-mosaic-cube/', 'A corner-turning cube with independent tip and inner layers.', 'curved mosaic', 'vertex turning'),
      entry('Dino Star Plus', 'dino-star-plus/', 'A four-color star with independent corner cuts and six turning hemispheres.', 'dino star +', 'corner turning'),
      entry('8 Birdies Bandaged Snub Cube', 'eight-birdies-snub-cube/', 'Twenty-four rotors share locking edge bands on a chiral snub cube.', 'eight birdies bandaged'),
      entry('Ivy Cube', 'ivy-cube/', 'Four alternating corners turn with rounded, leaf-like cuts.', 'ivy skewb', 'vertex turning'),
      entry('Rex Cube', 'rex-cube/', 'Deep corner cuts move petals, centers, and edges.', 'rex', 'super ivy', 'vertex turning'),
      entry('Master Skewb', 'master-skewb/', 'Eight deep corner cuts move more pieces than a standard Skewb.', 'vertex cut 150', 'c150'),
      entry('Helicopter Cube', 'helicopter-cube/', 'Turn around the edges, with optional jumbling turns.', 'helicopter classic', 'edge turning'),
      entry('Curvy Copter', 'curvy-copter/', 'Curved edge cuts allow irregular shapes when jumbling is on.', 'original curvy copter', 'jumbling', 'edge turning'),
      entry('Curvy Copter II', 'curvy-copter-ii/', 'Deeper edge cuts hide the rotors and add pieces that move during a jumble.', 'curvy copter 2 deeper cut'),
      entry('Curvy Copter Octahedron', 'curvy-copter-octahedron/', 'An octahedron with twelve edge rotors that can jumble its shape.', 'octahedral curvy copter'),
      entry('Flower Copter', 'flower-copter/', 'Edge and corner turns can jumble the shape and lock neighboring cuts.', 'flower cube copter'),
      entry('Flower Copter Plus', 'flower-copter-plus/', 'Extra splits let formerly fused petals move apart during jumbles.', 'flower cube copter plus'),
      entry('Little Chop Master Fused', 'little-chop-master-fused/', 'Four rotors can jumble below a stationary fused top.', 'master little chop fused'),
      entry('Little Chop Fused', 'little-chop-fused/', 'Four edge cuts jumble twenty movable wedges around a fused body.', 'little chop bandaged'),
      entry('4-Leaf Clover Cube', 'clover-cube/', 'Petal-shaped edge pieces and its own set of jumbling moves.', '4 leaf clover', 'four leaf clover', 'clover cube', 'edge turning'),
      entry('Trifurcation Cube', 'trifurcation-cube/', 'A pillowed clover puzzle with 24 offset turns and changing locks.', 'trifurcation clover', 'pillowed clover'),
      entry('Trifurcation Plus', 'trifurcation-plus/', 'Additional curved cuts split formerly fused pieces and unlock new turns.', 'trifurcation cube plus'),
    ],
  },
  {
    id: 'other-shapes',
    title: 'Pyramids and polyhedra',
    description: 'Twisty tetrahedra, octahedra, and other solids.',
    puzzles: [
      entry('Clover Pyraminx', 'clover-pyraminx/', 'A rounded tetrahedron whose six petal cuts turn around a hidden cube core.', 'leaf tetrahedron', 'reuleaux tetrahedron'),
      entry('Circle Pyramorphix Plus', 'circle-pyramorphix-plus/', 'A rounded tetrahedron with circles and edges that lock and unlock turns as it moves.', 'circle pyramorphix +', 'bandaged tetrahedron'),
      entry('Pyraminx Duo', 'pyraminx-duo/', 'A small tetrahedron where a corner turn cycles the adjacent centers.', 'tetrahedron', 'duo'),
      entry('Pyraminx Duo Ultimate', 'pyraminx-duo-ultimate/', 'Marked centers add an orientation challenge. Includes II and III.', 'duo ultimate ii iii'),
      entry('Jing’s Pyraminx', 'jing-pyraminx/', 'A tetrahedron with both movable edges and face centers.', 'jing pyraminx', 'jings pyraminx', 'tetrahedron'),
      entry('Pyraminx Crystal', 'pyraminx-crystal/', 'Deep cuts on a dodecahedron move both corners and edges.', 'crystal minx', 'dodecahedron'),
      entry('Floppy Pyraminx Crystal', 'floppy-pyraminx-crystal/', 'Ten wedges in a flat pentagonal puzzle turn in half-caps.', 'floppy crystal pyraminx'),
      entry('Skewb Ultimate', 'skewb-ultimate/', 'Turn half a dodecahedron at a time and solve its two-way center orientations.', 'pyraminx ball', 'ultimate skewb', '12-sided skewb', 'dodecahedron'),
      entry('Skewb Diamond', 'skewb-diamond/', 'An octahedral Skewb relative with triangular faces.', 'diamond', 'octahedron'),
      entry('Master Skewb Diamond', 'master-skewb-diamond/', 'An octahedron with face and middle cuts, plus a hollow Void variant.', 'skewb diamond master', 'master skewb diamond void'),
      entry('Magic Octahedron', 'corner-turning-octahedron/', 'Six corner caps and six independent tips can turn.', 'corner-turning octahedron', 'cto', 'corner turning octa'),
      entry('Dogic', 'dogic/', 'A 20-faced puzzle with independently turning tips and caps.', 'icosahedron', '12 colors'),
      entry('Rediminx', 'rediminx/', 'A raised dodecahedron whose pieces turn around twenty vertices.', 'redi minx', 'corner turning dodecahedron'),
      entry('Rediminx Master', 'rediminx-master/', 'Twenty vertex axes with separate inner rings and outer caps.', 'master rediminx', 'redi minx master'),
      entry('Slice Kilominx', 'slice-kilominx/', 'Turn ten corners in the central sleeve while both outer caps stay fixed.', 'slice kilo minx'),
      entry('Kilohexaminx', 'kilohexaminx/', 'A gapped six-color cube changes shape through twelve oblique turns.', 'kilo hexaminx'),
      entry('Hexaminx', 'hexaminx/', 'A cube-shaped Megaminx with twelve oblique turns and a hollow Void mode.', 'hexa minx void'),
      entry('Hexaminx Master', 'hexaminx-master/', 'Twelve oblique axes each have an independent inner slice and outer cap.', 'master hexaminx'),
      entry('Pentultimate Master Fused', 'pentultimate-master-fused/', 'Three adjacent deep face turns work around one rigid fused body.', 'master fused pentultimate'),
    ],
  },
  {
    id: 'gears-circles',
    title: 'Gears and circles',
    description: 'Extra moving parts change what a turn does.',
    puzzles: [
      entry('Pentacle Cube', 'pentacle-cube/', 'Turn each star disc by 18 degrees and line up its slots to unlock a layer turn.', 'pentacle star', 'star disc', 'locking'),
      entry('Gear Shift', 'gear-shift/', 'Split the puzzle along an axis to turn either bank of gears.', 'oskar gear shift', 'gearshift', '2x2 gear'),
      entry('Crazy 3×3 (Center-Locking)', 'crazy-3x3-center-locking/', 'The six locked circles hold their orientation while the surrounding layers turn.', 'crazy 3x3x3', 'center-locking circles'),
      entry('Crazy 2×2 (000)', 'crazy-2x2/', 'Circle sectors can move independently of the outer pocket-cube corners.', 'crazy 2x2x2', 'circle cube 2x2', 'crazy 000', 'crazy 2x2 000'),
    ],
  },
  {
    id: 'extras',
    title: 'Extras',
    description: 'A higher-dimensional family and a novelty model.',
    puzzles: [
      entry('7D–10D Hypercubes', 'more-puzzles/high-cube.html?dimensions=7', 'Open the higher-dimensional viewer and switch dimensions in the simulator.', '7d', '8d', '9d', '10d', 'hypercube', 'higher dimensions'),
      entry('Horse Minx', 'horse/?puzzle=minx', 'A sliced horse model with Minx-style axes. Simulator only; no solver.', 'horse', 'novelty'),
    ],
  },
];

// Routing for individual puzzles remains unchanged. This set only identifies
// their parent tab, so all existing links, sizes and subvariants still work.
export const catalogPuzzlePaths = new Set(catalogSections.flatMap(({ puzzles }) =>
  puzzles.map(({ href }) => href.split('?')[0])));

const variants = new Set(['skewb', 'redi', 'dodecacopter', 'tuttminx', 'hypercube']);
export function morePuzzlesVariant(url) {
  const params = url.searchParams;
  if (!params.has('puzzle') && !params.has('layers')) return null;
  const id = params.get('puzzle');
  return variants.has(id) ? id : 'skewb';
}
