import {axes,home,inverse,options,pieces,product,qangle,solved,turn,transform,depth,capture} from './model.mjs';
import {dot,key,rotate} from './solid.mjs';
const codes=p=>key(p);
const base=home();
export const setup=[{axis:0,layer:1,steps:1},{axis:0,layer:-1,steps:1}];
export const settled=setup.reduce(turn,base);
const generators=axes.flatMap(({id:axis})=>[-1,1].flatMap(layer=>[2,-2].map(steps=>({axis,layer,steps}))));
const rotor=m=>qangle(axes[m.axis].n,m.steps*Math.PI/3);
const rotations=[[1,0,0,0]],byRotation=new Map([[codes(rotations[0]),0]]);
for(const q of rotations)for(const gen of generators){
  const target=product(rotor(gen),q),k=codes(target);
  if(!byRotation.has(k)){byRotation.set(k,rotations.length);rotations.push(target);}
}
if(rotations.length!==12)throw Error('Invalid order of tetrahedral rotations.');
const N=rotations.length;
const signatures=pieces.map(({vertices},i)=>rotations.map(q=>axes.map(({n})=>{
  const pose=product(q,settled[i]);
  const positions=vertices.map(v=>dot(transform(v,pose),n));
  for(const sign of [-1,1]){
    const h=sign*depth,a=positions.some(d=>d>h+1e-8),b=positions.some(d=>d<h-1e-8);
    if(a&&b)throw Error('A tetrahedral frame straddled an aligned cut.');
  }
  return positions.some(d=>d>depth+1e-8)?'1':positions.some(d=>d< -depth-1e-8)?'-':'0';
}).join('')));
const types=[],frames=[],bases=[];
const rank=q=>byRotation.get(codes(q));
for(const [i,signs] of signatures.entries()){
  let type=types.findIndex(slots=>slots.includes(signs[0]));
  if(type<0){type=types.length;types.push(signs);}
  const from=types[type].indexOf(signs[0]), init=rotations[from];
  bases.push(type*N+from);
  frames.push(rotations.map(q=>type*N+rank(product(q,init))));
}
if(new Set(bases).size!==pieces.length)throw Error('Unexpected duplicated settled Hexashift region.');
const L=types.length*N;
const reference=pieces.map((p,i)=>rotations.map(q=>product(q,settled[i])));
const lookup=reference.map((qs,i)=>new Map(qs.map((q,j)=>[codes(q),frames[i][j]])));
function toReference(state){
  const points=state.map((q,i)=>lookup[i].get(codes(q)));
  return points.some(v=>v===undefined)?null:Uint16Array.from(points);
}
const moves=generators.map(m=>Uint16Array.from({length:L},(_,pos)=>{
  const type=Math.floor(pos/N),r=pos%N;
  const side=m.layer>0?'1':'-';
  if(types[type][r][m.axis]!==side)return pos;
  return type*N+rank(product(rotor(m),rotations[r]));
}));
for(const [i,g] of moves.entries())if(new Set(g).size!==g.length||g.some((v,j)=>moves[i^1][v]!==j))throw Error('Invalid tetrahedral move permutation.');
export const groupModel={types,bases,moves};

// A full aligned state occupies all 42 distinct cells. The proof below
// over-approximates state space by placing any congruent family member (and
// either possible orientation) in each slot. A "witness" is an occupied
// slot whose body straddles the tested nonpivot cut for EVERY replacement.
export function certifyLockedPhases(){
  const occupancy=new Map();
  for(const [i,qs] of reference.entries())for(const [r,q] of qs.entries()){
    const type=Math.floor(frames[i][r]/N),slot=types[type][frames[i][r]%N], k=type+':'+slot;
    if(!occupancy.has(k))occupancy.set(k,{slot,vertices:[]});
    occupancy.get(k).vertices.push(pieces[i].vertices.map(v=>transform(v,q)));
  }
  if(occupancy.size!==pieces.length)throw Error('Aligned slot coverage changed.');
  for(const {id:axis,n:pivot} of axes)for(const bits of [1,2,3]){
    for(const {id:other,n} of axes)if(other!==axis)for(const side of [-1,1]){
      const owns=(slot,layer)=>slot[axis]===(layer>0?'1':'-');
      const blocked=[...occupancy.values()].some(({slot,vertices})=>vertices.every(body=>{
        const active=(bits&1)&&owns(slot,1)||(bits&2)&&owns(slot,-1);
        const ds=body.map(v=>side*dot(active?rotate(v,pivot,Math.PI/3):v,n)-depth);
        return ds.some(d=>d>1e-8)&&ds.some(d=>d<-1e-8);
      }));
      if(!blocked)throw Error('No universal lock witness for move phase '+[axis,bits,other,side]);
    }
  }
  return 72;
}

export function alignment(state){
  let started=toReference(state);
  if(started)return {reference:started,moves:[],state};
  for(const {id:axis} of axes){
    if(!capture(state,{axis,layer:1})||!capture(state,{axis,layer:-1}))continue;
    for(const a of [0,1,-1])for(const b of [0,1,-1]){
      if(!a&&!b)continue;
      const plan=[{axis,layer:1,steps:a},{axis,layer:-1,steps:b}].filter(m=>m.steps);
      const next=plan.reduce(turn,state);
      const reference=next&&toReference(next);
      if(reference)return {reference,moves:plan,state:next};
    }
  }
  throw Error('This Hexashift position did not match any aligned cut phase.');
}

