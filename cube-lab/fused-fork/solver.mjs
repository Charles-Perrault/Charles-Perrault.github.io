import * as model from './model.mjs';
import {createBandageSolver} from '../fused-fork/solver-core.mjs';
export const {statistics:fusedForkStatistics,solve:solveFusedFork}=createBandageSolver(model,'Fused Fork');
