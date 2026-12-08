// Fused Fork in the pCubes Cubic/Bandaged catalog.
// x=R, y=U, z=F. The core block includes the invisible origin beneath
// its seven visible cubies, listed alongside the extra fused regions.
import {defineBandagePuzzle} from '../fused-fork/kernel.mjs';

export const {bandages,stickers,createState,isSolved,moves,inverseMove,inversePermutation,composePermutation,bandagePose,poseKey,canTurnPose,canTurn,turn,legalMoves,scramble,fromState,validState}=defineBandagePuzzle([
   [-1,0].flatMap(x=>[0,1].flatMap(y=>[-1,0].flatMap(z=>x||y||z?[[x,y,z]]:[]))),
  [[1,0,0],[1,1,0]],
  [[-1,-1,-1],[0,-1,-1]],
  [[-1,-1,1],[0,-1,1]],
  [[1,-1,-1],[1,-1,0],[1,-1,1]],
 ]);
