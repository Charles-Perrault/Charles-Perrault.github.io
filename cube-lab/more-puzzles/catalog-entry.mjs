import { catalogSections, stripSearchEntries } from '../puzzle-catalog.mjs?v=octoloid-family-1';

const directory = document.querySelector('[data-puzzle-directory]');
if (directory) {
  const { mountPuzzleCatalog } = await import('./catalog-view.mjs?v=3');
  const mount = new URL('../', import.meta.url);
  mountPuzzleCatalog(directory, catalogSections.map(section => ({
    ...section,
    puzzles: section.puzzles.map(puzzle => ({ ...puzzle, href: new URL(puzzle.href, mount).href })),
  })), {
    searchOnly: stripSearchEntries.map(puzzle => ({ ...puzzle, href: new URL(puzzle.href, mount).href })),
    query: new URL(location.href).searchParams.get('q') ?? '',
    onQueryChange(query) {
      const url = new URL(location.href);
      if (query.trim()) url.searchParams.set('q', query);
      else url.searchParams.delete('q');
      history.replaceState(history.state, '', url);
    },
  });
} else {
  await import('./app.mjs?v=wandering-peg-facets-1');
}
