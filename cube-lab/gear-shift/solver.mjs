import {apply, faces, isSolved, mod, spinAction, splitAction, validateSnapshot} from './model.mjs';

const banks = ['L','R','U','F'];
const shortest = t=>mod(t+19,40)-19;

export function bankCoefficients(phases) {
  // With [L,R,U,F] bank coefficients, the large-gear equations are
  // R+U+F=b0, R=b1, L+U=b2, L+F=b3 over Z/8. Parity makes
  // 2L=b2+b3+b1−b0 solvable with two choices of L modulo 8.
  const [a,b,c,d]=phases.slice(0,4).map(x=>mod(-x,8));
  const firstL=mod(c+d+b-a,8)/2;
  const big=[firstL,firstL+4].map(l=>[l,b,mod(c-l,8),mod(d-l,8)]);
  // Small gears turn opposite, so their signed targets are +phase.
  // L=s0, L+U+F=s1, R+F=s2, R+U=s3; inverse of 2 modulo 5 is 3.
  const [l,g,h,j]=phases.slice(4);
  const r=mod(3*(h+j+l-g),5);
  const small=[l,r,mod(j-r,5),mod(h-r,5)];
  const both=big.map(candidate=>candidate.map((x,i)=>
    shortest(x+8*mod(2*(small[i]-x),5)))); // inverse of 8 in Z/5 is 2
  const cost=word=>word.reduce((sum,x)=>sum+(x?100+Math.abs(x):0),0);
  return cost(both[0])<=cost(both[1])?both[0]:both[1];
}

export function solveGearShift(snapshot,report=()=>{}) {
  validateSnapshot(snapshot);
  report(.2,'Reading both gear sizes');
  const turns=bankCoefficients(snapshot.phases);
  const pending=banks.flatMap((name,i)=>turns[i]?[{...faces[name],ticks:turns[i]}]:[]);
  // Reuse an already open axis first. Also keep L and R in one split.
  if(snapshot.split!==null)pending.sort((a,b)=>(b.axis===snapshot.split)-(a.axis===snapshot.split));
  let state=snapshot;
  const solution=[];
  const add=command=>{state=apply(state,command);solution.push(command);};
  report(.65,'Coupling matching tooth counts');
  for(const {axis,side,ticks} of pending) {
    if(state.split!==axis) {
      if(state.split!==null)add(splitAction(state.split,null));
      add(splitAction(null,axis));
    }
    add(spinAction(axis,side,ticks));
  }
  if(state.split!==null)add(splitAction(state.split,null));
  if(!isSolved(state))throw new Error('Gear Shift solution failed legal replay.');
  report(1,'Solution verified');
  return solution;
}
