// Fused Spindle, reconstructed from the pCubes cuboid regions.
// x=R, y=U, z=F. The large block includes an invisible eighth cubie at the core.
import {defineBandagePuzzle} from '../fused-fork/kernel.mjs';

export const {bandages,stickers,createState,isSolved,moves,inverseMove,inversePermutation,composePermutation,bandagePose,poseKey,canTurnPose,canTurn,turn,legalMoves,scramble,fromState,validState}=defineBandagePuzzle([
  [0,1].flatMap(x=>[-1,0].flatMap(y=>[0,1].flatMap(z=>x||y||z?[[x,y,z]]:[]))),
  [[-1,1,-1],[-1,1,0],[-1,1,1]],
  [[0,1,0],[0,1,1],[1,1,0],[1,1,1]],
  [[-1,-1,0],[-1,-1,1]],
]);
