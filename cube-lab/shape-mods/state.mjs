import { BarrelState } from '../barrel/model.mjs';
import { solveBarrel } from '../barrel/solver.mjs';
import { ghostAxis, ghostRest, ghostGeometry, ghostLegalMove, ghostApply, ghostAlign } from './ghost.mjs';
import { fisher, axis } from './fisher-axis.mjs';

export const variants={ghost:{name:'Ghost Cube',...ghostGeometry},fisher,axis};
const identity=[0,0,0];
const isTurn= move => Number.isInteger(move?.axis) && move.axis>=0 && move.axis<3 &&
 Number.isInteger(move.layer) && move.layer>=0 && move.layer<3 && (move.direction===-1||move.direction===1);
export class ShapeModState extends BarrelState {
  constructor(variant) {
    if (!Object.hasOwn(variants,variant)) throw Error('Unknown shape mod');
    super();
    this.variant=variant;
    this.offsets=(variant==='ghost'?ghostRest:identity).slice();
  }
  legal(move) {
    return this.variant==='ghost'?ghostLegalMove(this.offsets,move):isTurn(move);
  }
  turn(move) {
    if(!this.legal(move)) return false;
    if(this.variant!=='ghost') return super.turn(move);
    const {offsets,cubical}=ghostApply(this.offsets,move);
    if(cubical&&!super.turn(cubical)) return false;
    this.offsets=offsets;
    return true;
  }
  get solved() {
    return super.solved && (this.variant!=='ghost'||this.offsets.every((a,i)=>a===ghostRest[i]));
  }
  parking() {return {axis:ghostAxis,radians:this.offsets.map(a=>a*Math.PI/180)};}
  align(target=identity) { return this.variant==='ghost'?ghostAlign(this.offsets,target):[]; }
  snapshot(){ return {...super.snapshot(),variant:this.variant,offsets:this.offsets.slice()}; }
}
export const inverse = move => move.offset?{...move,angle:-move.angle}:{...move,direction:-move.direction};
export async function solveShapeMod(snapshot,report=()=>{}) {
  const state=new ShapeModState(snapshot.variant);
  if(!Array.isArray(snapshot.offsets)||snapshot.offsets.length!==3) throw Error('Invalid layer offsets');
  state.offsets=snapshot.offsets.slice();
  const setup=state.align();
  const name=variants[snapshot.variant].name;
  let moves;
  try {
    moves=await solveBarrel(snapshot,(progress,label)=>report(progress===1?.95:progress,label.replaceAll('Barrel Cube',name)));
  } catch(error) {
    throw Error(error.message.replaceAll('Barrel Cube',name),{cause:error});
  }
  const finish=snapshot.variant==='ghost'?ghostAlign(identity,ghostRest):[];
  state.pieces=snapshot.pieces;
  state.centerDirections=snapshot.centerDirections;
  if(state.solved) return [];
  const plan=[...setup,...moves,...finish];
  for(const move of plan) if(!state.turn(move)) throw Error('The planned shape move is physically blocked.');
  if(!state.solved) throw Error('The planned moves did not restore the shell.');
  report(1,name+' solution verified');
  return plan;
}
