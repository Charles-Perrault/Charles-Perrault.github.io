const max = 5000;
const min = 0.01;
const span = Math.log(max / min);
const format = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 4 });

let selectedRate = null;
if (typeof window !== 'undefined') {
  window.addEventListener('playback-rate', ({ detail }) => { selectedRate = detail; });
}
export const currentPlaybackRate = fallback => selectedRate ?? fallback;

export function bindPlaybackControls(speed, slider, output, onRate) {
  function useNumeric() {
    if (!speed?.validity.valid || speed.valueAsNumber <= 0) return;
    slider.value = String(Math.round(max * Math.min(1, Math.max(0, Math.log(speed.valueAsNumber / min) / span))));
    output.textContent = 'Turn speed';
    slider.setAttribute('aria-valuetext', `${format.format(speed.valueAsNumber)} turns per second, using turn speed`);
  }
  useNumeric();
  speed?.addEventListener('input', () => {
    if (!speed.validity.valid || speed.valueAsNumber <= 0) return;
    useNumeric();
    onRate(null);
  });
  slider.addEventListener('input', () => {
    const position = slider.valueAsNumber;
    const amount = Math.abs(position) === max ? max : min * Math.exp(span * Math.abs(position) / max);
    const rate = Math.sign(position) * amount;
    const label = rate === 0 ? 'Paused' : `${format.format(rate)} TPS`;
    output.textContent = label;
    slider.setAttribute('aria-valuetext', label);
    onRate(rate);
  });
}
