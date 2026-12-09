// Align two imported polyhedron templates with the Playground, without touching
// their renderers, controls' IDs or event handlers.
const stage = document.querySelector('.imported-playground');
const viewport = stage?.matches('.layout') ? stage.querySelector('main') : stage;
const controls = stage?.querySelector('.controls, .sidebar');
const title = viewport?.querySelector('#puzzle-title');
if (viewport && title && controls) {
  const header = viewport.querySelector('.topbar') ?? document.createElement('header');
  const brand = header.querySelector('.brand-link') ?? document.createElement('a');
  const cube = new URL('../', import.meta.url);
  brand.href = cube.href;
  brand.textContent = 'Cube Playground';
  brand.classList.add('lab-brand');
  title.classList.add('lab-puzzle-name');
  if (!header.isConnected) {
    header.className = 'topbar';
    header.append(brand, title);
    viewport.prepend(header);
    const oldHeader = viewport.querySelector('.hud-card:not(.hud-stats), .title-card');
    // Keep live geometry/source text visible without letting it cover the puzzle.
    if (oldHeader) {
      const detail = controls.querySelector(':scope > section');
      if (detail) for (const label of oldHeader.querySelectorAll('#puzzle-meta, #geometry-info')) detail.append(label);
      oldHeader.remove();
    }
  } else {
    header.insertBefore(title, brand.nextElementSibling);
  }
  const navigation = document.createElement('nav');
  navigation.className = 'puzzle-switcher';
  navigation.setAttribute('aria-label', 'Puzzles');
  if (viewport === stage) header.after(navigation);
  else stage.prepend(navigation);
  const resetView = stage.querySelector('#btn-view, #reset-view, #view');
  if (resetView?.tagName === 'BUTTON') {
    resetView.classList.add('reset-view');
    controls.before(resetView);
  }
  await import('../puzzle-switcher.mjs?v=117');
}
