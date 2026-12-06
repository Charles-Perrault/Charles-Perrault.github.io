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
}

document.addEventListener('DOMContentLoaded', () => {
  const scope = stage?.querySelector('.lab-actions, .action-dock');
  if (!scope) return;
  const buttons = [...scope.querySelectorAll('button')];
  const named = label => buttons.find(button => button.textContent.trim().toLowerCase() === label);
  const instant = named('instant scramble');
  const scramble = named('scramble') ?? buttons.find(button => button.id === 'scramble' && button !== instant);
  const reset = buttons.find(button => button.id === 'reset');
  const undo = scope.querySelector('#reverse-scramble');
  const speed = stage.querySelector('#speed, #turn-speed');
  const solve = buttons.filter(button => button.id.startsWith('solve') && button.id !== 'solve-stop');
  if (reset) reset.textContent = 'Reset';
  const layout = document.createElement('div');
  layout.className = 'playground-controls';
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
    const light = document.createElement('div');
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
    layout.append(light);
  } else if (reset) layout.append(reset);
  layout.append(...solve);
  if (undo) layout.append(undo);
  const playback = document.createElement('label');
  playback.className = 'playground-rate';
  playback.innerHTML = '<span>Playback speed</span><output>Turn speed</output><input type="range" min="-5000" max="5000" step="1" value="0" aria-label="Signed playback speed">';
  const slider = playback.querySelector('input');
  const output = playback.querySelector('output');
  const positionFor = value => Math.min(5000, Math.max(0,
    Math.round(5000 * Math.log(Math.max(.01, Number(value) || .01) / .01) / Math.log(500000))));
  slider.value = String(positionFor(speed?.value));
  slider.oninput = () => {
    const position = slider.valueAsNumber;
    const tps = Math.sign(position) * (Math.abs(position) === 5000 ? 5000 : 0.01 * Math.pow(500000, Math.abs(position) / 5000));
    output.value = tps === 0 ? 'Paused' : `${Number(tps.toPrecision(3)).toLocaleString()} TPS`;
    window.dispatchEvent(new CustomEvent('playback-rate', {detail: tps}));
  };
  speed?.addEventListener('input', () => {
    output.value = 'Turn speed';
    slider.value = String(positionFor(speed.value));
    window.dispatchEvent(new CustomEvent('playback-rate', {detail: null}));
  });
  layout.append(playback);
  for (const row of scope.querySelectorAll('.row, .button-row')) {
    if (!row.children.length) row.hidden = true;
  }
  scope.prepend(layout);
});
