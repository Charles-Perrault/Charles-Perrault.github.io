const axes = [0,1,2];
const turnWord = ({ axis, layer, direction, count }) =>
  Array.from({length: count}, () => ({axis, layer, direction}));

// Exact history-free last resort. Searching progressively deeper legal
// positions avoids the exponential in-memory frontier of a BFS. It can be
// slow on difficult cases; the UI can terminate the worker at any point.
export function completeCuboid(start, report = () => {}) {
  const shape = Array.isArray(start.pieces);
  const draft = Object.assign(Object.create(Object.getPrototypeOf(start)), start);
  if (!shape) {
    draft.sides = start.sides.map(side => side.slice());
    draft.identities = undefined; // legality and color goal don't depend on those IDs.
  }
  const positionKey = () => shape ? JSON.stringify(draft.pieces)
    : draft.sides.map(side => Array.from(side).join('')).join('/');
  const rootKey = positionKey(), pathStates = new Set([rootKey]), path = [];

  function* turns(previous) {
    for (const axis of axes) {
      const levels = shape ? draft.levels(axis) : null;
      const length = shape ? levels.length : start.dimensions[axis];
      // Parallel slices commute and preserve their levels (and the angle
      // rule), so only enumerate increasing layer order within one axis.
      const first = previous?.axis === axis ? previous.layer + 1 : 0;
      const factor = draft.factor(axis, levels);
      for (let layer = first; layer < length; layer++) {
        yield {axis,layer,direction:1,count:1};
        if (factor === 1) {
          yield {axis,layer,direction:-1,count:1};
          yield {axis,layer,direction:1,count:2};
        }
      }
    }
  }
  function apply(move) {
    for (let i=0; i<move.count; i++) if (!draft.turn(move)) return false;
    return true;
  }
  function* descend(previous) {
    for (const move of turns(previous)) {
      const before = draft.pieces;
      if (!apply(move)) {
        if (shape) draft.pieces = before;
        continue;
      }
      const key = positionKey();
      if (!pathStates.has(key)) yield {move, key};
      if (shape) draft.pieces = before;
      else apply({...move, direction:-move.direction});
    }
  }

  for (let depth = 0; ; depth++) {
    report(`Searching full cuboid state · depth ${depth}`);
    if (draft.solved) return [];
    const stack = depth ? [descend()] : [];
    while (stack.length) {
      const step = stack.at(-1).next();
      if (step.done) {
        stack.pop();
        if (path.length) pathStates.delete(path.pop().key);
        continue;
      }
      const node = step.value;
      if (draft.solved) return [...path, node].flatMap(({move}) => turnWord(move));
      if (stack.length < depth) {
        path.push(node);
        pathStates.add(node.key);
        stack.push(descend(node.move));
      }
    }
  }
}
