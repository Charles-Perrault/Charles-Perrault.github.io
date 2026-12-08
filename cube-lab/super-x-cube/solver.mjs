import { faceCoordinates, parseMoves } from '../cube.mjs';
import { restoreSnapshot, rotations, invert } from './model.mjs';
const notation='URFDLB';
const cubeNormals=[2,0,4,3,1,5];
const parity=p=>p.reduce((sum,n,i)=>sum+p.slice(i+1).filter(x=>x<n).length,0)%2;
let CubeJS, solverReady=false;

async function readCube(state) {
  ({default:CubeJS}=await import('../vendor/cubejs/solve.mjs'));
  const slots=new Map(state.pieces.map(p=>[String(p.position),p.stickers]));
  const stickers=faceCoordinates.map(({normal,row,col},face)=>{
    let text='';
    for(let r=-2;r<=2;r+=2)for(let c=-2;c<=2;c+=2) {
      const point=normal.map((n,i)=>2*n+r*row[i]+c*col[i]);
      const color=cubeNormals.indexOf(slots.get(String(point))[cubeNormals[face]]);
      if(color<0)throw Error('Invalid Super X-Cube facelet.');
      text+=notation[color];
    }
    return text;
  }).join('');
  const cube=CubeJS.fromString(stickers);
  if(cube.asString()!==stickers||new Set(cube.cp).size!==8||new Set(cube.ep).size!==12||
     parity(cube.cp)!==parity(cube.ep)||cube.co.reduce((a,b)=>a+b,0)%3||cube.eo.reduce((a,b)=>a+b,0)%2)
    throw Error('Unreachable Super X-Cube state.');
  return cube;
}

export async function solveSuperX(snapshot,report=()=>{}) {
  const state=restoreSnapshot(snapshot), plan=[];
  const centers=state.centers;
  const pose=rotations.find(({normals})=>normals.every((n,color)=>centers[n]===color));
  if(!pose)throw Error('Unreachable Super X-Cube center arrangement.');
  if(state.solved)return plan;
  const apply=moves=>{for(const move of moves){
    if(!state.turn(move))throw Error('Illegal Super X-Cube solution turn.');
    plan.push(move);
  }};
  report(.1,'Aligning Super X-Cube centers');
  apply(pose.moves.slice().reverse().map(invert));
  const cube=await readCube(state);
  if(!solverReady){
    report(.2,'Preparing the 3×3 search tables');
    CubeJS.initSolver();
    solverReady=true;
  }
  report(.5,'Searching the current state');
  apply(parseMoves(cube.solve(),3).flatMap(({axis,layer,turns})=>{
    const move={axis,layer,direction:turns===-1?-1:1};return turns===2?[move,move]:[move];
  }));
  if(!state.solved)throw Error('Super X-Cube solve failed replay validation.');
  report(1,'Super X-Cube solution verified');
  return plan;
}
