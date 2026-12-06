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
