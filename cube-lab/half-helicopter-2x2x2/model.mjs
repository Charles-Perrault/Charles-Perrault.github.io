// Each octant is cut exactly once, by the vertical edge plane matching its
// x,y signs. Quarter face turns carry that seam to other cube edges.
const cubeAxes=[[1,0,0],[0,1,0],[0,0,1]], signs=[-1,1];
const permutations=[[0,1,2],[1,2,0],[2,0,1],[1,0,2],[2,1,0],[0,2,1]];
const frames=[];
for(let i=0;i<6;i++)for(let mask=0;mask<8;mask++){
 const sign=cubeAxes.map((_,j)=>mask&(1<<j)?-1:1);
 if(sign.reduce((x,y)=>x*y)===(i<3?1:-1))frames.push({perm:permutations[i],sign});
}
export function poseVector(p,pose){return p.map((_,j)=>frames[pose].sign[j]*p[frames[pose].perm[j]]);}
const code=points=>points.flat().join(',');
const frameIds=new Map(frames.map((_,i)=>[code(cubeAxes.map(p=>poseVector(p,i))),i]));
const compose=frames.map((_,a)=>frames.map((_,b)=>frameIds.get(code(cubeAxes.map(p=>poseVector(poseVector(p,b),a))))));
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3]);
const mean=points=>points[0].map((_,i)=>points.reduce((x,p)=>x+p[i],0)/points.length);
const unit=p=>p.map(x=>x/Math.hypot(...p));
const colors=[[.89,.21,.27],[.96,.51,.19],[.17,.43,.89],[.16,.63,.31],[.97,.81,.14],[.96,.96,.93]],
 dark=[.07,.086,.106];
export const pieces=signs.flatMap(x=>signs.flatMap(y=>signs.flatMap(z=>[false,true].map(outer=>{
 const triangle=outer?[[x,y],[x,0],[0,y]]:[[0,0],[x,0],[0,y]];
 const vertices=triangle.map(p=>[...p,0]).concat(triangle.map(p=>[...p,z]));
 const center=mean(vertices);
 const panels=[[0,1,2],[3,4,5],[0,1,4,3],[1,2,5,4],[2,0,3,5]];
 const faces=panels.map(indices=>{
  const points=indices.map(i=>vertices[i]);let normal=unit(cross(sub(points[1],points[0]),sub(points[2],points[0])));
  if(dot(normal,sub(points[0],center))<0)normal=normal.map(t=>-t);
  const exterior=cubeAxes.findIndex((_,axis)=>Math.abs(points[0][axis])===1&&points.every(p=>p[axis]===points[0][axis]));
  const color=exterior>=0?colors[exterior*2+Number(points[0][exterior]>0)]:dark;
  return {normal,points,color};
 });
 return {vertices,faces,center,outer};
}))));
export const moves=[];
for(let axis=0;axis<3;axis++)for(const side of signs){
 const normal=cubeAxes[axis].map(v=>v*side), start=moves.length;
 for(const amount of [1,2,-1]){
  let basis=cubeAxes;
  for(let j=0;j<(amount+4)%4;j++)basis=basis.map(p=>{
   const n=cross(normal,p), projection=dot(p,normal);
   return p.map((_,i)=>n[i]+normal[i]*projection);
  });
  moves.push({kind:'face',axis:normal,group:start,amount,label:'XYZ'[axis]+(side<0?'−':'+')+' '+(amount*90)+'°',
   rotation:frameIds.get(code(basis)),radians:amount*Math.PI/2,limit:0,inverse:start+(amount===1?2:amount===2?1:0)});
 }
}
for(let zero=0;zero<3;zero++)for(const a of signs)for(const b of signs){
 const normal=cubeAxes.map((_,i)=>i===zero?0:i===(zero+1)%3?a:b);
 const rotation=frameIds.get(code(cubeAxes.map(p=>p.map((v,i)=>normal[i]*dot(p,normal)-v))));
 const label=['X','Y','Z'].flatMap((name,i)=>normal[i]?[name+(normal[i]<0?'−':'+')]:[]).join('');
 moves.push({kind:'edge',axis:unit(normal),normal,group:moves.length,amount:1,label:label+' 180°',
  rotation,radians:Math.PI,limit:1,inverse:moves.length});
}
const captures=pieces.map(({vertices})=>frames.map((_,pose)=>{
 const transformed=vertices.map(p=>poseVector(p,pose));
 return moves.map(move=>{
  const signs=transformed.map(p=>dot(p,move.normal??move.axis)-move.limit);
  const plus=signs.some(x=>x>0),minus=signs.some(x=>x<0);
  return plus&&minus?2:Number(plus);
 });
}));
export const home=()=>pieces.map(()=>0);
export const solved=state=>state.every(i=>i===0);
export const validState=state=>Array.isArray(state)&&state.length===pieces.length&&state.every(i=>Number.isInteger(i)&&i>=0&&i<24);
export function moving(state,move){
 if(!moves[move])return null;
 const flags=state.map((pose,i)=>captures[i][pose][move]);
 return flags.includes(2)||!flags.includes(1)?null:flags;
}
export const canTurn=(state,move)=>Boolean(moving(state,move));
export const legal=state=>moves.flatMap((_,i)=>canTurn(state,i)?[i]:[]);
export function turn(state,id){
 const flags=moving(state,id);
 return flags?state.map((pose,i)=>flags[i]?compose[moves[id].rotation][pose]:pose):null;
}
export function scramble(state,length,random=Math.random){
 const original=state, path=[];
 for(let i=0;i<length;i++){
  const options=legal(state).filter(id=>moves[id].group!==moves[path.at(-1)]?.group);
  const edges=options.filter(id=>moves[id].kind==='edge');
  const pool=edges.length&&random()<.64?edges:options;
  const next=pool[Math.floor(random()*pool.length)];
  path.push(next);state=turn(state,next);
 }
 if(path.length&&solved(state)){
  const before=path.slice(0,-1).reduce(turn,original);
  path[path.length-1]=legal(before).find(move=>move!==path.at(-1));
 }
 return path;
}
const shapeIds=new Map();
const shapes=pieces.map(({vertices})=>frames.map((_,pose)=>{
 const code=vertices.map(p=>poseVector(p,pose).join(',')).sort().join('/');
 if(!shapeIds.has(code))shapeIds.set(code,shapeIds.size);
 return shapeIds.get(code);
}));
export const shapeKey=state=>state.map((pose,i)=>shapes[i][pose]).sort((a,b)=>a-b).join(',');
export const stateShapes=state=>state.map((pose,i)=>shapes[i][pose]);
export const combine=(after,before)=>compose[after][before];
export const inverse=pose=>compose[pose].indexOf(0);
