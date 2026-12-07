// A separately labeled meter leaves the ordinary turn/scramble meter alone.
// Planning fractions are only shown when the solver supplies a denominator.
export function createSolutionProgress(host = document.querySelector('main')) {
  const meter = document.createElement('progress');
  const label = document.createElement('span');
  const percent = document.createElement('span');
  label.className = 'solution-progress__label';
  percent.className = 'solution-progress__percent';
  const row = document.createElement('div');
  row.className = 'solution-progress';
  row.hidden = true;
  meter.max = 1;
  row.append(meter, label, percent);
  host.append(row);

  if (!document.querySelector('link[data-solution-progress]')) {
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = new URL('./solution-progress.css', import.meta.url).href;
    style.dataset.solutionProgress = '';
    document.head.append(style);
  }

  function show(name, fraction, unknownText = name) {
    meter.setAttribute('aria-label', name);
    if (Number.isFinite(fraction)) {
      const value = Math.max(0, Math.min(1, fraction));
      meter.value = value;
      label.textContent = name;
      percent.textContent = `${Math.floor(value * 100)}%`;
      percent.hidden = false;
    } else {
      meter.removeAttribute('value');
      label.textContent = unknownText;
      percent.textContent = '';
      percent.hidden = true;
    }
    row.hidden = false;
  }

  return {
    plan(fraction, detail) { show(detail || 'Planning solution', fraction, detail || 'Planning solution…'); },
    play(completed, total) { show('Applying solution', total > 0 ? completed / total : undefined, 'Applying solution…'); },
    hide() { row.hidden = true; },
  };
}