const pointType=x=>Math.floor(x/N);
const cell=x=>types[pointType(x)][x%N];
const inv=w=>w.toReversed().map(m=>m^1);
const composeCycleSeeds=[
  [[0,6,1,7,8],5],
  [[0,11,4,10,1,11,5,10],2],
  [[0,6,1,7],20],
  [[0,6,1,7,15],5],
];
const sym=(id,p)=>id*N+(p%N);
let tables;
export function compile(){
  if(tables)return tables;
  return tables=composeCycleSeeds.map(([repeat,k],family)=>{
    const word=Array.from({length:k},()=>repeat).flat(), action=i=>word.reduce((p,g)=>moves[g][p],i);
    const changed=Array.from({length:L},(_,i)=>i).filter(i=>i!==action(i));
    const a=changed[0],b=action(a),c=action(b);
    if(new Set(changed.map(cell)).size!==3||changed.some(i=>pointType(i)!==family||action(action(action(i)))!==i))
      throw Error('Hexashift family move is not an isolated three-cycle.');
    const encode=(x,y,z)=>x*N*N+y*N+z;
    const home=encode(a%N,b%N,c%N);
    const queue=[home], prev=new Int8Array(N*N*N).fill(-1);
    prev[home]=moves.length;
    for(const curr of queue){
      const x=Math.floor(curr/(N*N)),y=Math.floor(curr/N)%N,z=curr%N;
      for(const [g,p] of moves.entries()){
        const next=encode(p[sym(family,x)]%N,p[sym(family,y)]%N,p[sym(family,z)]%N);
        if(prev[next]>=0)continue;
        prev[next]=g;queue.push(next);
      }
    }
    const dimension=N/new Set(types[family]).size;
    if(queue.length!==N*(N-dimension)*(N-2*dimension))throw Error('Incomplete oriented Hexashift triple orbit.');
    function cycle(a,b,c){
      const pos=encode(a%N,b%N,c%N);
      if(prev[pos]<0)throw Error('The requested Hexashift cycle overlaps a piece.');
      const undo=[];
      for(let curr=pos;curr!==home;){
        const g=prev[curr]^1,p=moves[g];
        undo.push(g);
        curr=encode(p[sym(family,Math.floor(curr/(N*N)))]%N,p[sym(family,Math.floor(curr/N)%N)]%N,p[sym(family,curr%N)]%N);
      }
      return [...undo,...word,...inv(undo)];
    }
    return {size:queue.length,cycle};
  });
}

export function solveHexashift(state,report=()=>{}){
  if(state?.length!==pieces.length||!state.every(q=>Array.isArray(q)&&q.length===4&&q.every(Number.isFinite)&&Math.abs(Math.hypot(...q)-1)<1e-7))
    throw Error('Invalid Hexashift snapshot.');
  if(solved(state))return [];
  for(const first of options(state,true)){
    const a=turn(state,first);
    if(solved(a))return [first];
    for(const second of options(a,true)){
      if(second.axis===first.axis&&second.layer===first.layer)continue;
      if(solved(turn(a,second)))return [first,second];
    }
  }
  const a=alignment(state);
  if(a.reference.some((p,i)=>pointType(p)!==pointType(bases[i]))||new Set(Array.from(a.reference,p=>pointType(p)+':'+cell(p))).size!==bases.length)
    throw Error('Invalid Hexashift piece occupancy.');
  report(.15,'Cuts aligned');
  const tables=compile();
  let pos=a.reference,middle=[];
  const apply=word=>{
    for(const g of word){
      pos=pos.map(p=>moves[g][p]);
      if(middle.at(-1)===(g^1))middle.pop();
      else if(middle.at(-1)===g)middle[middle.length-1]^=1;
      else middle.push(g);
    }
  };
  for(const [family,{cycle}] of tables.entries()){
    const targets=pieces.flatMap((_,i)=>pointType(bases[i])===family?[i]:[]);
    const unsettled=new Set(targets);
    for(const i of targets){
      unsettled.delete(i);
      const source=pos[i],dest=bases[i];
      if(cell(source)===cell(dest))continue;
      const helper=[...unsettled].find(j=>cell(bases[j])!==cell(source));
      if(helper===undefined)throw Error('Unreachable odd Hexashift permutation.');
      apply(cycle(source,dest,bases[helper]));
    }
    const defects=targets.filter(i=>pos[i]!==bases[i]),sink=defects.pop();
    for(const i of defects){
      const bridge=targets.find(k=>k!==i&&k!==sink);
      apply([...cycle(pos[i],bases[bridge],bases[sink]),...inv(cycle(bases[i],bases[bridge],bases[sink]))]);
    }
    if(targets.some(i=>pos[i]!==bases[i]))throw Error('The aligned Hexashift residue is not solved.');
    report(.2+(family+1)*.15,'Solving piece family '+(family+1));
  }
  const plan=[...a.moves,...middle.map(g=>generators[g]),...setup.toReversed().map(inverse)];
  let replay=state;
  for(const m of plan){
    replay=turn(replay,m);if(!replay)throw Error('Hexashift solution encountered a blocked cut.');
  }
  if(!solved(replay))throw Error('Hexashift replay did not verify.');
  report(1,'Solution verified');
  return plan;
}
