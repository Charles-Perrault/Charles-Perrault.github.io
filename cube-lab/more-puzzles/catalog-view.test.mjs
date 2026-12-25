import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePuzzleMatcher, normalizePuzzleSearch } from './catalog-view.mjs';
import { stripSearchEntries } from '../puzzle-catalog.mjs';

const section = {title:'Shape Shifters'};
const puzzle = {name:'Étoile Cube', aliases:['4-Leaf','2×2'], description:'A sculpted variation.'};

test('normalize Unicode, diacritics, punctuation and sizes', () => {
  assert.equal(normalizePuzzleSearch(' ÉTOILE —  2 × 2 '), 'etoile 2x2');
  assert.equal(normalizePuzzleSearch('3 X 3 × 4'), '3x3x4');
});
test('match name, alias, description or category regardless of spelling and gaps', () => {
  for (const query of ['ETOILE','cube ÉTOILE','4-leaf','4 leaf','4leaf','2x2','2 × 2','variation','shape étoile','  ']) {
    assert.equal(makePuzzleMatcher(query)(puzzle, section), true, query);
  }
  for (const query of ['4 leg','3x3','pyraminx','shape unknown']) {
    assert.equal(makePuzzleMatcher(query)(puzzle, section), false, query);
  }
});

test('strip search index matches Wandering Tuttminx and geared tuttminx', () => {
  const wandering = stripSearchEntries.find(item => item.href === 'more-puzzles/?puzzle=wandering-tuttminx');
  assert.ok(wandering);
  for (const query of ['Wandering Tuttminx', 'geared tuttminx', 'wandering', 'tuttminx']) {
    assert.equal(makePuzzleMatcher(query)(wandering, { title: 'Gears and circles' }), true, query);
  }
  assert.equal(makePuzzleMatcher('skewb')(wandering, { title: 'Gears and circles' }), false);
});
