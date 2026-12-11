import { canSolveBandage } from './bandaged-solver-scope.mjs?v=2';
import { bandagePorts } from './bandage-ports.mjs?v=2';
import { solveBandaged3State } from './bandaged-solver/index.mjs';
const entries = new Map(bandagePorts().filter(canSolveBandage).map(e => [e.id,e.spec]));
self.onmessage = ({ data }) => {
  const { id, snapshot } = data;
  try {
    const spec = entries.get(id);
    if (!spec) throw new Error('Unsupported puzzle');
    const result = solveBandaged3State(spec, snapshot);
    self.postMessage({ moves: result.solved ? result.moves : null });
  } catch {
    self.postMessage({ moves: null });
  }
};
