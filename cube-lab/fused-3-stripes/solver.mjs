import * as model from './model.mjs';
import {createBandageSolver} from '../fused-fork/solver-core.mjs';
export const {statistics:fusedStripesStatistics,solve:solveFusedStripes}=createBandageSolver(model,'Fused, 3 Stripes');
