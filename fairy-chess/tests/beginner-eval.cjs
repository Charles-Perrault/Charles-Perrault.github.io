const assert = require("node:assert/strict");
const vm = require("node:vm");
const engine = require("../engine.js");

const p = engine.starter("citadel");
const options = { skill: "beginner", milliseconds: 1500, neural: false };
const unbiased = engine.search(p, { ...options, variation: 0 });
assert.equal(unbiased.depth, 1);
assert.equal(unbiased.score, 127);

let i = 0;
const random = () => i++ === 97 ? 0.999 : 0;
const messages = [];
const self = { postMessage: message => messages.push(message) };
vm.runInNewContext(engine.workerSource(), { self, performance, Math: Object.assign(Object.create(Math), { random }) });
self.onmessage({ data: { position: p, options: { ...options, reportEvaluation: true } } });
assert.equal(messages.length, 2);
for (const result of [messages[0].progress, messages[1]]) {
  assert.equal(result.depth, 1);
  assert.equal(result.move.from, 539);
  assert.equal(result.move.to, 515);
  assert.equal(result.score, -9);
  assert.equal(result.positionEvaluation?.score, unbiased.score,
    "The eval bar must see the strongest searched move, not the intentional weaker choice");
}
assert.equal(JSON.stringify(p), JSON.stringify(engine.starter("citadel")));
console.log("Beginner still picks the weaker move; both worker messages report an unbiased position.");

p.turn = "black";
i = 0;
const black = engine.search(p, { ...options, random, reportEvaluation: true });
assert.equal(black.depth, 1);
assert.equal(black.score, -10);
assert.equal(black.positionEvaluation.score, -127, "Score remains White-oriented on Black's turn");

// Exercise the production renderer with the actual worker messages.
const app = require("node:fs").readFileSync(require.resolve("../app.js"), "utf8");
const section = app.slice(app.indexOf("function renderEvaluation("), app.indexOf("function render()"));
const bar = { classList: { toggle() {} }, style: { setProperty() {} }, setAttribute() {}, dataset: {} };
const label = {};
const ui = vm.createContext({
  $: id => id === "evaluation" ? bar : label,
  draft: false, enginesPaused: false, evalUnavailable: false, evaluation: null, game: p,
});
vm.runInContext(section, ui);
for (const message of [messages[0].progress, messages[1]]) {
  ui.acceptEvaluation(message);
  assert.equal(label.textContent, "+1.3");
}
