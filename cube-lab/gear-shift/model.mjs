const normalize = vector => vector.map(x=>x/Math.hypot(...vector));
export const axes = ['X','Y','Z'];
export const corners = [
  [1,1,1], [1,-1,-1], [-1,1,-1], [-1,-1,1], // 8-tooth gears
  [-1,-1,-1], [-1,1,1], [1,-1,1], [1,1,-1], // 5-tooth gears
].map((signs,i)=>({
  signs, axis:normalize(signs), teeth:i<4?8:5, direction:i<4?1:-1,
}));
export const faces = {
  L:{axis:0,side:-1}, R:{axis:0,side:1},
  D:{axis:1,side:-1}, U:{axis:1,side:1},
  B:{axis:2,side:-1}, F:{axis:2,side:1},
};
export const mod = (x,n)=>((x%n)+n)%n;
export const createState = ()=>({phases:Array(8).fill(0),split:null});
export const phasesSolved = ({phases})=>phases.every(x=>x===0);
export const isSolved = state=>state.split===null&&phasesSolved(state);

export function affected({split},command,index) {
  if(command.kind!=='spin')return false;
  return split===null||corners[index].signs[split]===command.side;
}

export const splitAction = (from,to)=>({kind:'split',from,to});
export const spinAction = (axis,side,ticks)=>({kind:'spin',axis,side,ticks});
export const invert = action=>action.kind==='split'?splitAction(action.to,action.from):
  spinAction(action.axis,action.side,-action.ticks);
export function apply(state, command) {
  if(command.kind==='split') {
    const {from,to}=command;
    if(from!==state.split || from===to ||
        (from!==null && to!==null) || (to!==null && ![0,1,2].includes(to))) {
      throw new Error('Close the Gear Shift before switching split axes.');
    }
    return {...state,split:to};
  }
  if(command.kind!=='spin'||command.axis!==state.split||
      (state.split===null ? command.side!==0 : ![-1,1].includes(command.side))||
      !Number.isSafeInteger(command.ticks)||command.ticks===0) {
    throw new Error('Choose an engaged set of gears and an integer tooth turn.');
  }
  const {split}=state;
  return {split,phases:state.phases.map((phase,i)=>affected(state,command,i)?
    mod(phase+corners[i].direction*mod(command.ticks,40),corners[i].teeth):phase)};
}
export function validateSnapshot(state) {
  if (!state||![null,0,1,2].includes(state.split)||
      !Array.isArray(state.phases)||state.phases.length!==corners.length||
      state.phases.some((x,i)=>!Number.isInteger(x)||x<0||x>=corners[i].teeth)) {
    throw new Error('Invalid Gear Shift snapshot.');
  }
  if(state.phases.slice(0,4).reduce((a,b)=>a+b,0)%2) {
    throw new Error('The large gears have impossible odd parity.');
  }
}
export function formatMove(command) {
  if(command.kind==='split')return command.to===null?'Reconnect':'Split '+axes[command.to];
  const face=command.axis===null?'All':Object.keys(faces).find(k=>
    faces[k].axis===command.axis&&faces[k].side===command.side);
  return face+' '+(command.ticks<0?'−':'+')+Math.abs(command.ticks);
}

export function planScramble(origin,length,random=Math.random) {
  let split=origin.split, last=null;
  const moves=[];
  for(let i=0;i<length;i++) {
    const options=Object.keys(faces).filter(face=>face!==last);
    const face=options[Math.floor(random()*options.length)];
    const {axis,side}=faces[face];
    if(split!==axis) {
      if(split!==null)moves.push(splitAction(split,null));
      moves.push(splitAction(null,axis));
      split=axis;
    }
    const count=1+Math.floor(random()*20), ticks=random()<.5?count:-count;
    moves.push(spinAction(axis,side,ticks));
    last=face;
  }
  if(split!==null)moves.push(splitAction(split,null));
  return moves;
}
