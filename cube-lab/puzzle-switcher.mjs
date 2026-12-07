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
  row.after(dimensions);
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
  requestAnimationFrame(revealSelection);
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
