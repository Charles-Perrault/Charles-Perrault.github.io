import { catalogPuzzlePaths, morePuzzlesVariant } from './puzzle-catalog.mjs?v=wandering-main-1';

// One source of truth for the puzzle strip. Keep the static links as a
// no-script fallback and retain any per-page IDs or attributes on matching links.
const puzzles = [
  ['Cube','./'],
  ['Minx family','megaminx/'],
  ['Curvy Copter Plus','curvy-copter-plus/'],
  ['FTO','fto/'],
  ['Pyraminx','pyraminx/'],
  ['Square-1','square-1/'],
  ['Square-2','square-1/?square2'],
  ['Square-3','square-1/?square3'],
  ['Square-N','square-1/?order=4'],
  ['Skewb','more-puzzles/?puzzle=skewb'],
  ['Redi Cube','more-puzzles/?puzzle=redi'],
  ['Dodecacopter','more-puzzles/?puzzle=dodecacopter'],
  ['Tuttminx','more-puzzles/?puzzle=tuttminx'],
  ['Hypercubes','more-puzzles/?puzzle=hypercube'],
  ['Clock','clock/'],
  ['Gear Cube','gear-cube/'],
  ['Radiolarian III','radiolarian-3/'],
  ['Wandering Tuttminx','more-puzzles/?puzzle=wandering-tuttminx'],
  ['More Puzzles','more-puzzles/'],
];
const base = new URL('./', import.meta.url);

export function puzzleRoute(value, root = base) {
  const url = new URL(value, root);
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return null;
  const path = url.pathname.slice(root.pathname.length).replace(/index\.html$/, '');
  if (path === 'square-1/') {
    const order = Number(url.searchParams.get('order'));
    if (Number.isSafeInteger(order) && order > 0) {
      if (order > 3) return 'square-1/?order=4';
      return order === 1 ? path : path + '?square' + order;
    }
    return path + (url.searchParams.has('square3') ? '?square3' : url.searchParams.has('square2') ? '?square2' : '');
  }
  if (path === 'more-puzzles/high-cube.html') return 'more-puzzles/?puzzle=hypercube';
  if (path === 'more-puzzles/') {
    const puzzle = morePuzzlesVariant(url);
    return puzzle ? path + '?puzzle=' + puzzle : path;
  }
  return path || './';
}

export function normalizePuzzleLinks(row, locationUrl, root = base) {
  const doc = row.ownerDocument;
  const current = puzzleRoute(locationUrl, root);
  const inCatalog = catalogPuzzlePaths.has(current);
  const active = inCatalog ? 'more-puzzles/' : current;
  const known = new Set(puzzles.map(([, route]) => route));
  const existing = new Map();
  const rest = [];
  for (const link of row.children) {
    const route = link.tagName === 'A' ? puzzleRoute(link.href, root) : null;
    if (known.has(route)) {
      if (!existing.has(route) || link.hasAttribute('aria-current')) existing.set(route, link);
    } else if (!catalogPuzzlePaths.has(route)) rest.push(link);
  }
  const links = puzzles.map(([label, route]) => {
    const link = existing.get(route) ?? doc.createElement('a');
    if (!existing.has(route)) link.href = new URL(route, root).href;
    link.textContent = label;
    if (route.startsWith('more-puzzles/?puzzle=')) {
      link.dataset.variant = new URL(route, root).searchParams.get('puzzle');
    }
    if (route === 'more-puzzles/?puzzle=hypercube') link.dataset.hypercubes = '';
    if (route === 'more-puzzles/') link.dataset.puzzleCatalog = '';
    if (known.has(active)) {
      if (route === active) link.setAttribute('aria-current', inCatalog ? 'location' : 'page');
      else link.removeAttribute('aria-current');
    }
    return link;
  });
  if (known.has(active)) for (const link of rest) link.removeAttribute('aria-current');
  row.replaceChildren(...links, ...rest);
}

