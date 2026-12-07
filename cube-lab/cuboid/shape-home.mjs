// Find a legal route to the rectangular footprint without inspecting stickers.
// Identical occupied coordinate sets admit identical future turns.
export function shapeHome(start, root, { width = 40, depth = 36, report = () => {} } = {}) {
  const limits = root.dimensions.map(n => n - 1);
  const key = model => model.pieces.map(piece => piece.position.join(',')).sort().join(';');
  const goal = key(root);
  const startKey = key(start);
  if (startKey === goal) return [];
  function path(node) {
    const moves = [];
    while (node.previous) { moves.push(node.move); node = node.previous; }
    return moves.reverse();
  }
  function distance(model) {
    let outside = 0, excess = 0;
    for (const { position } of model.pieces) {
      let sum = 0;
      for (let axis = 0; axis < 3; axis++) sum += Math.max(0, Math.abs(position[axis]) - limits[axis]);
      if (sum) { outside++; excess += sum; }
    }
    return outside * (limits.reduce((a,b)=>a+b,1)+1) + excess;
  }
  const prototype = Object.getPrototypeOf(start);
  const seen = new Set([startKey]);
  let frontier = [{ model: start }];
  for (let step = 0; step < depth && frontier.length; step++) {
    report('Restoring cuboid shape · step '+(step+1));
    const candidates = new Map();
    for (const node of frontier) for (let axis = 0; axis < 3; axis++) {
      const levels = node.model.levels(axis);
      const directions = node.model.factor(axis, levels) === 1 ? [1,-1] : [1];
      for (let layer = 0; layer < levels.length; layer++) for (const direction of directions) {
        const move = { axis, layer, direction };
        const model = Object.assign(Object.create(prototype), node.model);
        if (!model.turn(move)) continue;
        const id = key(model);
        if (seen.has(id) || candidates.has(id)) continue;
        const next = {model,move,previous:node};
        if (id === goal) return path(next);
        candidates.set(id, {...next,id,score:distance(model)});
      }
    }
    frontier = [...candidates.values()].sort((a,b)=>a.score-b.score).slice(0,width);
    for (const state of frontier) seen.add(state.id);
  }
  return null;
}
