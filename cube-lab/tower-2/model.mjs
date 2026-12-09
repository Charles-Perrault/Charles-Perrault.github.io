import { Batch2Puzzle } from '../static-variants/shape-frame-engine.mjs';

export const ARCHIVE = { sha256: 'c78c45cd547e7339d73d19fb3ab31f9a0d30404de8a06efd232a411a39b06fb3' };
export const TOWER2_COLORS = ['#C80000', '#FF800A', '#0000C8', '#009600', '#FFFF00', '#FFFFFF'];
export const TOWER2 = {
  id: 'tower-2', name: 'Tower 2',
  source: {
    path: 'Puzzles/Other cubes/Square-1/Tower 2.xml', index: 1934,
    sha256: '1993f88724b7f9e739defb60a42129fd83ec700b1080170a08700564507a8004',
  },
  body: { kind: 'box', wx: .4, wy: .4, wz: .6, colors: TOWER2_COLORS },
  axes: [
    { normal: [0, 0, 1], planes: [-.2, .2], turning: [Math.PI / 4] },
    ...[[0, 1, 0], [1, 1, 0], [1, 0, 0], [1, -1, 0]].map(normal => ({ normal, planes: [0], turning: [Math.PI] })),
  ],
};
export class Tower2Puzzle extends Batch2Puzzle {
  constructor() { super(TOWER2); }
}
