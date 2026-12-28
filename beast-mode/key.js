// Listen only for the shortcut on the desktop. Don't intercept typing in apps.
(() => {
  const word = 'god';
  if (new URLSearchParams(location.search).has('app')) return;
  let next = 0;
  const reset = () => { next = 0; };
  window.addEventListener('blur', reset);
  document.addEventListener('focusin', reset);
  document.addEventListener('keydown', event => {
    if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey ||
        event.defaultPrevented || event.target.isContentEditable ||
        event.target.closest?.('input, textarea, select, [role="textbox"]')) return reset();
    if (event.repeat || event.key === 'Shift') return;
    const letter = event.key.toLowerCase();
    next = letter === word[next] ? next + 1 : Number(letter === word[0]);
    if (next === word.length) {
      reset();
      location.assign('/beast-mode/');
    }
  });
})();
