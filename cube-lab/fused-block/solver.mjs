import * as model from './model.mjs';
import {createBandageSolver} from '../fused-fork/solver-core.mjs';
export const {statistics:fusedBlockStatistics,solve:solveFusedBlock}=createBandageSolver(model,'Fused Block');
