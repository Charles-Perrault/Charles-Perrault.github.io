import { solveCuboid } from './solver.mjs?v=3';
import { snapshotSolverPieceLimit } from './model.mjs?v=6';
import { encodeCuboidTurn, mixedOrbitSupported, solveMixedShapeModel, solveMixedShapeSnapshot } from './mixed-orbit-solver.mjs?v=2';
import { sameParityOrbitSupported, solveSameParityShapeModel } from './same-parity-orbit-solver.mjs?v=1';

const unsupported = () => ({ status: 'unsupported', message:
  'This large snapshot requires a supported stable-parity lattice. A geometry that can swap its singleton-layer parity has no large exact solve yet.' });

function exactShortSolve(model, report, packed) {
  const moves=model.solved?[]:model.oneTurnSolution();
  if(!moves)return null;
  for(const move of moves)if(!model.turn(move,true))throw new Error('The direct Cuboid turn was not legal on replay.');
  if(!model.solved)throw new Error('The direct Cuboid turn did not restore the exact pose.');
  report('Exact imported cuboid solution verified.',1);
  return packed?{status:'solved',packedMoves:Uint32Array.from(moves,encodeCuboidTurn)}:{status:'solved',moves};
}

function solveLargeShape(model, report, packed) {
  if(mixedOrbitSupported(model.dimensions))return solveMixedShapeModel(model,report,{packed});
  if(sameParityOrbitSupported(model.dimensions))return solveSameParityShapeModel(model,report,{packed});
  return unsupported();
}

export async function planCuboidSnapshot(snapshot, report = () => {}) {
  if (snapshot?.format === 'cubelab-cuboid-pose-transfer-v1') {
    const { restoreShapeWorkerSnapshot } = await import('./shape-state-io.mjs?v=1');
    let model;
    try { model = restoreShapeWorkerSnapshot(snapshot); }
    catch (error) { return {status:'invalid',message:error.message}; }
    const direct=exactShortSolve(model,report,true);
    if(direct)return direct;
    if (model.pieceCount > snapshotSolverPieceLimit) return solveLargeShape(model,report,true);
    const result = await solveCuboid(model.snapshot(), {report});
    if (result.status !== 'solved') return result;
    return {status:'solved', packedMoves:Uint32Array.from(result.moves, encodeCuboidTurn)};
  }
  if (Array.isArray(snapshot?.pieces) && Array.isArray(snapshot.dimensions) &&
      snapshot.dimensions.reduce((a,b) => a*b,1) > snapshotSolverPieceLimit) {
    if (mixedOrbitSupported(snapshot.dimensions)) return solveMixedShapeSnapshot(snapshot,report);
    const { readShapeState } = await import('./shape-state-io.mjs?v=1');
    let model;
    try { model=readShapeState(JSON.stringify(snapshot)); }
    catch(error){return {status:'invalid',message:error.message};}
    return exactShortSolve(model,report,false)??solveLargeShape(model,report,false);
  }
  return solveCuboid(snapshot,{report});
}

if (typeof self !== 'undefined') self.onmessage = async ({ data }) => {
  try {
    const result = await planCuboidSnapshot(data, (message, fraction) =>
      self.postMessage({ status: 'progress', message, fraction }));
    if(result.packedMoves)self.postMessage(result,[result.packedMoves.buffer]);
    else self.postMessage(result);
  } catch (error) {
    self.postMessage({ status: 'error', message: error.message });
  }
};
