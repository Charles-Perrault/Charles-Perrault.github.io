import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizePuzzleLinks, puzzleRoute } from './puzzle-switcher.mjs';
import { catalogSections, catalogPuzzlePaths } from './puzzle-catalog.mjs';
import { includeAuditedRoute } from './rc54-catalog-policy.mjs';

const root = new URL('https://example.test/personal/cube-lab/');
const resolve = path => new URL(path, root);
function rowAt(path) {
  const current = resolve(path);
  const row = {
    children: [],
    ownerDocument: { createElement: tagName => create(tagName) },
    replaceChildren(...children) { this.children = children; },
  };
  function create(tagName = 'a') {
    const attributes = new Map();
    let href;
    return {
      tagName: tagName.toUpperCase(),
      dataset: {},
      get href() { return href; },
      set href(value) { href = new URL(value, current).href; },
      setAttribute(key, value) { attributes.set(key, value); },
      getAttribute(key) { return attributes.get(key); },
      hasAttribute(key) { return attributes.has(key); },
      removeAttribute(key) { attributes.delete(key); },
    };
  }
  const add = (href, label, active = false) => {
    const link = create();
    link.href = href;
    link.textContent = label;
    if (active) link.setAttribute('aria-current','page');
    row.children.push(link);
    return link;
  };
  return { row, add, normalize: () => normalizePuzzleLinks(row, current.href, root) };
}

test('normalizes scoped nested routes and puzzle variants', () => {
  const cases = [
    ['index.html#id=12','./'],
    ['square-1/index.html?square2#layers=5','square-1/?square2'],
    ['square-1/?order=7','square-1/?order=4'],
    ['square-1/?order=3','square-1/?square3'],
    ['more-puzzles/','more-puzzles/'],
    ['more-puzzles/index.html?q=gear','more-puzzles/'],
    ['more-puzzles/index.html?layers=7','more-puzzles/?puzzle=skewb'],
    ['more-puzzles/index.html?puzzle=unsupported','more-puzzles/?puzzle=skewb'],
    ['more-puzzles/index.html?layers=7&puzzle=skewb','more-puzzles/?puzzle=skewb'],
    ['more-puzzles/high-cube.html?dimensions=10','more-puzzles/?puzzle=hypercube'],
    ['ivy-cube/', 'ivy-cube/'],
  ];
  for (const [path, expected] of cases) assert.equal(puzzleRoute(resolve(path), root), expected);
  assert.equal(puzzleRoute('https://example.test/other/cube-lab/ivy-cube/', root), null);
});

test('adds new links at the correct mounted URL, keeps IDs, and deduplicates', () => {
  const fixture = rowAt('square-1/?order=6');
  fixture.add('../', 'Cube');
  fixture.add('./?order=4', 'Stale Square-N');
  const square = fixture.add('./?order=4', 'Square-N', true);
  square.id = 'squaren-link';
  const custom = fixture.add('../preview/', 'Preview');
  fixture.normalize();
  const links = fixture.row.children;
  assert.equal(links[0].textContent,'Cube');
  assert.equal(links.filter(x => x.textContent === 'Square-N').length,1);
  assert.equal(links.find(x => x.textContent === 'Square-N'),square);
  assert.equal(square.id,'squaren-link');
  assert.equal(links.find(x => x.textContent === 'More Puzzles').href,resolve('more-puzzles/').href);
  assert.equal(links.find(x => x.textContent === 'Ivy Cube'),undefined);
  assert.equal(links.at(-1),custom);
  assert.deepEqual(links.filter(x => x.hasAttribute('aria-current')).map(x => x.textContent), ['Square-N']);
  fixture.normalize();
  assert.equal(fixture.row.children.length, links.length);
});

test('separates main puzzle selection from existing cube-variation selections', () => {
  const high = rowAt('more-puzzles/high-cube.html?dimensions=9');
  high.normalize();
  const group = high.row.children.find(x => x.textContent === 'Hypercubes');
  assert.equal(group.getAttribute('aria-current'), 'page');
  assert.equal(group.dataset.hypercubes, '');
  assert.equal(group.dataset.variant, 'hypercube');

  const custom = rowAt('preview/');
  const active = custom.add('../megaminx/', 'Minx family', true);
  custom.normalize();
  assert.equal(active.getAttribute('aria-current'),'page');
});



test('More Puzzles replaces old chips without losing relative child URLs', () => {
  const children = ['barrel/','mirror-cube/?size=19','shape-mods/?puzzle=fisher','floppy-cube/?mode=super','master-skewb/','clover-cube/','corner-turning-octahedron/','mixup-cube/','gear-shift/'];
  for (const href of children) {
    const fixture = rowAt(href);
    fixture.add(resolve(href).href, 'old child chip', true);
    fixture.add(resolve('more-puzzles/').href, 'old catalog label');
    fixture.normalize();
    const links = fixture.row.children;
    const direct = links.find(link => link.href === resolve(href).href);
    assert.equal(direct, undefined, href);
    const catalog = links.filter(link => link.textContent === 'More Puzzles');
    assert.equal(catalog.length, 1);
    assert.equal(catalog[0].getAttribute('aria-current'), 'location');
    assert.equal(links[links.indexOf(catalog[0]) - 1].textContent, 'Wandering Tuttminx');
  }
  const catalog = rowAt('more-puzzles/index.html?q=gear');
  catalog.add('../more-puzzles/?puzzle=skewb', 'Skewb');
  catalog.add('../more-puzzles/', 'catalog');
  catalog.normalize();
  assert.deepEqual(catalog.row.children.filter(link => link.hasAttribute('aria-current'))
    .map(link => link.textContent), ['More Puzzles']);
  const skewb = catalog.row.children.find(link => link.textContent === 'Skewb');
  assert.equal(skewb.href, resolve('more-puzzles/?puzzle=skewb').href);
  assert.equal(skewb.dataset.variant, 'skewb');
});
test('catalog links retain modes, families, and historical exclusions', () => {
  const tiles = catalogSections.flatMap(({title, puzzles}) => {
    assert.ok(title && puzzles.length);
    return puzzles;
  });
  assert.equal(tiles.length, new Set(tiles.map(tile => tile.href)).size);
  assert.equal(tiles.some(tile => tile.href === 'floppy-cube/?mode=super'), includeAuditedRoute('floppy-cube/?mode=super'));
  assert.ok(tiles.some(tile => tile.href === 'more-puzzles/high-cube.html?dimensions=7'));
  assert.equal(tiles.filter(tile=>tile.href.startsWith('shape-mods/')).length, 3);
  assert.ok(!catalogPuzzlePaths.has('cuboid/'));
  assert.ok(!catalogPuzzlePaths.has('gear-cube/'));
  assert.ok(!catalogPuzzlePaths.has('radiolarian-3/'));
});

test('Wandering is directly after Radiolarian III and active on its own page', () => {
  const f = rowAt('more-puzzles/?puzzle=wandering-tuttminx&layers=2');
  f.normalize();
  const labels = f.row.children.map(link => link.textContent);
  assert.equal(labels[labels.indexOf('Radiolarian III') + 1], 'Wandering Tuttminx');
  const selected = f.row.children.find(link => link.getAttribute('aria-current') === 'page');
  assert.equal(selected?.textContent, 'Wandering Tuttminx');
  assert.ok(!catalogSections.flatMap(s=>s.puzzles).some(p=>p.href.includes('wandering-tuttminx')));
});
