import * as model from './model.mjs';
import {createBandageSolver} from '../fused-fork/solver-core.mjs';
export const {statistics:fusedTwistStatistics,solve:solveFusedTwist}=createBandageSolver(model,'Fused Twist');
