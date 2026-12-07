// One source of truth for the puzzle strip. Keep the static links as a
// no-script fallback and retain any per-page IDs or attributes on matching links.
const puzzles = [
  ['Cube','./'],
  ['Minx family','megaminx/'],
  ['Curvy Copter Plus','curvy-copter-plus/'],
  ['Curvy Copter','curvy-copter/'],
  ['4-Leaf Clover Cube','clover-cube/'],
  ['FTO','fto/'],
  ['Magic Octahedron','corner-turning-octahedron/'],
  ['Pyraminx','pyraminx/'],
  ['Pyraminx Duo','pyraminx-duo/'],
  ['Jing Pyraminx','jing-pyraminx/'],
  ['Pyraminx Crystal','pyraminx-crystal/'],
  ['Square-1','square-1/'],
  ['Square-2','square-1/?square2'],
  ['Square-3','square-1/?square3'],
  ['Square-N','square-1/?order=4'],
  ['Skewb','more-puzzles/?puzzle=skewb'],
  ['Ivy Cube','ivy-cube/'],
  ['Rex Cube','rex-cube/'],
  ['Master Skewb','master-skewb/'],
  ['Skewb Diamond','skewb-diamond/'],
  ['Redi Cube','more-puzzles/?puzzle=redi'],
  ['Dodecacopter','more-puzzles/?puzzle=dodecacopter'],
  ['Tuttminx','more-puzzles/?puzzle=tuttminx'],
  ['Hypercubes','more-puzzles/?puzzle=hypercube'],
  ['Clock','clock/'],
  ['Dino Cube','dino-cube/'],
  ['Helicopter Cube','helicopter-cube/'],
  ['Bandaged 3','bandaged-3/'],
  ['Floppy Cube','floppy-cube/'],
  ['BiCube','bicube/'],
  ['Mixup Cube','mixup-cube/'],
  ['Void Cube','void-cube/'],
  ['Gear Cube','gear-cube/'],
  ['Gear Shift','gear-shift/'],
  ['Crazy 2×2 000','crazy-2x2/'],
  ['Fused 2×2×2','fused-2x2/'],
  ['Dogic','dogic/'],
  ['Radiolarian III','radiolarian-3/'],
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
    const puzzle = url.searchParams.get('puzzle');
    return path + '?puzzle=' + (['skewb', 'redi', 'dodecacopter', 'tuttminx', 'hypercube'].includes(puzzle) ? puzzle : 'skewb');
  }
  return path || './';
}

export function normalizePuzzleLinks(row, locationUrl, root = base) {
  const doc = row.ownerDocument;
  const current = puzzleRoute(locationUrl, root);
  const known = new Set(puzzles.map(([, route]) => route));
  const existing = new Map();
  const rest = [];
  for (const link of row.children) {
    const route = link.tagName === 'A' ? puzzleRoute(link.href, root) : null;
    if (known.has(route)) {
      if (!existing.has(route) || link.hasAttribute('aria-current')) existing.set(route, link);
    } else rest.push(link);
  }
  const links = puzzles.map(([label, route]) => {
    const link = existing.get(route) ?? doc.createElement('a');
    if (!existing.has(route)) link.href = new URL(route, root).href;
    link.textContent = label;
    if (route.startsWith('more-puzzles/?puzzle=')) {
      link.dataset.variant = new URL(route, root).searchParams.get('puzzle');
    }
    if (route === 'more-puzzles/?puzzle=hypercube') link.dataset.hypercubes = '';
    if (known.has(current)) {
      if (route === current) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    return link;
  });
  if (known.has(current)) for (const link of rest) link.removeAttribute('aria-current');
  row.replaceChildren(...links, ...rest);
}

function initPuzzleSwitcher(document, location, raf, MutationObserver) {
  for (const row of document.querySelectorAll('.puzzle-switcher')) {
    normalizePuzzleLinks(row, location.href);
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
    const revealSelection = () => {
      const selected = row.querySelector('[aria-current], [aria-pressed="true"]');
      if (!selected || selected === row.firstElementChild) return;
      const viewport = row.getBoundingClientRect(), tab = selected.getBoundingClientRect();
      const pinned = row.classList.contains('puzzle-switcher') ? row.firstElementChild.offsetWidth : 0;
      row.scrollLeft += Math.min(0, tab.left - viewport.left - pinned - 2)
        || Math.max(0, tab.right - viewport.right + 2);
    };
    raf(revealSelection);
    new MutationObserver(revealSelection).observe(row, {
      subtree: true, attributes: true, attributeFilter: ['aria-current', 'aria-pressed'],
    });
    row.addEventListener('wheel', event => {
      if (!event.deltaX && row.scrollWidth > row.clientWidth) {
        row.scrollLeft += event.deltaY;
        event.preventDefault();
      }
    }, { passive: false });
  }
  const header = document.querySelector('main > header');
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