function initPuzzleSwitcher(document, location, raf, MutationObserver) {
  for (const row of document.querySelectorAll('.puzzle-switcher')) {
    if (row.hasAttribute('data-puzzle-split')) continue;
    normalizePuzzleLinks(row, location.href);
    const catalog = row.querySelector(':scope > [data-puzzle-catalog]');
    const first = row.firstElementChild;
    if (!catalog || !first || first === catalog) continue;
    const track = document.createElement('div');
    track.className = 'puzzle-switcher-track';
    for (const tab of [...row.children]) {
      if (tab !== first && tab !== catalog) track.append(tab);
    }
    row.replaceChildren(first, track, catalog);
    row.dataset.puzzleSplit = '';
  }
  for (const row of document.querySelectorAll('.puzzle-switcher')) {
    const hypercubes = row.querySelector('[data-hypercubes]');
    if (!hypercubes) continue;
    const current = new URL(location.href), first = new URL(hypercubes.href);
    const higher = new URL('high-cube.html', first);
    const highPage = current.pathname === higher.pathname;
    const on4D = current.pathname.replace(/index\.html$/, '') === first.pathname.replace(/index\.html$/, '')
      && current.searchParams.get('puzzle') === 'hypercube';
    if (!highPage && !on4D) continue;
    const requested = Number(current.searchParams.get('dimensions'));
    const selected = highPage ? (Number.isInteger(requested) && requested >= 5 && requested <= 10 ? requested : 5) : 4;
    hypercubes.setAttribute('aria-current', 'true');
    const dimensions = document.createElement('nav');
    dimensions.className = 'cube-display-bar hypercube-dimensions';
    dimensions.setAttribute('aria-label', 'Hypercube dimensions');
    for (let dimension = 4; dimension <= 10; dimension++) {
      const link = document.createElement('a');
      higher.searchParams.set('dimensions', dimension);
      link.href = dimension === 4 ? first.href : higher.href;
      link.textContent = dimension + 'D';
      if (dimension === selected) link.setAttribute('aria-current', 'page');
      dimensions.append(link);
    }
    const existingDimensions = row.nextElementSibling;
    if (existingDimensions?.classList.contains('hypercube-dimensions')) existingDimensions.replaceWith(dimensions);
    else row.after(dimensions);
  }

  for (const row of document.querySelectorAll('.puzzle-switcher, .cube-display-bar')) {
    if (row.hasAttribute('data-scroll-hooks')) continue;
    row.dataset.scrollHooks = '';
    const scroller = row.querySelector(':scope > .puzzle-switcher-track') ?? row;
    const reveal = (tab) => {
      if (!tab || !scroller.contains(tab)) return;
      const viewport = scroller.getBoundingClientRect(), box = tab.getBoundingClientRect();
      scroller.scrollLeft += Math.min(0, box.left - viewport.left - 2)
        || Math.max(0, box.right - viewport.right + 2);
    };
    const revealSelection = () => reveal(scroller.querySelector('[aria-current], [aria-pressed="true"]'));
    raf(revealSelection);
    new MutationObserver(revealSelection).observe(scroller, {
      subtree: true, attributes: true, attributeFilter: ['aria-current', 'aria-pressed'],
    });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(revealSelection).observe(scroller);
    scroller.addEventListener('focusin', event => reveal(event.target.closest('a,button')));
    scroller.addEventListener('wheel', event => {
      if (!event.deltaX && scroller.scrollWidth > scroller.clientWidth) {
        const before = scroller.scrollLeft;
        scroller.scrollLeft += event.deltaY;
        if (scroller.scrollLeft !== before) event.preventDefault();
      }
    }, { passive: false });
  }
  const header = document.querySelector('main > header');
  if (header && !header.querySelector('.playground-vr')) {
    const vr = document.createElement('a');
    vr.className = 'playground-vr';
    vr.href = '/cube-lab/vr/';
    vr.target = '_top';
    vr.textContent = 'Enter VR';
    header.append(vr);
  }
  if (header && !header.querySelector('.playground-home')) {
    const home = document.createElement('a');
    home.className = 'playground-home';
    home.href = '/';
    home.target = '_top';
    home.textContent = 'Main site';
    header.append(home);
  }
}

if (typeof document !== 'undefined') {
  initPuzzleSwitcher(document, location, requestAnimationFrame, MutationObserver);
}
