import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSolutionProgress } from './solution-progress.mjs';

function element() {
  return {
    children: [], dataset: {},
    append(...nodes) { this.children.push(...nodes); },
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; },
  };
}

test('shows percentages only for measured progress, and can reset between solves', () => {
  const host = element(), head = element();
  const previousDocument = globalThis.document;
  globalThis.document = {
    createElement: element,
    head,
    querySelector: selector => selector === 'main' ? host : head.children[0],
  };
  try {
    const progress = createSolutionProgress();
    const [row] = host.children, [bar, label, percent] = row.children;
    assert.equal(row.hidden, true);
    progress.plan();
    assert.equal(row.hidden, false);
    assert.equal(bar.value, undefined);
    assert.equal(label.textContent, 'Planning solution…');
    progress.plan(0.25, 'Pairing edges');
    assert.equal(bar.value, 0.25);
    assert.equal(label.textContent, 'Pairing edges');
    assert.equal(percent.textContent, '25%');
    assert.equal(percent.hidden, false);
    progress.plan(undefined, 'Finding a setup');
    assert.equal(bar.value, undefined);
    assert.equal(label.textContent, 'Finding a setup');
    assert.equal(percent.hidden, true);
    progress.play(2, 4);
    assert.equal(label.textContent, 'Applying solution');
    assert.equal(percent.textContent, '50%');
    progress.play(0, 0);
    assert.equal(bar.value, undefined);
    progress.play(7, 3);
    assert.equal(percent.textContent, '100%');
    progress.hide();
    assert.equal(row.hidden, true);
    progress.plan(null);
    assert.equal(bar.value, undefined);
    assert.equal(row.hidden, false);
    createSolutionProgress();
    assert.equal(head.children.length, 1);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});
