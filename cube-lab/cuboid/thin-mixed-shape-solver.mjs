// A thin odd/even panel may exchange lattice parity when its only slice
// is quarter-turned. Such a turn is a whole rigid rotation, which can
// be conjugated to the end of a witness. Try the 24 possible rigid
// target orientations, solve the fixed lattice, then undo the orientation.
import { encodeCuboidTurn, solveMixedShapeModel } from './mixed-orbit-solver.mjs?v=4';
import { restoreShapeWorkerSnapshot } from './shape-state-io.mjs?v=1';

const axes=[0,1,2];
const basisHome=[[1,0,0],[0,1,0],[0,0,1]];
const basisKey=b=>b.flat().join(',');
export const isMixedThinPanel=dimensions=>Array.isArray(dimensions)&&dimensions.length===3&&
  dimensions.filter(n=>n===1).length===1&&dimensions.filter(n=>n%2===0).length===1;

function quarter(p,axis,direction){
  const a=(axis+1)%3,b=(axis+2)%3,r=p.slice();
  r[a]=-direction*p[b];r[b]=direction*p[a];
  return r;
}
function orientations(dimensions){
  const singleton=dimensions.indexOf(1), minority=dimensions.findIndex(n=>n%2===0);
  const queue=[{basis:basisHome,word:[]}],seen=new Set([basisKey(basisHome)]);
  for(const {basis,word} of queue)for(const intrinsic of [singleton,minority]){
    const axis=basis[intrinsic].findIndex(Boolean);
    for(const direction of [1,-1]){
      const next=basis.map(p=>quarter(p,axis,direction)),key=basisKey(next);
      if(seen.has(key))continue;
      seen.add(key);queue.push({basis:next,word:[...word,{axis,direction}]});
    }
  }
  if(queue.length!==24)throw new Error('Thin Cuboid rigid orientations are incomplete.');
  return queue;
}
const applyBasis=(p,b)=>axes.map(i=>p[0]*b[0][i]+p[1]*b[1][i]+p[2]*b[2][i]);
function normalMap(basis){
  return Array.from({length:6},(_,id)=>{
    const a=id>>1,to=basis[a].findIndex(Boolean),sg=id&1?-1:1;
    return 2*to+Number(sg*basis[a][to]<0);
  });
}
function modelFrom(dimensions,positions,paint){
  return restoreShapeWorkerSnapshot({format:'cubelab-cuboid-pose-transfer-v1',dimensions,positions,paint});
}
function rotateHome(model,basis,keepLabels){
  const {dimensions,pieceCount,homePaint}=model, [nx,ny,nz]=dimensions;
  const normal=normalMap(basis), reverse=axes.map(i=>basis.findIndex(p=>p[i]));
  const rotated=reverse.map(i=>dimensions[i]), positions=axes.map(()=>new Int16Array(pieceCount)), paint=new Uint32Array(pieceCount);
  let homeId=0;
  for(let a=0;a<nx;a++)for(let b=0;b<ny;b++)for(let c=0;c<nz;c++,homeId++){
    const homePos=applyBasis([2*a-nx+1,2*b-ny+1,2*c-nz+1],basis);
    const [i,j,k]=homePos.map((v,a)=>(v+rotated[a]-1)/2);
    const target=keepLabels?homeId:(i*rotated[1]+j)*rotated[2]+k;
    for(const axis of axes)positions[axis][target]=keepLabels?homePos[axis]:model.positions[axis][homeId];
    let colorMask=0;
    for(let f=0;f<6;f++){
      const color=(keepLabels?homePaint[homeId]:model.paint[homeId])>>(3*f)&7;
      if(!color)continue;
      if(keepLabels)colorMask|=color<<(3*normal[f]);
      else colorMask|=(1+normal[color-1])<<(3*f);
    }
    paint[target]=colorMask;
  }
  return modelFrom(keepLabels?dimensions:rotated,positions,paint);
}

export function solveThinMixedPanel(model,report=()=>{},{packed=false}={}){
  if(!isMixedThinPanel(model.dimensions))return {status:'unsupported',message:'Not a mixed-parity thin panel.'};
  const {dimensions}=model, candidates=orientations(dimensions).filter(({basis})=>
    axes.every(i=>model.parity[i]===((dimensions[basis.findIndex(p=>p[i])]-1)&1)));
  for(const [i,{basis,word}] of candidates.entries()){
    report('Matching a legal rigid thin-panel frame…',.03+i*.05/candidates.length);
    let equivalent;
    try{equivalent=rotateHome(model,basis,false);}
    catch(error){continue;} // Individual proper poses must also agree in this frame.
    const plan=solveMixedShapeModel(equivalent,(message,p)=>report(message,.08+.88*(p??0)),
      {packed,normalizedThin:true});
    if(plan.status!=='solved')continue;
    // Stable model solved all recolored labels exactly in the rotated
    // rectangular home. Rebuild that known endpoint with the originals'
    // colors and IDs, then physically reverse the legal rigid rotations.
    const endpoint=rotateHome(model,basis,true), finish=[];
    for(const {axis,direction} of word.slice().reverse()){
      const levels=endpoint.levels(axis);
      if(endpoint.factor(axis,levels)!==1)throw new Error('Rigid thin-panel rotation cannot be reversed.');
      for(let layer=0;layer<levels.length;layer++){
        const move={axis,layer,direction:-direction};
        if(!endpoint.turn(move,true))throw new Error('Thin Cuboid rigid replay failed legality.');
        finish.push(move);
      }
    }
    if(!endpoint.solved)throw new Error('Thin Cuboid rigid replay failed its exact home pose.');
    report('Exact imported cuboid solution verified.',1);
    if(!packed)return {status:'solved',moves:[...plan.moves,...finish]};
    const output=new Uint32Array(plan.packedMoves.length+finish.length);
    output.set(plan.packedMoves);output.set(Uint32Array.from(finish,encodeCuboidTurn),plan.packedMoves.length);
    return {status:'solved',packedMoves:output};
  }
  return {status:'invalid',message:'The imported thin Cuboid matches no reachable rigid lattice and centerline pose.'};
}
