import { cornerSlots, moves, validate } from './model.mjs';

// Okamoto's original Super Floppy (Gentosha), not the imitation that
// permits spinning an edge when neither of its adjacent corners is present.
// https://www.jaapsch.net/puzzles/floppy2.htm
export const superMoves=moves.flatMap((side,i)=>[1,-1,2].map((amount,j)=>
  ({...side,side:i,amount,id:3*i+j,notation:side.label+(amount===2?'2':amount<0?'′':'')})));
export const superInverse=id=>id%3===2?id:id+(id%3===0?1:-1);
const edgeSlots=moves.map(({axis,sign})=>[0,1,2].map(i=>i===axis?sign:0));
export const pockets=[...cornerSlots,...edgeSlots.flatMap(p=>[1,-1].map(y=>[p[0],y,p[2]]))];
const pocketId=new Map(pockets.map((p,i)=>[p.join(),i]));
export const superHome=Object.freeze({corners:Object.freeze([0,1,2,3]),edgeTurns:0});

const identity=[[1,0,0],[0,1,0],[0,0,1]];
export function quarterVector(p,axis,amount){
  const q=p.slice(),a=(axis+1)%3,b=(axis+2)%3;
  for(let i=0;i<((amount%4)+4)%4;i++)[q[a],q[b]]=[-q[b],q[a]];
  return q;
}
const mapping=superMoves.map(({axis,sign,amount})=>pockets.map(p=>p[axis]===sign?
  pocketId.get(quarterVector(p,axis,-sign*amount).join()):pocketId.get(p.join())));
const belongs=(slot,{axis,sign})=>pockets[slot][axis]===sign;

export function canSuperTurn(state,id){
  const move=superMoves[id];
  return Boolean(move&&state.corners.some(slot=>belongs(slot,move)));
}
export function superTurn(state,id){
  if(!canSuperTurn(state,id))throw new RangeError('This side has no corner to turn with it.');
  const {side,amount}=superMoves[id], shift=2*side;
  return {corners:state.corners.map(slot=>mapping[id][slot]),
    edgeTurns:(state.edgeTurns&~(3<<shift))|((((state.edgeTurns>>>shift)&3)+amount+4)%4<<shift)};
}
export function validateSuper(state){
  if(!Array.isArray(state?.corners)||state.corners.length!==4||new Set(state.corners).size!==4||
    !state.corners.every(v=>Number.isInteger(v)&&v>=0&&v<12)||
    !Number.isInteger(state.edgeTurns)||state.edgeTurns<0||state.edgeTurns>255)
    throw new TypeError('Invalid Super Floppy cubie snapshot.');
}
export const superSolved=state=>state.edgeTurns===0&&state.corners.every((p,i)=>p===i);
export const isFlat=state=>state.corners.every(p=>p<4);
export function classicPose(state){
  validate(state);
  const corners=state.corners.map((_,piece)=>state.corners.indexOf(piece));
  const edgeTurns=moves.reduce((sum,_,i)=>sum+(((state.edgeFlips>>i)&1)<<(2*i+1)),0);
  return {corners,edgeTurns};
}

// A single corner has exactly one reachable orientation at each of 12
// pockets. Compute the rigid basis, never infer it from sticker colors.
const bases=cornerSlots.map((_,piece)=>{
  const at=new Array(12), queue=[piece];
  at[piece]=identity;
  for(const slot of queue) for(const move of superMoves){
    if(!belongs(slot,move))continue;
    const next=mapping[move.id][slot], {axis,sign,amount}=move;
    const basis=at[slot].map(v=>quarterVector(v,axis,-sign*amount));
    if(!at[next]){at[next]=basis;queue.push(next);}
    else if(at[next].join()!==basis.join())throw new Error('Ambiguous Super Floppy corner orientation.');
  }
  if(queue.length!==12)throw new Error('Incomplete Super Floppy corner pockets.');
  return at;
});
export function posedPieces(state){
  return [
    {origin:[0,0,0],position:[0,0,0],basis:identity},
    ...edgeSlots.map((origin,i)=>({origin,position:origin,
      basis:identity.map(v=>quarterVector(v,moves[i].axis,-moves[i].sign*((state.edgeTurns>>(2*i))&3)))})),
    ...state.corners.map((slot,i)=>({origin:cornerSlots[i],position:pockets[slot],basis:bases[i][slot]})),
  ];
}
export const shapeCode=corners=>corners.reduce((acc,x)=>acc*12+x,0);
export function cornersOf(code){
  return [Math.floor(code/1728),Math.floor(code/144)%12,Math.floor(code/12)%12,code%12];
}
export function shapeNext(corners,id){
  const move=superMoves[id];
  return corners.some(slot=>belongs(slot,move))?shapeCode(corners.map(slot=>mapping[id][slot])):-1;
}
