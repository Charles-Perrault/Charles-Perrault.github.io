// Lightweight progressive catalog: ZERO heavy static imports at boot.
// Initial boot exposes 7 core + 5 mapped legacy spatial puzzles immediately (<150 KB total),
// and lazily indexes all 9,031 RC72 dynamic routes on demand.

export const CORE_PUZZLES = [
  {
    id: 'cube-3x3',
    title: '3×3×3 Rubik’s Cube',
    family: 'Core · Cubic (NxNxN)',
    scopeMode: 'core-cubic',
    solverSupported: true,
    create: async () => (await import('./cube-adapter.mjs')).createCubeAdapter(3),
  },
  {
    id: 'cube-2x2',
    title: '2×2×2 Pocket Cube',
    family: 'Core · Cubic (NxNxN)',
    scopeMode: 'core-cubic',
    solverSupported: true,
    create: async () => (await import('./cube-adapter.mjs')).createCubeAdapter(2),
  },
  {
    id: 'cube-4x4',
    title: '4×4×4 Rubik’s Revenge',
    family: 'Core · Cubic (NxNxN)',
    scopeMode: 'core-cubic',
    solverSupported: true,
    create: async () => (await import('./cube-adapter.mjs')).createCubeAdapter(4),
  },
  {
    id: 'pyraminx-3',
    title: 'Pyraminx',
    family: 'Core · Tetrahedral',
    scopeMode: 'core-tetrahedral',
    solverSupported: true,
    create: async () => (await import('./pyraminx-adapter.mjs')).createPyraminxAdapter(3),
  },
  {
    id: 'fto-3',
    title: 'Face-Turning Octahedron (FTO)',
    family: 'Core · Octahedral',
    scopeMode: 'core-octahedral',
    solverSupported: true,
    create: async () => (await import('./fto-adapter.mjs')).createFtoAdapter(3),
  },
  {
    id: 'skewb',
    title: 'Skewb',
    family: 'Core · Corner-Turning',
    scopeMode: 'core-spatial',
    solverSupported: true,
    create: async () => (await import('./spatial-adapter.mjs')).createSpatialAdapter('skewb', 2),
  },
  {
    id: 'redi-cube',
    title: 'Redi Cube',
    family: 'Core · Corner-Turning',
    scopeMode: 'core-spatial',
    solverSupported: true,
    create: async () => (await import('./spatial-adapter.mjs')).createSpatialAdapter('redi', 3),
  },
];

export const MAPPED_LEGACY_PUZZLES = [
  {
    id: 'dodecacopter',
    title: 'Dodecacopter',
    family: 'Legacy Mapped · Spatial Polyhedra',
    scopeMode: 'legacy-spatial-sim',
    solverSupported: false,
    legacyHref: 'more-puzzles/?puzzle=dodecacopter',
    create: async () => (await import('./spatial-adapter.mjs')).createSpatialAdapter('dodecacopter', 3, { id: 'dodecacopter', title: 'Dodecacopter', family: 'Legacy Mapped · Spatial Polyhedra' }),
  },
  {
    id: 'tuttminx',
    title: 'Tuttminx',
    family: 'Legacy Mapped · Spatial Polyhedra',
    scopeMode: 'legacy-spatial-sim',
    solverSupported: false,
    legacyHref: 'more-puzzles/?puzzle=tuttminx',
    create: async () => (await import('./spatial-adapter.mjs')).createSpatialAdapter('tuttminx', 2, { id: 'tuttminx', title: 'Tuttminx', family: 'Legacy Mapped · Spatial Polyhedra' }),
  },
  {
    id: 'wandering-tuttminx',
    title: 'Wandering Tuttminx',
    family: 'Legacy Mapped · Spatial Polyhedra',
    scopeMode: 'legacy-spatial-sim',
    solverSupported: false,
    legacyHref: 'more-puzzles/?puzzle=wandering-tuttminx',
    create: async () => (await import('./spatial-adapter.mjs')).createSpatialAdapter('wandering-tuttminx', 2, { id: 'wandering-tuttminx', title: 'Wandering Tuttminx', family: 'Legacy Mapped · Spatial Polyhedra' }),
  },
  {
    id: 'skewb-master',
    title: 'DaYan Master F-Skewb',
    family: 'Legacy Mapped · Spatial Polyhedra',
    scopeMode: 'legacy-spatial-sim',
    solverSupported: false,
    legacyHref: 'more-puzzles/?puzzle=skewb&layers=3',
    create: async () => (await import('./spatial-adapter.mjs')).createSpatialAdapter('skewb', 3, { id: 'skewb-master', title: 'DaYan Master F-Skewb', family: 'Legacy Mapped · Spatial Polyhedra' }),
  },
  {
    id: 'skewb-professor',
    title: 'DaYan Professor Skewb (7×7)',
    family: 'Legacy Mapped · Spatial Polyhedra',
    scopeMode: 'legacy-spatial-sim',
    solverSupported: false,
    legacyHref: 'more-puzzles/?puzzle=skewb&layers=7',
    create: async () => (await import('./spatial-adapter.mjs')).createSpatialAdapter('skewb', 7, { id: 'skewb-professor', title: 'DaYan Professor Skewb (7×7)', family: 'Legacy Mapped · Spatial Polyhedra' }),
  },
];

export function getInitialCatalog() {
  const items = [...CORE_PUZZLES, ...MAPPED_LEGACY_PUZZLES];
  return {
    dynamicLoaded: false,
    totalCount: items.length,
    coreCount: CORE_PUZZLES.length,
    mappedLegacyCount: MAPPED_LEGACY_PUZZLES.length,
    liveDynamicSolverCount: 0,
    solverBackedCount: CORE_PUZZLES.length,
    simulatorOnlyCount: MAPPED_LEGACY_PUZZLES.length,
    pendingPrivateRc74Count: 670,
    items,
  };
}

let _fullCatalogPromise = null;
export async function loadFullCatalog(onProgress = () => {}) {
  if (!_fullCatalogPromise) {
    _fullCatalogPromise = (async () => {
      onProgress('Loading RC72 dynamic catalog index…');
      const dyn = await import('./dynamic-adapter.mjs');
      const dynamicRoutes = (await dyn.ensureDynamicRoutes(onProgress)).map((r) => ({
        id: r.id,
        title: r.title,
        family: r.family,
        section: r.section,
        scopeMode: r.scopeMode,
        solverSupported: r.solverSupported,
        wave: r.wave,
        create: () => dyn.createDynamicAdapter(r.id),
      }));
      const liveDynamicSolverCount = dynamicRoutes.filter((r) => r.solverSupported).length;
      const items = [...CORE_PUZZLES, ...MAPPED_LEGACY_PUZZLES, ...dynamicRoutes];
      const solverBackedCount = CORE_PUZZLES.length + liveDynamicSolverCount;
      const simulatorOnlyCount = items.length - solverBackedCount;
      return {
        dynamicLoaded: true,
        totalCount: items.length,
        coreCount: CORE_PUZZLES.length,
        mappedLegacyCount: MAPPED_LEGACY_PUZZLES.length,
        liveDynamicSolverCount,
        solverBackedCount,
        simulatorOnlyCount,
        pendingPrivateRc74Count: 670,
        items,
      };
    })().catch((err) => {
      _fullCatalogPromise = null;
      throw err;
    });
  }
  return _fullCatalogPromise;
}
