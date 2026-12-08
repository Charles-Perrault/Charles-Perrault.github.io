import * as model from './model.mjs';
import {createBandageSolver} from '../fused-fork/solver-core.mjs';
export const {statistics:fusedSpindleStatistics,solve:solveFusedSpindle}=createBandageSolver(model,'Fused Spindle');
