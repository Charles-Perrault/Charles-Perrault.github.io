const stage = document.querySelector('main');
const controls = stage?.querySelector('.controls');

if (controls && !stage.classList.contains('workbench')) {
  stage.classList.add('lab-puzzle');

  const header = stage.querySelector('header');
  if (header) {
    let brand = Array.from(header.querySelectorAll('a')).find(link =>
      /Cube Lab/.test(link.textContent));
    if (!brand) {
      brand = document.createElement('a');
      brand.href = '../';
      header.prepend(brand);
    }
    brand.classList.add('lab-brand');
    brand.textContent = 'Cube Lab';
    const title = header.querySelector('h1, span');
    title?.classList.add('lab-puzzle-name');
  }

  const view = stage.querySelector('#reset-view, #view');
  if (view?.tagName === 'BUTTON') {
    view.classList.add('reset-view');
    if (controls.contains(view)) controls.before(view);
  }

  const status = controls.querySelector(':scope > [role="status"]');
  if (status && !stage.querySelector('.status')) {
    status.classList.add('status');
    controls.after(status);
  }

  const setup = controls.querySelector(':scope > .setup-dock') ?? document.createElement('div');
  setup.classList.add('lab-setup');
  if (!setup.parentElement) {
    const elements = controls.querySelectorAll([
      '#resize', '#dimensions', '.presets', '.speed-row', '.layer-size', '#order-note',
      'label:has(> #size)', 'label:has(> #mode)', 'label[for="size"]',
      '#size:not(form #size, label #size)', '#skewb-control', 'label[for="view-mode"]', '#view-mode',
    ].join(','));
    for (const node of elements) {
      if (!setup.contains(node) && !node.parentElement.closest('form, .speed-row')) setup.append(node);
    }
  }

  const instant = Array.from(controls.querySelectorAll('button')).find(button =>
    button.textContent.trim() === 'Instant scramble');
  (instant ?? controls.querySelector('#scramble'))?.classList.add('lab-primary');

  const actions = document.createElement('div');
  actions.className = 'lab-actions';
  for (const node of [...controls.children]) if (node !== setup) actions.append(node);
  controls.replaceChildren(...(setup.childElementCount ? [setup] : []), actions);

  const refresh = () => window.dispatchEvent(new Event('resize'));
  requestAnimationFrame(refresh);
}
