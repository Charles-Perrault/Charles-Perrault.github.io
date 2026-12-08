// Coordinate scale: original half-width W=10, cuts D=3, badges CH=9.7.
const axes=[[1,0,0],[0,1,0],[0,0,1]];
const perms=[[0,1,2],[1,2,0],[2,0,1],[1,0,2],[2,1,0],[0,2,1]];
const mats=perms.flatMap((p,i)=>Array.from({length:8},(_,s)=>{
 const signs=p.map((_,k)=>s&(1<<k)?-1:1);
 return signs.reduce((a,b)=>a*b)===(i<3?1:-1)?axes.map((_,j)=>p.map((k,i)=>j===k?signs[i]:0)):null;
}).filter(Boolean));
const frame=(m,p)=>m[0].map((_,i)=>m.reduce((v,col,j)=>v+p[j]*col[i],0));
const key=m=>m.flat().join(',');
const by=new Map(mats.map((m,i)=>[key(m),i]));
export const poseVector=(p,id)=>frame(mats[id],p);
const mult=mats.map(a=>mats.map(b=>by.get(key(b.map(p=>frame(a,p))))));
const inverse=mats.map((_,i)=>mult[i].indexOf(0));
const quarter=axes.map((_,a)=>by.get(key(axes.map(p=>{
 const b=(a+1)%3,c=(a+2)%3,q=p.slice();q[b]=-p[c];q[c]=p[b];return q;
}))));
const rotations=quarter.map(r=>[0,r,mult[r][r],mult[r][mult[r][r]]]);
const sides=[-1,0,1], coord=2/10; // scale to screen size
const gray=[.12,.125,.14], bridgeInk=[.22,.24,.28];
const colors=[[.78,0,0],[1,.5,.04],[0,0,.78],[0,.59,0],[1,1,0],[1,1,1]];
const range=x=>x<0?[-10,-3]:x>0?[3,10]:[-3,3];
function mesh({signs,bounds,kind,paint}){
 const center=bounds.map(([a,b])=>(b+a)*coord/2),faces=[];
 const vertices=bounds[0].flatMap(x=>bounds[1].flatMap(y=>bounds[2].map(z=>[x,y,z])));
 for(let a=0;a<3;a++) for(const [side,s] of [-1,1].entries()){
  const b=(a+1)%3,c=(a+2)%3;
  const normal=axes[a].map(v=>v*s);
  const points=[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>{
   const p=axes[a].map(n=>n*bounds[a][side]);p[b]=bounds[b][u];p[c]=bounds[c][v];return p.map(x=>coord*x);
  });
  faces.push({points,normal,color:paint&&signs[a]===s?colors[a*2+side]:kind==='bridge'?bridgeInk:gray});
 }
 return {signs,kind,center,vertices,faces};
}
const cells=sides.flatMap(x=>sides.flatMap(y=>sides.map(z=>[x,y,z])));
const corners=cells.filter(c=>c.every(Boolean)).map(signs=>mesh({signs,bounds:signs.map(range),kind:'corner',paint:true}));
const edges=cells.filter(c=>c.filter(Boolean).length===2).map(signs=>mesh({signs,bounds:signs.map(range),kind:'edge'}));
const bridge=mesh({bounds:[[0,6],[-9,-3],[-9,-3]],kind:'bridge'});
// Reproduce archived AddCenter; each geometric placement is world +Z.
// The frame follows the positive layer (1). Our negative-moving convention
// means the normalized piece motion is the inverse of that frame turn.
function badgeHomes(){
 let reference=0;const badges=[],commands=[];
 function rotate(axis,step,record=true){
  const r=rotations[axis][step];
  for(const b of badges)if(poseVector(axes[2],b.pose)[axis]===-1)b.pose=mult[inverse[r]][b.pose];
  reference=mult[reference][r];
  if(record)commands.push([axis,step]);
 }
 function add(paint){badges.push({pose:inverse[reference],paint});rotate(0,1);}
 for(const c of [[1,3,0,2],[1,4,0,5],[1,2,0,3],[1,5,0,4]])add(c);
 rotate(1,1);add([5,3,4,2]);rotate(2,2);add([2,4,3,5]);
 for(const [axis,step] of commands.toReversed())rotate(axis,4-step,false);
 return badges;
}
function badge({pose,paint}){
 const bounds=[[-3,3],[-3,3],[3,9.7]];
 const p=mesh({bounds,kind:'badge'});
 // The four triangles in the archive point +X, +Y, -X, -Y in the
 // untransformed badge’s face plane. Bury the return face under the trim.
 p.faces=p.faces.filter(f=>f.normal[2]!==1);
 const v=[[3,-3,9.7],[3,3,9.7],[-3,3,9.7],[-3,-3,9.7]];
 for(let i=0;i<4;i++){
  // The archive has four coplanar sectors and a tiny badge recess.
  p.faces.push({points:[v[i],v[(i+1)%4],[0,0,9.7]].map(q=>q.map(x=>x*coord)),normal:axes[2],color:colors[paint[i]]});
 }
 p.faces=p.faces.map(f=>({...f,normal:poseVector(f.normal,pose),points:f.points.map(q=>poseVector(q,pose))}));
 return {...p,center:poseVector(p.center,pose),vertices:p.vertices.map(q=>poseVector(q,pose)),
  signs:poseVector(axes[2],pose)};
}
export const pieces=[...corners,...badgeHomes().map(badge),...edges,bridge];
export const bridgeId=pieces.length-1;
const region=pieces.map(({vertices})=>mats.map(m=>axes.map((_,a)=>{
 const xs=vertices.map(p=>frame(m,p)[a]);
 const lo=Math.min(...xs),hi=Math.max(...xs);
 return hi<=-3?-1:lo>=-3?1:0;
})));
export const moves=axes.flatMap((axis,axisId)=>[1,2,3].map(steps=>({
 axis,axisId,steps,group:axisId,quarter:steps===1,
 radians:(steps===3?-1:steps)*Math.PI/2,label:['L','D','B'][axisId]+['','2','′'][steps-1],
 inverse:axisId*3+3-steps
})));
export const home=()=>pieces.map(()=>0);
export const solved=state=>state.slice(0,14).every(p=>p===0)&&state[bridgeId]===0;
export function bridgeNext(pose,id){
 const {axisId,steps}=moves[id],r=region[bridgeId][pose][axisId];
 return r===0?null:r===1?pose:mult[rotations[axisId][steps]][pose];
}
export function moving(state,id){
 const m=moves[id];if(!m||bridgeNext(state[bridgeId],id)===null)return null;
 return state.map((p,i)=>region[i][p][m.axisId]===-1);
}
export function turn(state,id){
 const flags=moving(state,id);if(!flags)return null;
 const {axisId,steps}=moves[id], r=rotations[axisId][steps];
 return state.map((p,i)=>flags[i]?mult[r][p]:p);
}
export function scramble(state,length,random=Math.random){
 const plan=[];
 for(let i=0;i<length;i++){
  const options=moves.flatMap((_,id)=>id!==moves[plan.at(-1)]?.inverse&&moving(state,id)&&!(i===length-1&&solved(turn(state,id)))?[id]:[]);
  const id=options[Math.floor(random()*options.length)];plan.push(id);state=turn(state,id);
 }
 return plan;
}
const positions=pieces.slice(0,26).map(({signs})=>mats.map(m=>key(frame(m,signs))));
export function validState(state){
 return Array.isArray(state)&&state.length===27&&state.every(p=>Number.isInteger(p)&&p>=0&&p<24)&&
 new Set(positions.map((p,i)=>p[state[i]])).size===26;
}
const representatives=[[1,1,1],[0,0,1]];
const slots=pieces.slice(0,14).map((piece,i)=>{
 const type=i<8?0:1;
 return {type,match:mats.findIndex(m=>key(frame(m,representatives[type]))===key(piece.signs))};
});
export const markers=state=>slots.map(({type,match},i)=>type*24+mult[state[i]][match]);
export function permutation(id){
 const {axisId,steps}=moves[id];
 return Uint16Array.from({length:48},(_,m)=>{
  const p=m%24,t=m/24|0,where=frame(mats[p],representatives[t]);
  return t*24+(where[axisId]===-1?mult[rotations[axisId][steps]][p]:p);
 });
}
