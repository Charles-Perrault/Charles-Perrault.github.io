import {average,describe,dot,rotated,split,unit} from '../hexashift/solid.mjs';
const mod=(x,n)=>((x%n)+n)%n,T=2*Math.PI;
const Z=[0,0,1],EPS=1e-7;
export function makePuzzle(variant='regular'){
  const wall=variant==='wall';
  if(!wall&&variant!=='regular')throw Error('Unknown Penta Mixup variant.');
  const N=wall?20:10,step=T/N,H=wall?.6:Math.sin(Math.PI/5),D=wall?.25:Math.sqrt((5-Math.sqrt(5))/40);
  const side=wall?.25:.5;
  const cw=Array.from({length:5},(_,i)=>{
    const a=T/5*(i-(wall?.5:0));return [Math.sin(a),Math.cos(a),0];
  });
  const at=(p,h)=>[p[0],p[1],h];
  const shell=describe([
    {normal:Z,color:6,points:cw.toReversed().map(p=>at(p,H))},
    {normal:[0,0,-1],color:5,points:cw.map(p=>at(p,-H))},
    ...cw.map((a,i)=>{
      const b=cw[(i+1)%5],n=unit([a[1]-b[1],b[0]-a[0],0]);
      return {normal:n,color:wall?[1,0,2,4,3][i]:i,points:[at(b,-H),at(a,-H),at(a,H),at(b,H)]};
    }),
  ]);
  const radial=bodies=>cw.reduce((bodies,n)=>bodies.flatMap(p=>split(p,n,-side)),bodies);
  let solids=[-D,D].reduce((p,d)=>p.flatMap(b=>split(b,Z,d)),[shell]).map(b=>({...b,middle:Math.abs(average(b.vertices)[2])<D}));
  const shifted=(cells,k)=>cells.map(({middle,...body})=>({...middle?rotated(body,Z,k*step):body,middle}));
  const refinements=wall?[1,-1]:[0,1], stageCounts=[];
  for(const k of refinements){
    solids=shifted(shifted(solids,k).flatMap(({middle,...body})=>radial([body]).map(piece=>({...piece,middle}))),-k);
    stageCounts.push(solids.length);
  }
  // The figure hides bodies entirely in each cap, then inverts and
  // removes what is now visible. Keep the complement of that union.
  if(wall)solids=solids.filter(({vertices})=>cw.every(n=>vertices.some(p=>dot(p,n)>-.5+EPS)));
  const pieces=solids.map(({middle,...body},id)=>({...body,id,center:average(body.vertices)}));
  const poses=Array.from({length:2*N},(_,pose)=>{
    const a=(pose%N)*step, c=Math.cos(a),s=Math.sin(a),flip=pose>=N?-1:1;
    return ([x,y,z])=>[c*x-s*y*flip,s*x+c*y*flip,z*flip];
  });
  const poseVector=(p,o)=>poses[o](p);
  function compose(after,before){
    const flip=after>=N;return mod(after%N+(flip?-1:1)*(before%N),N)+N*(Number(flip)^Number(before>=N));
  }
  const moves=[];
  for(let layer=0;layer<3;layer++)for(let k=1;k<N;k++){
    const steps=k>N/2?k-N:k;
    moves.push({kind:'axial',layer,n:Z,angle:steps*step,orientation:k,steps,mod:N,
      label:['D','M','U'][layer]+' '+Math.round(steps*step*180/Math.PI)+'°',inverse:layer*(N-1)+N-1-k});
  }
  for(const [side,n] of cw.entries()){
    const orientation=N+mod(Math.round(2*Math.atan2(n[1],n[0])/step),N);
    moves.push({kind:'side',side,n,angle:Math.PI,orientation,steps:1,label:'ABCDE'[side]+'2',inverse:moves.length});
  }
  const flags=pieces.map(piece=>poses.map(pose=>{
    const vertices=piece.vertices.map(pose);
    return moves.map(m=>{
      if(m.kind==='axial'){
        const z=pose(piece.center)[2];
        return Number((z< -D?0:z>D?2:1)===m.layer);
      }
      const all=vertices.map(p=>dot(p,m.n)+side);
      const min=Math.min(...all),max=Math.max(...all);
      return min< -EPS?(max>EPS?2:1):0;
    });
  }));
  const home=()=>Array(pieces.length).fill(0);
  const solved=s=>s.every(x=>x===0);
  const valid=s=>Array.isArray(s)&&s.length===pieces.length&&s.every(x=>Number.isInteger(x)&&x>=0&&x<2*N);
  function moving(state,move){
    if(!moves[move])return null;
    const live=state.map((o,i)=>flags[i][o][move]);
    return live.includes(2)||!live.includes(1)?null:live;
  }
  function turn(state,move){
    const chosen=moving(state,move);
    return chosen?state.map((o,i)=>chosen[i]?compose(moves[move].orientation,o):o):null;
  }
  const canTurn=(s,m)=>Boolean(moving(s,m));
  const legal=s=>moves.flatMap((_,i)=>canTurn(s,i)?[i]:[]);

  // Local signatures are strengthened by the results of all possible rigid
  // rotations, so equal types remain interchangeable after future turns.
  const types=new Map(), classAt=pieces.map((_,i)=>poses.map((_,o)=>{
    const k=poses.map((_,r)=>flags[i][compose(r,o)].join('')).join('/');
    if(!types.has(k))types.set(k,types.size);
    return types.get(k);
  }));
  const shapeKey=state=>state.map((o,i)=>classAt[i][o]).sort((a,b)=>a-b).join(',');
  const groups=new Map(), frames=classAt.map(row=>{
    const k=row.toSorted((a,b)=>a-b).join(',');
    if(!groups.has(k))groups.set(k,groups.size);
    return groups.get(k);
  });
  const reps=Array.from(groups.values(),id=>frames.indexOf(id));
  const alignment=frames.map((frame,id)=>classAt[reps[frame]].indexOf(classAt[id][0]));
  const homeTypes=new Set(frames.map((frame,i)=>frame+':'+classAt[i][0]));
  const pointers=reps.flatMap((piece,frame)=>classAt[piece].flatMap((signature,o)=>
    homeTypes.has(frame+':'+signature)?[{piece,frame,o}]:[]));
  const pointIndexes=new Map(pointers.map(({frame,o},i)=>[frame+':'+o,i]));
  const homePointers=pieces.map((_,i)=>pointIndexes.get(frames[i]+':'+alignment[i]));
  const statePointers=state=>state.map((o,i)=>pointIndexes.get(frames[i]+':'+compose(o,alignment[i])));
  function loopPermutation(path){
    return Uint16Array.from(pointers,({piece,frame,o})=>{
      for(const m of path){
        const side=flags[piece][o][m];
        if(side===2)throw Error('A purported shape loop would cut a piece.');
        if(side===1)o=compose(moves[m].orientation,o);
      }
      const value=pointIndexes.get(frame+':'+o);
      if(value===undefined)throw Error('A purported loop did not restore the home geometry.');
      return value;
    });
  }
  function nextMixup(state) {
    const frontier=[{state,word:[]}],seen=new Set([shapeKey(state)]);
    for(const {state,word} of frontier){
      const here=legal(state);
      const side=here.find(i=>moves[i].kind==='side');
      if(side!==undefined)return [...word,side];
      for(const move of here){
        const next=turn(state,move), k=shapeKey(next);
        if(seen.has(k))continue;
        seen.add(k);frontier.push({state:next,word:[...word,move]});
      }
    }
    return [];
  }
  return {variant,wall,N,pieces,moves,stageCounts,flags,poseVector,home,solved,valid,moving,turn,canTurn,legal,
    shapeKey,homePointers,statePointers,loopPermutation,nextMixup};
}
