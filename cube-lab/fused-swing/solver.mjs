import * as model from './model.mjs';
import {createBandageSolver} from '../fused-fork/solver-core.mjs';
export const {statistics:fusedSwingStatistics,solve:solveFusedSwing}=createBandageSolver(model,'Fused Swing');
