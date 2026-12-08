import {I,eps,axes,depth,phases,pieces,rotors,rotation,dot} from './geometry.mjs';
export {axes,depth,phases,pieces};
export const NEUTRAL=4;
// A pose is either home, or a rotation around the one shaft that owns the
// band. Use exact discrete IDs; trig only generates drawing/cut geometry.
const poseId=(axis,stop)=>stop===NEUTRAL?0:1+9*axis+stop;
const fromId=id=>id?[Math.floor((id-1)/9),(id-1)%9]:[-1,NEUTRAL];
export const poses=[I,...axes.flatMap(({normal})=>phases.map(angle=>rotation(normal,angle)))];
export const home=()=>pieces.map(()=>0);
const cache=Array.from({length:poses.length},()=>[]);
export function cut(q,axis){
  const n=axes[axis].normal, ids=[];
  for(let i=0;i<pieces.length;i++){
    const mat=poses[q[i]],rows=cache[q[i]];
    const row=rows[i]??(rows[i]=[]);
    let side=row[axis];
    if(side===undefined){
      const normal=[0,1,2].map(k=>n[0]*mat[k]+n[1]*mat[k+3]+n[2]*mat[k+6]);
      let lo=Infinity,hi=-Infinity;
      for(const p of pieces[i].vertices){const d=dot(p,normal)-depth;lo=Math.min(lo,d);hi=Math.max(hi,d);}
      side=row[axis]=lo < -eps&&hi>eps?-1:Number(hi>eps);
    }
    if(side<0)return null;
    if(side)ids.push(i);
  }
  return ids;
}
export function phase(q,axis){
  const id=q[rotors[axis]];
  if(!id)return NEUTRAL;
  const [owner,stop]=fromId(id);
  return owner===axis?stop:-1;
}
const free=(q,axis,from,ids)=>ids?.length&&ids.every(i=>q[i]===poseId(axis,from));
export function moves(q){
  return axes.flatMap((_,axis)=>{
    const from=phase(q,axis), ids=cut(q,axis);
    if(from<0||!free(q,axis,from,ids))return [];
    return phases.flatMap((_,to)=>to===from?[]:[{axis,from,to}]);
  });
}
export function turn(q,m){
  const axis=m.axis;
  if(!axes[axis]||phase(q,axis)!==m.from||!Number.isInteger(m.to)||m.to===m.from||phases[m.to]===undefined)return null;
  const ids=cut(q,axis);
  if(!free(q,axis,m.from,ids))return null;
  const next=q.slice(), target=poseId(axis,m.to);
  for(const i of ids)next[i]=target;
  return next;
}
export const inverse=m=>({axis:m.axis,from:m.to,to:m.from});
export const key=q=>String.fromCharCode(...q);
export const solved=q=>q.every(x=>!x);
export const angle=m=>{
  const a=phases[m.to]-phases[m.from];
  return Math.atan2(Math.sin(a),Math.cos(a));
};
export const label=m=>axes[m.axis].name+' '+(Math.round(phases[m.to]*180/Math.PI))+'°';
const homeCuts=axes.map((_,axis)=>cut(home(),axis));
export const write=poses=>({puzzle:'eight-birdies-bandaged-snub-cube',version:1,poses});
export function read(data){
  const q=data?.poses;
  if(data?.puzzle!=='eight-birdies-bandaged-snub-cube'||data.version!==1||!Array.isArray(q)||q.length!==pieces.length)
    throw Error('Not an 8 Birdies Bandaged Snub Cube state.');
  for(const [i,id] of q.entries()){
    if(!Number.isInteger(id)||id<0||id>=poses.length)throw Error('Invalid birdie pose.');
    if(!id)continue;
    const [a,f]=fromId(id);
    if(f===NEUTRAL||!homeCuts[a].includes(i)||q[rotors[a]]!==id)throw Error('Invalid state: a band is separated from its shaft.');
  }
  return q.slice();
}
