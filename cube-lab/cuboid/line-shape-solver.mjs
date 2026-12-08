// A one-cubie-wide bar never bends: a cut across the bar spins just that
// cubie, and a perpendicular cut is a rigid rotation of the entire bar.
// Since these rigid turns really may swap slice parities, normalize the
// signed axis first and solve the individual spins afterwards.
import { encodeCuboidTurn } from './mixed-orbit-solver.mjs?v=4';
const axes=[0,1,2];
export const isLineShape=dimensions=>dimensions.length===3&&dimensions.filter(n=>n===1).length>=2;
const point=(axis,sign)=>axes.map(i=>i===axis?sign:0);
const pointKey=p=>p.join(',');
const spin=(p,axis,direction)=>{
  const a=(axis+1)%3,b=(axis+2)%3,r=p.slice();
  r[a]=-direction*p[b];r[b]=direction*p[a];
  return r;
};

function solveUnitCuboid(model,report,packed) {
  const goal=model.homePaint[0], current=model.paint[0], queue=[{paint:current,moves:[]}], seen=new Set([current]);
  for(const {paint,moves} of queue){
    if(paint===goal){
      for(const m of moves)if(!model.turn(m,true))throw Error('Unit Cuboid turn failed physical replay.');
      if(!model.solved)throw Error('Unit Cuboid orientation failed exact replay.');
      report('Exact imported cuboid solution verified.',1);
      return {status:'solved',...(packed?{packedMoves:Uint32Array.from(moves,encodeCuboidTurn)}:{moves})};
    }
    for(const axis of axes)for(const direction of [1,-1]){
      let next=0;
      for(let normal=0;normal<6;normal++){
        const color=paint>>(3*normal)&7;
        const moved=spin(point(normal>>1,normal&1?-1:1),axis,direction), to=moved.findIndex(Boolean);
        next|=color<<(3*(2*to+Number(moved[to]<0)));
      }
      if(!seen.has(next)){
        seen.add(next);queue.push({paint:next,moves:[...moves,{axis,layer:0,direction}]});
      }
    }
  }
  return {status:'invalid',message:'The imported unit cuboid paint is not a rigid orientation.'};
}

export function solveShapeLine(model,report=()=>{},{packed=false}={}){
  if(!isLineShape(model.dimensions))return {status:'unsupported',message:'Not a cuboid bar.'};
  if(model.pieceCount===1)return solveUnitCuboid(model,report,packed);
  const invalid=message=>({status:'invalid',message}), result=[];
  const homeAxis=model.dimensions.findIndex(n=>n>1), limit=model.dimensions[homeAxis]-1;
  const tip=axes.map(i=>model.positions[i][model.pieceCount-1]), axis=tip.findIndex(Boolean);
  if(axis<0||tip.some((v,i)=>i===axis?Math.abs(v)!==limit:v!==0))
    return invalid('An imported cuboid bar does not have a signed longitudinal axis.');
  const direction=Math.sign(tip[axis]);
  for(let id=0;id<model.pieceCount;id++){
    const axial=2*id-limit;
    if(axes.some(i=>model.positions[i][id]!== (i===axis?direction*axial:0)))
      return invalid('The imported pieces do not belong to one rigid bar orientation.');
  }
  const target=pointKey(point(homeAxis,1)), head=point(axis,direction);
  const candidates=[{head,word:[]}], seen=new Set([pointKey(head)]);
  for(const current of candidates){
    if(pointKey(current.head)===target)break;
    const parallel=current.head.findIndex(Boolean);
    for(const axis of axes)if(axis!==parallel)for(const direction of [1,-1]){
      const head=spin(current.head,axis,direction), key=pointKey(head);
      if(!seen.has(key)){
        seen.add(key);candidates.push({head,word:[...current.word,{axis,layer:0,direction}]});
      }
    }
  }
  function apply(move,record=true){
    if(!model.turn(move,true))throw Error('A cuboid bar plan contained an illegal move.');
    if(record)result.push(move);
  }
  const correction=candidates.find(c=>pointKey(c.head)===target);
  for(const move of correction.word)apply(move);
  report('Restoring individual cuboid bar turns…',.2);
  for(let layer=0;layer<model.pieceCount;layer++){
    if(!model.isAtHome(layer)){
      let fixed=false;
      for(const [sign,count] of [[1,1],[-1,1],[1,2]]){
        const move={axis:homeAxis,layer,direction:sign};
        for(let t=0;t<count;t++)apply(move,false);
        if(model.isAtHome(layer)){
          for(let t=0;t<count;t++)result.push(move);
          fixed=true;break;
        }
        for(let t=0;t<count;t++)apply({...move,direction:-sign},false);
      }
      if(!fixed)return invalid('An imported cuboid bar piece has an impossible spin.');
    }
    if(layer%Math.max(1,Math.round(model.pieceCount/20))===0)
      report('Restoring individual cuboid bar turns…',.2+.79*layer/model.pieceCount);
  }
  if(!model.solved)throw new Error('Cuboid bar failed exact pose verification.');
  report('Exact imported cuboid solution verified.',1);
  return {status:'solved',...(packed?{packedMoves:Uint32Array.from(result,encodeCuboidTurn)}:{moves:result})};
}
