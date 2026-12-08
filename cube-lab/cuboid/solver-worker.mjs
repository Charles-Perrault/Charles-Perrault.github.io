import { solveCuboid } from './solver.mjs?v=3';
import { encodeCuboidTurn, mixedOrbitSupported, solveMixedShapeModel } from './mixed-orbit-solver.mjs?v=4';
import { sameParityOrbitSupported, solveSameParityShapeModel } from './same-parity-orbit-solver.mjs?v=3';
import { isLineShape, solveShapeLine } from './line-shape-solver.mjs?v=3';
import { isMixedThinPanel, solveThinMixedPanel } from './thin-mixed-shape-solver.mjs?v=2';

function exactShortSolve(model, report, packed) {
  const moves=model.solved?[]:model.oneTurnSolution();
  if(!moves)return null;
  for(const move of moves)if(!model.turn(move,true))throw new Error('The direct Cuboid turn was not legal on replay.');
  if(!model.solved)throw new Error('The direct Cuboid turn did not restore the exact pose.');
  report('Exact imported cuboid solution verified.',1);
  return packed?{status:'solved',packedMoves:Uint32Array.from(moves,encodeCuboidTurn)}:{status:'solved',moves};
}

function solveShapeModel(model, report, packed) {
  const direct=exactShortSolve(model,report,packed);
  if(direct)return direct;
  const opts={packed}, dims=model.dimensions;
  if(isLineShape(dims))return solveShapeLine(model,report,opts);
  if(isMixedThinPanel(dims))return solveThinMixedPanel(model,report,opts);
  if(mixedOrbitSupported(dims))return solveMixedShapeModel(model,report,opts);
  if(sameParityOrbitSupported(dims))return solveSameParityShapeModel(model,report,opts);
  return {status:'unsupported',message:'This imported snapshot does not match a supported Cuboid model.'};
}

export async function planCuboidSnapshot(snapshot, report = () => {}) {
  const packed=snapshot?.format==='cubelab-cuboid-pose-transfer-v1';
  if(packed || Array.isArray(snapshot?.pieces)){
    const {readShapeState,restoreShapeWorkerSnapshot}=await import('./shape-state-io.mjs?v=1');
    let model;
    try { model=packed?restoreShapeWorkerSnapshot(snapshot):readShapeState(JSON.stringify(snapshot)); }
    catch(error){
      const message=error.message;
      return {status:/too much estimated memory|up to 32 MiB/.test(message)?'limit':'invalid',message};
    }
    return solveShapeModel(model,report,packed);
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
