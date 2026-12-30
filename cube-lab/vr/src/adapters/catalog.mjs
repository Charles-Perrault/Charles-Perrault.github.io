import { createCubeAdapter } from './cube-adapter.mjs';
import { createPyraminxAdapter } from './pyraminx-adapter.mjs';
import { createFtoAdapter } from './fto-adapter.mjs';
import { createSpatialAdapter } from './spatial-adapter.mjs';
import { createDynamicAdapter, getAllDynamicRoutes } from './dynamic-adapter.mjs';

export const CORE_PUZZLES = [
  {
    id: 'cube-3x3',
    title: '3×3×3 Rubik’s Cube',
    family: 'Core · Cubic (NxNxN)',
    scopeMode: 'core-cubic',
    solverSupported: true,
    create: async () => createCubeAdapter(3),
  },
  {
    id: 'cube-2x2',
    title: '2×2×2 Pocket Cube',
    family: 'Core · Cubic (NxNxN)',
    scopeMode: 'core-cubic',
    solverSupported: true,
    create: async () => createCubeAdapter(2),
  },
  {
    id: 'cube-4x4',
    title: '4×4×4 Rubik’s Revenge',
    family: 'Core · Cubic (NxNxN)',
    scopeMode: 'core-cubic',
    solverSupported: true,
    create: async () => createCubeAdapter(4),
  },
  {
    id: 'pyraminx-3',
    title: 'Pyraminx',
    family: 'Core · Tetrahedral',
    scopeMode: 'core-tetrahedral',
    solverSupported: true,
    create: async () => createPyraminxAdapter(3),
  },
  {
    id: 'fto-3',
    title: 'Face-Turning Octahedron (FTO)',
    family: 'Core · Octahedral',
    scopeMode: 'core-octahedral',
    solverSupported: true,
    create: async () => createFtoAdapter(3),
  },
  {
    id: 'skewb',
    title: 'Skewb',
    family: 'Core · Corner-Turning',
    scopeMode: 'core-spatial',
    solverSupported: true,
    create: async () => createSpatialAdapter('skewb', 2),
  },
  {
    id: 'redi-cube',
    title: 'Redi Cube',
    family: 'Core · Corner-Turning',
    scopeMode: 'core-spatial',
    solverSupported: true,
    create: async () => createSpatialAdapter('redi', 3),
  },
];

// 5 newly mapped genuine legacy spatial routes from RC72 (ord:5 reconciliation)
export const MAPPED_LEGACY_PUZZLES = [
  {
    id: 'dodecacopter',
    title: 'Dodecacopter',
    family: 'Legacy Mapped · Spatial Polyhedra',
    scopeMode: 'legacy-spatial-sim',
    solverSupported: false,
    legacyHref: 'more-puzzles/?puzzle=dodecacopter',
    create: async () => createSpatialAdapter('dodecacopter', 3, { id: 'dodecacopter', title: 'Dodecacopter', family: 'Legacy Mapped · Spatial Polyhedra' }),
  },
  {
    id: 'tuttminx',
    title: 'Tuttminx',
    family: 'Legacy Mapped · Spatial Polyhedra',
    scopeMode: 'legacy-spatial-sim',
    solverSupported: false,
    legacyHref: 'more-puzzles/?puzzle=tuttminx',
    create: async () => createSpatialAdapter('tuttminx', 2, { id: 'tuttminx', title: 'Tuttminx', family: 'Legacy Mapped · Spatial Polyhedra' }),
  },
  {
    id: 'wandering-tuttminx',
    title: 'Wandering Tuttminx',
    family: 'Legacy Mapped · Spatial Polyhedra',
    scopeMode: 'legacy-spatial-sim',
    solverSupported: false,
    legacyHref: 'more-puzzles/?puzzle=wandering-tuttminx',
    create: async () => createSpatialAdapter('wandering-tuttminx', 2, { id: 'wandering-tuttminx', title: 'Wandering Tuttminx', family: 'Legacy Mapped · Spatial Polyhedra' }),
  },
  {
    id: 'skewb-master',
    title: 'DaYan Master F-Skewb',
    family: 'Legacy Mapped · Spatial Polyhedra',
    scopeMode: 'legacy-spatial-sim',
    solverSupported: false,
    legacyHref: 'more-puzzles/?puzzle=skewb&layers=3',
    create: async () => createSpatialAdapter('skewb', 3, { id: 'skewb-master', title: 'DaYan Master F-Skewb', family: 'Legacy Mapped · Spatial Polyhedra' }),
  },
  {
    id: 'skewb-professor',
    title: 'DaYan Professor Skewb (7×7)',
    family: 'Legacy Mapped · Spatial Polyhedra',
    scopeMode: 'legacy-spatial-sim',
    solverSupported: false,
    legacyHref: 'more-puzzles/?puzzle=skewb&layers=7',
    create: async () => createSpatialAdapter('skewb', 7, { id: 'skewb-professor', title: 'DaYan Professor Skewb (7×7)', family: 'Legacy Mapped · Spatial Polyhedra' }),
  },
];

export function getFullCatalog() {
  const dynamicRoutes = getAllDynamicRoutes().map((r) => ({
    id: r.id,
    title: r.title,
    family: r.family,
    section: r.section,
    scopeMode: r.scopeMode,
    solverSupported: r.solverSupported,
    wave: r.wave,
    create: () => createDynamicAdapter(r.id),
  }));
  const liveDynamicSolverCount = dynamicRoutes.filter((r) => r.solverSupported).length;
  const items = [...CORE_PUZZLES, ...MAPPED_LEGACY_PUZZLES, ...dynamicRoutes];
  const solverBackedCount = CORE_PUZZLES.length + liveDynamicSolverCount;
  const simulatorOnlyCount = items.length - solverBackedCount;
  return {
    totalCount: items.length,
    coreCount: CORE_PUZZLES.length,
    mappedLegacyCount: MAPPED_LEGACY_PUZZLES.length,
    liveDynamicSolverCount,
    solverBackedCount,
    simulatorOnlyCount,
    pendingPrivateRc74Count: 670,
    items,
  };
}
