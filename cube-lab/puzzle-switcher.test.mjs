import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizePuzzleLinks, puzzleRoute } from './puzzle-switcher.mjs';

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
  assert.equal(links.find(x => x.textContent === 'Ivy Cube').href,resolve('ivy-cube/').href);
  assert.equal(links.find(x => x.textContent === 'Pyraminx Duo').href,resolve('pyraminx-duo/').href);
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

  const custom = rowAt('horse/');
  const active = custom.add('../megaminx/', 'Minx family', true);
  custom.normalize();
  assert.equal(active.getAttribute('aria-current'),'page');
});


test('wave four pages are mounted, unique, and selected in the shared strip', () => {
  const pages = [
    ['crazy-2x2/', 'Crazy 2×2 000'],
    ['fused-2x2/', 'Fused 2×2×2'],
    ['dogic/', 'Dogic'],
  ];
  for (const [route, label] of pages) {
    const page = rowAt(route + 'index.html');
    page.add('./', 'Older local label', true);
    page.normalize();
    for (const [href, text] of pages) {
      const links = page.row.children.filter(link => link.href === resolve(href).href);
      assert.equal(links.length, 1);
      assert.equal(links[0].textContent, text);
    }
    assert.deepEqual(page.row.children.filter(link => link.hasAttribute('aria-current'))
      .map(link => link.textContent), [label]);
  }
});


test('adds Master Skewb beside Rex and selects exactly one route', () => {
  const page = rowAt('master-skewb/index.html');
  page.add('./', 'Master Skewb', true);
  page.normalize();
  const links = page.row.children;
  const i = links.findIndex(x => x.textContent === 'Rex Cube');
  assert.equal(links[i + 1].href, resolve('master-skewb/').href);
  assert.deepEqual(links.filter(x => x.hasAttribute('aria-current')).map(x => x.textContent), ['Master Skewb']);
});

test('final batch links mount once and select the correct puzzle', () => {
  const pages = [
    ['clover-cube/', '4-Leaf Clover Cube'],
    ['corner-turning-octahedron/', 'Magic Octahedron'],
    ['mixup-cube/', 'Mixup Cube'],
    ['gear-shift/', 'Gear Shift'],
  ];
  for (const [route, label] of pages) {
    const fixture = rowAt(route + 'index.html');
    fixture.normalize();
    for (const [href, name] of pages) {
      assert.deepEqual(fixture.row.children.filter(link => link.href === resolve(href).href).map(link => link.textContent), [name]);
    }
    assert.deepEqual(fixture.row.children.filter(link => link.hasAttribute('aria-current')).map(link => link.textContent), [label]);
  }
});
