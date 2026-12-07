import { bindPlaybackControls } from './playback-controls.mjs';
const stage = document.querySelector('main');
const controls = stage?.querySelector('.controls');

if (controls && !stage.classList.contains('workbench')) {
  stage.classList.add('lab-puzzle');

  const header = stage.querySelector('header');
  if (header) {
    let brand = Array.from(header.querySelectorAll('a')).find(link =>
      /Cube Lab|Cube Playground/.test(link.textContent));
    if (!brand) {
      brand = document.createElement('a');
      brand.href = '../';
      header.prepend(brand);
    }
    brand.classList.add('lab-brand');
    brand.textContent = 'Cube Playground';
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
      'label:has(> #size)', 'label:has(> #mode)', 'label[for="size"]', 'label:has(> #speed)',
      '#size:not(form #size, label #size)', '#skewb-control', 'label[for="view-mode"]', '#view-mode',
    ].join(','));
    for (const node of elements) {
      if (!setup.contains(node) && !node.parentElement.closest('form, .speed-row')) setup.append(node);
    }
  }

  const actions = document.createElement('div');
  actions.className = 'lab-actions';
  for (const node of [...controls.children]) if (node !== setup) actions.append(node);
  controls.replaceChildren(...(setup.childElementCount ? [setup] : []), actions);

  const refresh = () => window.dispatchEvent(new Event('resize'));
  requestAnimationFrame(refresh);

  const counter = document.createElement('div');
  counter.className = 'playground-move-count';
  counter.append('Moves ');
  const value = counter.appendChild(document.createElement('strong'));
  let moves = 0;
  value.textContent = '0';
  stage.append(counter);
  window.addEventListener('playground-move-count', ({ detail }) => {
    moves = (detail.reset ? 0 : moves) + detail.delta;
    value.textContent = moves.toLocaleString();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const scope = stage?.querySelector('.lab-actions, .action-dock');
  if (!scope) return;
  const buttons = [...scope.querySelectorAll('button')];
  const named = label => buttons.find(button => button.textContent.trim().toLowerCase() === label);
  const instant = named('instant scramble');
  const scramble = named('scramble') ?? buttons.find(button => button.id === 'scramble' && button !== instant);
  const reset = scope.querySelector('#reset, #reset-cube');
  const undo = scope.querySelector('#reverse-scramble, #undo-scramble');
  const speed = stage.querySelector('#speed, #turn-speed');
  const solve = buttons.filter(button => button.id.startsWith('solve') && button.id !== 'solve-stop');
  if (reset) reset.textContent = 'Reset';
  const layout = document.createElement('div');
  layout.className = 'playground-controls';
  const count = scope.querySelector('#scramble-count')?.parentElement;
  if (count) layout.append(count);
  if (instant) {
    instant.classList.add('lab-primary');
    layout.append(instant);
  }
  if (scramble) {
    scramble.textContent = 'Scramble';
    const row = document.createElement('div');
    row.className = 'playground-row';
    row.append(scramble);
    if (reset) row.append(reset);
    layout.append(row);
    const existingLight = scope.querySelector('#light-scramble-form');
    const light = existingLight ?? document.createElement('div');
    if (!existingLight) {
      light.className = 'playground-row';
      light.innerHTML = '<button type="button" id="light-scramble">Light scramble</button><input id="light-scramble-count" type="number" min="1" max="100000" value="10" aria-label="Light scramble length">';
      light.firstElementChild.onclick = () => {
        const field = light.lastElementChild;
        if (!field.reportValidity()) return;
        scramble.dataset.length = field.value;
        try { scramble.click(); } finally { delete scramble.dataset.length; }
      };
      const syncLight = () => { light.firstElementChild.disabled = scramble.disabled; };
      new MutationObserver(syncLight).observe(scramble, {attributeFilter: ['disabled']});
      syncLight();
    }
    layout.append(light);
  } else if (reset) layout.append(reset);
  const group = scope.querySelector('.center-buttons');
  const advanced = group?.closest('details');
  layout.append(...(advanced ? [...solve.filter(button => !group.contains(button)), advanced]
    : group ? [group, ...solve.filter(button => !group.contains(button))] : solve));
  const endSearch = scope.querySelector('#end-search');
  if (endSearch) layout.append(endSearch);
  if (undo) layout.append(undo);
  const stop = scope.querySelector('#stop, #stop-turns');
  const pause = scope.querySelector('#pause, #playback-toggle');
  if (stop || pause) {
    const row = document.createElement('div');
    row.className = 'playground-row';
    row.append(...[stop, pause].filter(Boolean));
    layout.append(row);
  }
  const existingPlayback = scope.querySelector('.playground-rate');
  const playback = existingPlayback ?? document.createElement('label');
  if (!existingPlayback) {
    playback.className = 'playground-rate';
    playback.innerHTML = '<span>Playback speed</span><output>Turn speed</output><input type="range" min="-5000" max="5000" step="1" value="0" aria-label="Signed playback speed">';
  }
  const slider = playback.querySelector('input');
  const output = playback.querySelector('output, #playback-speed-rate');
  bindPlaybackControls(speed, slider, output, rate =>
    window.dispatchEvent(new CustomEvent('playback-rate', { detail: rate })));
  layout.append(playback);
  for (const row of scope.querySelectorAll('.row, .button-row')) {
    if (!row.children.length) row.hidden = true;
  }
  scope.prepend(layout);
  if (stage.classList.contains('workbench')) {
    scope.querySelector('.scramble-controls')?.remove();
  }
});
