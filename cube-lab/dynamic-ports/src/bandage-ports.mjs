// Fixed-bandage cube geometry from verified rigid cuboid extents.
// Entries: pCubes source ID, route, title, and [width,height,depth,x,y,z] block data.
const fixtures = [
  [86,"2-3-4-cube","2-3-4 Cube",[[1,3,1,0,0,2],[1,1,2,0,0,0],[1,2,2,0,1,0]]],
  [95,"36-cube","36 Cube",[[2,1,1,0,0,2],[2,1,1,0,1,2],[2,1,1,0,2,2],[2,1,1,1,0,0],[2,1,1,1,1,0],[2,1,1,1,2,0]]],
  [110,"bandaged-bridge","Bandaged Bridge",[[1,3,1,1,0,0],[1,1,2,0,0,0],[1,1,2,0,2,0]]],
  [116,"bandaged-roux-cube","Bandaged Roux Cube",[[2,3,1,1,0,0],[2,3,1,1,0,2],[1,1,2,0,1,1]]],
  [119,"beginner-y-cube","Beginner Y-Cube",[[1,2,1,0,1,2],[1,2,1,1,0,2],[1,2,1,2,1,2]]],
  [120,"bell-cube","Bell Cube",[[1,1,3,2,2,0],[2,2,1,0,0,1]]],
  [133,"brickwork-screw","Brickwork Screw",[[2,1,1,0,0,2],[2,1,1,0,1,2],[2,1,1,0,0,0],[2,1,1,0,1,0],[2,1,1,1,0,1],[1,2,1,2,0,0],[1,2,1,0,0,1],[1,2,1,2,0,2],[2,1,1,0,2,0],[2,1,1,1,2,2]]],
  [134,"briquette-cube","Briquette Cube",[[2,1,2,0,0,0],[1,2,2,2,1,0],[2,2,1,0,1,0],[2,2,1,0,1,1]]],
  [135,"c-block-cube","C-Block Cube",[[1,3,2,1,0,0]]],
  [162,"diascostas-lioh-cube","Diascosta's Lioh Cube",[[1,1,2,0,0,0],[1,1,2,0,2,0],[3,1,1,0,1,2],[1,2,1,2,0,0]]],
  [169,"elevator","Elevator",[[1,3,1,1,0,0],[1,2,1,0,1,0],[1,2,1,2,0,0],[1,1,2,0,0,0],[1,1,2,2,2,0]]],
  [171,"equator-bandaged-cube","Equator Bandaged Cube",[[1,1,3,0,0,0],[1,1,3,2,0,0],[1,1,3,0,2,0],[1,1,3,2,2,0]]],
  [173,"expert-y-cube","Expert Y-Cube",[[1,2,1,0,1,2],[1,2,1,2,1,2],[1,2,3,1,0,0]]],
  [186,"gift-cube","Gift Cube",[[1,3,1,0,0,1],[1,3,1,2,0,1],[1,2,1,1,1,0],[1,2,1,1,1,2],[1,1,2,1,0,0]]],
  [187,"grandstand-cube","Grandstand Cube",[[2,3,1,0,0,0],[1,3,1,0,0,1]]],
  [190,"hinge-cube","Hinge Cube",[[1,3,1,0,0,2],[1,1,3,2,0,0],[1,1,3,2,1,0],[1,1,2,1,0,0],[1,2,1,1,1,2],[2,1,1,0,2,0]]],
  [193,"ili-cube","ILi Cube",[[1,2,1,0,1,0],[1,2,1,0,1,1],[1,2,1,2,1,0],[1,2,1,2,1,1],[1,1,2,0,0,1],[1,1,2,2,0,1]]],
  [197,"kss-castle-cube","KS's Castle Cube",[[1,1,3,0,0,0],[1,1,3,2,2,0],[1,1,2,1,0,0],[1,1,2,2,0,0],[1,1,2,2,1,0]]],
  [198,"long-edge-cube","Long Edge Cube",[[1,3,1,0,0,0],[1,3,1,2,0,0]]],
  [222,"rayray-2561s-bandaged-cube","Rayray_2561's Bandaged Cube",[[2,2,1,1,0,2],[3,1,2,0,1,0]]],
  [245,"spiral-base-cube","Spiral Base Cube",[[1,2,1,0,1,0],[1,2,1,0,0,2],[1,1,2,0,0,0]]],
  [248,"spiral-3-cube","Spiral-3 Cube",[[1,2,1,0,0,2],[1,2,1,1,1,2],[1,2,1,2,1,2],[1,2,1,2,0,1],[1,2,1,2,1,0],[2,1,1,1,0,2],[2,1,1,0,2,0],[2,1,1,1,2,1],[1,1,2,0,2,1]]],
  [259,"t-plate-cube","T-Plate Cube",[[1,3,2,0,0,0],[1,3,1,0,0,2],[2,1,1,1,1,2]]],
  [272,"z-cube-type-c","Z-Cube Type C",[[1,2,2,2,1,1],[2,1,2,0,0,1],[2,2,1,0,1,0]]],
];
const grid = [0, 1, 2];
const coordinates = grid.flatMap(x => grid.flatMap(y => grid.map(z => [x, y, z])));
const normal = (axis, sign = 1) => grid.map(i => i === axis ? sign : 0);
const palette = ['#c80000', '#ff800a', '#0000c8', '#009600', '#ffff00', '#ffffff'];

function cuboid(id, size, origin) {
  const bounds = grid.map(i => [origin[i] / 3 - .5, (origin[i] + size[i]) / 3 - .5]);
  const vertices = bounds[0].flatMap(x => bounds[1].flatMap(y => bounds[2].map(z => [x, y, z])));
  const faces = grid.flatMap(axis => [0, 1].map(side => {
    const b = (axis + 1) % 3, c = (axis + 2) % 3;
    const polygon = [[0,0], [1,0], [1,1], [0,1]].map(([i, j]) => {
      const v = [];
      v[axis] = bounds[axis][side]; v[b] = bounds[b][i]; v[c] = bounds[c][j];
      return v;
    });
    if (!side) polygon.reverse();
    const outer = side ? origin[axis] + size[axis] === 3 : origin[axis] === 0;
    return { polygon, normal: normal(axis, side ? 1 : -1), color: outer ? 2 * axis + side : -1 };
  }));
  return { id, vertices, faces };
}

export const bandageCatalog = fixtures.map(([, slug, name]) => ['bandaged-' + slug, name]);

export function bandagePorts() {
  return fixtures.map(([sourceId, slug, name, blocks]) => {
    const id = 'bandaged-' + slug, family = 'Bandaged 3×3';
    const covered = v => blocks.some(block => grid.every(i => v[i] >= block[i + 3] && v[i] < block[i + 3] + block[i]));
    const items = [
      ...blocks,
      ...coordinates.filter(p => p.some(v => v !== 1) && !covered(p)).map(p => [1, 1, 1, ...p]),
    ];
    const axes = grid.map(i => ({ normal: normal(i), planeDistances: [-1/6, 1/6], turningAngle: Math.PI / 2 }));
    const parts = items.map((v, i) => cuboid(i, v.slice(0, 3), v.slice(3)));
    return { id, name, family, sourceId, spec: { id, name, family, palette, axes, parts } };
  });
}
