export function normalizePuzzleSearch(value) {
  return String(value ?? '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[×✕✖]/gu, 'x').replace(/(\d)\s*x\s*(?=\d)/g, '$1x')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function buildSearchIndex(puzzle, section) {
  const terms = [puzzle.name, ...(puzzle.aliases || []), puzzle.description, section?.title].map(normalizePuzzleSearch);
  const compactTerms = terms.map(term => term.replaceAll(' ', ''));
  return { terms, compactTerms };
}

function matchIndexed(words, compactQuery, { terms, compactTerms }) {
  if (!words.length) return true;
  return words.every(word => terms.some((term, idx) => term.includes(word) || compactTerms[idx].includes(word)))
    || compactTerms.some(term => term.includes(compactQuery));
}

export function makePuzzleMatcher(query) {
  const normalized = normalizePuzzleSearch(query);
  const words = normalized.split(' ').filter(Boolean);
  const compactQuery = normalized.replaceAll(' ', '');
  return (puzzle, section) => {
    if (!words.length) return true;
    return matchIndexed(words, compactQuery, buildSearchIndex(puzzle, section));
  };
}

let instances = 0;
export function mountPuzzleCatalog(container, sections, { query = "", onQueryChange = () => {}, searchOnly = [] } = {}) {
  const document = container.ownerDocument;
  const id = 'puzzle-catalog-' + (++instances);
  const node = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  };
  const makeLink = (label, href, className) => {
    const a = node('a', className, label);
    a.setAttribute('href', href);
    return a;
  };
  const view = node('div', 'catalog-view');
  const intro = node('div', 'catalog-intro');
  const title = node('h1', 'catalog-heading', 'More Puzzles');
  intro.append(title);
  const search = node('form', 'catalog-search');
  search.setAttribute('role', 'search');
  search.setAttribute('aria-label', 'Search puzzles');
  search.addEventListener('submit', e => e.preventDefault());
  const label = node('label', 'catalog-search-label', 'Search puzzles');
  label.htmlFor = id + '-search';
  const field = node('div', 'catalog-search-field');
  const icon = node('span', 'catalog-search-icon');
  icon.setAttribute('aria-hidden', 'true');
  const input = node('input', 'catalog-search-input');
  input.id = label.htmlFor;
  input.type = 'search';
  input.value = query;
  input.placeholder = 'Try Skewb, 2×2, or Gear';
  input.autocomplete = 'off';
  input.spellcheck = false;
  const clear = node('button', 'catalog-clear', 'Clear');
  clear.type = 'button';
  clear.setAttribute('aria-label', 'Clear search');
  field.append(icon, input, clear);
  search.append(label, field);
  intro.append(search);
  view.append(intro);

  const overview = node('div', 'catalog-overview');
  const summary = node('p', 'catalog-count');
  summary.setAttribute('role', 'status');
  summary.setAttribute('aria-atomic', 'true');
  const jumps = node('nav', 'catalog-jumps');
  jumps.setAttribute('aria-label', 'Jump to puzzle category');
  overview.append(summary, jumps);
  view.append(overview);

  const rows = sections.map((section, i) => {
    const part = node('section', 'catalog-section');
    part.id = id + '-section-' + i;
    const header = node('div', 'catalog-section-header');
    const heading = node('h2', 'catalog-section-title', section.title);
    heading.id = part.id + '-title';
    heading.tabIndex = -1;
    part.setAttribute('aria-labelledby', heading.id);
    const tally = node('span', 'catalog-section-count');
    tally.setAttribute('aria-hidden', 'true');
    const block = node('div', 'catalog-section-heading');
    block.append(heading);
    if (section.description) block.append(node('p', 'catalog-section-description', section.description));
    header.append(block, tally);
    const list = node('ul', 'catalog-grid');
    const buildEntry = puzzle => {
      const item = node('li', 'catalog-item');
      const link = makeLink('', puzzle.href, 'catalog-link');
      const info = node('span', 'catalog-info');
      const name = node('span', 'catalog-name', puzzle.name);
      info.append(name);
      if (puzzle.description) {
        const detail = node('span', 'catalog-description', puzzle.description);
        info.append(detail);
      }
      const arrow = node('span', 'catalog-arrow');
      arrow.setAttribute('aria-hidden', 'true');
      link.append(info, arrow);
      item.append(link);
      return { puzzle, item, index: null };
    };
    const entries = section.puzzles.map(puzzle => {
      const rowEntry = buildEntry(puzzle);
      list.append(rowEntry.item);
      return rowEntry;
    });
    const searchOnlyEntries = searchOnly
      .filter(puzzle => puzzle.sectionId === section.id || (!puzzle.sectionId && i === 0))
      .map(puzzle => buildEntry(puzzle));
    const jump = makeLink(section.title, '#' + part.id, 'catalog-jump');
    jump.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      part.scrollIntoView({block: 'start'});
      heading.focus({preventScroll: true});
    });
    jumps.append(jump);
    part.append(header, list);
    view.append(part);
    return { section, part, list, entries, searchOnlyEntries, jump, tally };
  });

  const empty = node('div', 'catalog-empty');
  const reset = node('button', 'catalog-clear', 'Clear search');
  reset.type = 'button';
  const emptyTitle = node('h2', '', 'No puzzles found');
  empty.append(emptyTitle, node('p', '', 'Try a different name, size, or puzzle family.'), reset);
  view.append(empty);
  container.replaceChildren(view);

  function filter() {
    const normalized = normalizePuzzleSearch(input.value);
    const words = normalized.split(' ').filter(Boolean);
    const compactQuery = normalized.replaceAll(' ', '');
    const hasQuery = words.length > 0;
    let total = 0, categories = 0;
    for (const { section, part, list, entries, searchOnlyEntries, jump, tally } of rows) {
      let count = 0;
      for (const entry of entries) {
        let hide = false;
        if (hasQuery) {
          if (!entry.index) entry.index = buildSearchIndex(entry.puzzle, section);
          hide = !matchIndexed(words, compactQuery, entry.index);
        }
        if (entry.item.hidden !== hide) entry.item.hidden = hide;
        if (!hide) count++;
      }
      for (const entry of searchOnlyEntries) {
        let matched = false;
        if (hasQuery) {
          if (!entry.index) entry.index = buildSearchIndex(entry.puzzle, section);
          matched = matchIndexed(words, compactQuery, entry.index);
        }
        if (matched) {
          if (entry.item.parentNode !== list) list.prepend(entry.item);
          if (entry.item.hidden) entry.item.hidden = false;
          count++;
        } else if (entry.item.parentNode === list) {
          entry.item.remove();
        }
      }
      part.hidden = jump.hidden = !count;
      tally.textContent = String(count);
      total += count;
      categories += Number(count > 0);
    }
    empty.hidden = !!total;
    jumps.hidden = categories < 2;
    clear.hidden = !input.value;
    summary.textContent = total === 1 ? '1 puzzle' : total + ' puzzles';
  }

  function clearSearch() {
    input.value = '';
    filter();
    onQueryChange(input.value);
    input.focus();
  }
  clear.addEventListener('click', clearSearch);
  reset.addEventListener('click', clearSearch);
  input.addEventListener('input', () => {
    filter();
    onQueryChange(input.value);
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape' && input.value) {
      e.preventDefault();
      clearSearch();
    }
  });
  filter();
}
