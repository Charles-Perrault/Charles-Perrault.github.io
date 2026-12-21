const test = require("node:test");
const assert = require("node:assert/strict");
const chess = require("../engine.js");

test("simulation distinguishes the one-way P leaper from a Knight", () => {
  const p = chess.empty(12);
  const rules = [{ dx: 2, dy: 1, type: "leap", mode: "both" }];
  const oneWay = chess.estimatePieceValue(rules,12,12);
  assert.ok(oneWay >= 50 && oneWay <= 150, "one-way leap needs a low value");
  assert.equal(chess.estimatePieceValue(p.pieces.knight.rules,12,12),320);
  assert.equal(chess.estimatePieceValue([...rules,...rules],12,12),oneWay);
});
test("automatic estimates update on board resize but a manual custom value is preserved", () => {
  const p = chess.empty(8);
  p.pieces["custom-wide"] = { ...chess.definePiece("Wide", "W", 3, [-9,9].flatMap(dx=>[-1,1].map(dy=>({dx,dy,type:"leap",mode:"both"})))), autoValue:true };
  p.pieces["custom-manual"] = { ...p.pieces["custom-wide"], autoValue:false, value:480 };
  chess.revalue(p);
  assert.equal(p.pieces["custom-wide"].value,50);
  assert.equal(p.pieces["custom-manual"].value,480);
  const wide = chess.resize(p,20,20);
  chess.revalue(wide);
  assert.ok(wide.pieces["custom-wide"].value > 50);
  assert.equal(wide.pieces["custom-manual"].value,480);
});
test("Mega Knight moves 2 by 4 and its ratings are computed from board size", () => {
  const p = chess.revalue(chess.empty(12));
  assert.ok(p.pieces.megaKnight.rules.every(r=>[2,4].includes(Math.abs(r.dx)) && [2,4].includes(Math.abs(r.dy))));
  const small = chess.revalue(chess.empty(4));
  assert.equal(small.pieces.megaKnight.value,50);
  assert.ok(p.pieces.megaKnight.value > small.pieces.megaKnight.value);
});
test("paired equivalent pieces swap odds, ratings update from game evidence", () => {
  const p = chess.empty(8);
  const piece = chess.definePiece("Twin Knight", "TN", 40, p.pieces.knight.rules);
  const stronger = chess.ratingFromResults(320,[{reference:320,weightedScore:16,weight:20}]);
  const weaker = chess.ratingFromResults(320,[{reference:320,weightedScore:4,weight:20}]);
  assert.ok(stronger>320 && weaker<320);
  const mirror = chess.ratingPair({type:"custom-test",piece,reference:"knight",size:8,height:8,seed:7,plies:8,nodes:75});
  assert.equal(mirror.games,2);
  assert.equal(mirror.weightedScore,mirror.weight/2);
  assert.deepEqual(chess.ratingPair({type:"custom-test",piece:{...piece,value:50},reference:"knight",size:8,height:8,seed:7,plies:8,nodes:75}),mirror);
});
