// Optional: BASELINE=/path/to/original/engine.js verifies exact legal-move parity.
const assert = require("node:assert/strict");
const engine = require("../engine.js");
const baseline = process.env.BASELINE ? require(process.env.BASELINE) : null;
const layouts = ["classic", "960", "fairy", "grand", "big", "crossing", "citadel", "twins", "duel", "fairy960"];
let prng = 81273291;
const pick = n => ((prng = (1664525 * prng + 1013904223) >>> 0) % n);
const positions = [];
for (const layout of layouts) {
  const p = engine.starter(layout, 24, 20);
  for (let ply = 0; ply < 34; ply++) {
    const legal = engine.legalMoves(p);
    if (baseline) assert.deepEqual(legal, baseline.legalMoves(p), layout + " ply " + ply);
    if (!legal.length) break;
    if (ply % 8 === 0 && ["fairy", "citadel", "big"].includes(layout)) positions.push(structuredClone(p));
    engine.make(p,legal[pick(legal.length)]);
  }
}
for (const layout of ["citadel", "fairy960"]) {
  const p = engine.starter(layout, 24, 24);
  const control = ["custom-1", "custom-2"];
  p.pieces[control[0]] = engine.definePiece("Branch", "BR", 4, [
    {dx:1,dy:1,type:"hop",mode:"capture"},{dx:-3,dy:4,type:"slide",mode:"both"}
  ]);
  p.pieces[control[1]] = engine.definePiece("Dart", "DT", 3, [
    {dx:-1,dy:2,type:"leap",mode:"capture"},{dx:1,dy:-1,type:"slide",mode:"quiet"}
  ]);
  p.board.forEach((x,i) => { if (x && !p.pieces[x.type].royal && (i%3===0)) p.board[i] = {...x,type:control[i%2]}; });
  for (let ply=0; ply<30; ply++) {
    const legal = engine.legalMoves(p);
    if (baseline) assert.deepEqual(legal,baseline.legalMoves(p),"custom ply "+ply);
    if (!legal.length) break;
    engine.make(p,legal[pick(legal.length)]);
  }
}
if (!baseline) {console.log("Legal replay passed."); process.exit(0);}
const out = { baseline: [], current: [] };
for (let i=0; i<positions.length; i++) {
  const p = positions[i], expected = engine.legalMoves(p);
  for (const label of i%2 ? ["baseline","current"] : ["current","baseline"]) {
    const core = label === "current" ? engine : baseline;
    const budget = {milliseconds: 380, maxDepth: 8, quietDepth: p.size>=16 ? 1 : 2,
      prune:true, neuralOrder:true, cache:core.createSearchCache(18)};
    const bench = structuredClone(p);
    const start = performance.now(), r = core.search(bench,budget), elapsed = performance.now()-start;
    assert.deepEqual(bench,p,"engine mutated position");
    assert(expected.some(m => JSON.stringify(m)===JSON.stringify(r.move)),"illegal search result");
    out[label].push({size:p.size, depth:r.depth, nodes:r.diagnostics.nodes, ms:elapsed});
  }
}
console.log(JSON.stringify(out,null,2));
