// Fused, 3 Stripes, reconstructed from the pCubes cuboid widths and origins.
// x=R, y=U, z=F. The large block includes the invisible eighth core cubie.
import {defineBandagePuzzle} from '../fused-fork/kernel.mjs';

export const {bandages,stickers,createState,isSolved,moves,inverseMove,inversePermutation,composePermutation,bandagePose,poseKey,canTurnPose,canTurn,turn,legalMoves,scramble,fromState,validState}=defineBandagePuzzle([
  [-1,0].flatMap(x=>[0,1].flatMap(y=>[-1,0].flatMap(z=>x||y||z?[[x,y,z]]:[]))),
  [[1,-1,-1],[1,-1,0]],
  [[1,0,1],[1,1,1]],
  [[-1,-1,1],[0,-1,1]],
]);
