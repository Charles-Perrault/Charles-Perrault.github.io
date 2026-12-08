// Redi Cube Plus: eight 120° vertex cuts and six 90° axial face caps.
export const I=[1,0,0,0,1,0,0,0,1],eps=1e-7;
export const dot=(a,b)=>a.reduce((s,v,j)=>s+v*b[j],0);
export const sub=(a,b)=>a.map((v,j)=>v-b[j]);
export const mul=(v,k)=>v.map(x=>k*x);
export const add=(a,b)=>a.map((v,j)=>v+b[j]);
export const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
export const unit=v=>mul(v,1/Math.hypot(...v));
export const apply=(m,v)=>[dot(m.slice(0,3),v),dot(m.slice(3,6),v),dot(m.slice(6,9),v)];
export const times=(a,b)=>Array.from({length:9},(_,j)=>a[j-j%3]*b[j%3]+a[j-j%3+1]*b[j%3+3]+a[j-j%3+2]*b[j%3+6]);
export function rotation(n,a) {
  const [x,y,z]=n, c=Math.cos(a), s=Math.sin(a), d=1-c;
  return [c+x*x*d,x*y*d-z*s,x*z*d+y*s,y*x*d+z*s,c+y*y*d,y*z*d-x*s,z*x*d-y*s,z*y*d+x*s,c+z*z*d];
}
const W=.5,A=W*1.30,B=W*.52;
export const axes=[
  ...[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]].map(v=>({normal:unit(v),
    depth:A/Math.sqrt(3),order:3,name:(v[0]>0?'R':'L')+(v[1]>0?'U':'D')+(v[2]>0?'F':'B')})),
  ...[[1,0,0],[0,1,0],[0,0,1]].map((v,i)=>({normal:v,depth:W*1.15,order:4,name:'RUF'[i]})),
];
const domain=[];
for(const [face,name] of ['red','orange','blue','green','yellow','white'].entries()){
  const i=face>>1,s=face%2?1:-1;
  const n=[0,0,0];n[i]=s;
  const u=[0,0,0];u[(i+1)%3]=1;
  const v=cross(n,u);
  const rim=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([j,k])=>add(mul(n,W),add(mul(u,j*W),mul(v,k*W))));
  const crown=[u,v,mul(u,-1),mul(v,-1)].map(q=>add(mul(n,A),mul(q,B)));
  domain.push({v:crown,color:name});
  for(let j=0;j<4;j++){
    const k=(j+1)%4;
    domain.push({v:[rim[j],crown[j],crown[k]],color:name},{v:[rim[j],rim[k],crown[k]],color:name});
  }
}
const vertexKey=p=>p.map(x=>Math.round(x*1e8)).join(',');
const unique=xs=>[...new Map(xs.map(x=>[vertexKey(x),x])).values()];
function clip(body,n,d){
  const next=[],seam=[];
  for(const p of body){
    const v=[];
    for(let k=0;k<p.v.length;k++){
      const a=p.v[k],b=p.v[(k+1)%p.v.length],da=dot(a,n)-d,db=dot(b,n)-d;
      if(da<eps){v.push(a);if(Math.abs(da)<eps)seam.push(a);}
      if((da>eps&&db< -eps)||(db>eps&&da< -eps)){
        const q=add(a,mul(sub(b,a),da/(da-db)));v.push(q);seam.push(q);
      }
    }
    if(v.length>=3)next.push({v,color:p.color});
  }
  const cap=unique(seam);
  if(cap.length>=3){
    const c=mul(cap.reduce(add,[0,0,0]),1/cap.length);
    const u=unit(cross(n,Math.abs(n[0])<.9?[1,0,0]:[0,1,0])),v=cross(n,u);
    const az=q=>Math.atan2(dot(sub(q,c),v),dot(sub(q,c),u));
    cap.sort((a,b)=>az(a)-az(b));next.push({v:cap,color:null});
  }
  return next;
}


let chunks=[domain];
for(const {normal:n,depth} of axes)for(const d of [-depth,depth]){
  chunks=chunks.flatMap(poly=>{
    const signed=poly.flatMap(f=>f.v.map(v=>dot(v,n)-d));
    return Math.min(...signed)< -eps&&Math.max(...signed)>eps
      ?[clip(poly,n,d),clip(poly,mul(n,-1),-d)]:[poly];
  });
}
const layer=(p,axis)=>{const d=dot(p,axes[axis].normal),t=axes[axis].depth;return d < -t ? 0 : d > t ? 2 : 1;};
const key=p=>axes.map((_,a)=>layer(p,a)).join('');
export const pieces=chunks.filter(faces=>faces.some(f=>f.color)).map(faces=>{
  const vertices=unique(faces.flatMap(f=>f.v));
  const center=mul(vertices.reduce(add,[0,0,0]),1/vertices.length);
  return {faces,center};
});
const slots=new Map(pieces.map(({center},i)=>[key(center),i]));
if(slots.size!==pieces.length)throw Error('Ambiguous Redi Plus piece cell.');
export const poses=[I];
const matKey=m=>m.join(',');
const index=new Map([[matKey(I),0]]);
const exactTurn=axes.map(({normal,order})=>rotation(normal,2*Math.PI/order).map(Math.round));
for(let r=0;r<poses.length;r++)for(const m of exactTurn){
  const q=times(m,poses[r]);const k=matKey(q);
  if(index.has(k))continue;
  index.set(k,poses.length);poses.push(q);
}
export const actions=axes.flatMap((_,axis)=>[0,2].map(layer=>({axis,layer})));
export const move=id=>({...actions[id>>1],direction:id%2?-1:1});
export const label=id=>{
  const {axis,layer,direction}=move(id), {name,order}=axes[axis];
  const text=layer===2?name:name.split('').map(c=>({R:'L',L:'R',U:'D',D:'U',F:'B',B:'F'})[c]).join('');
  return text+(order===3?' corner':' face')+(direction*(layer===0?-1:1)<0?'′':'');
};
const transpose=m=>[0,3,6,1,4,7,2,5,8].map(i=>m[i]);
const nextRotation=Array.from({length:2*actions.length},(_,id)=>{
  const {axis,direction}=move(id), m=direction===1?exactTurn[axis]:transpose(exactTurn[axis]);
  return poses.map(q=>index.get(matKey(times(m,q))));
});
const destination=pieces.map(({center})=>poses.map(q=>slots.get(key(apply(q,center)))));
if(destination.some(row=>row.includes(undefined)))throw Error('A rotation broke Redi Plus cut geometry.');
const layerOf=axes.map((_,axis)=>pieces.map(({center})=>layer(center,axis)));
export const home=()=>pieces.map(()=>0);
const colors=['red','orange','blue','green','yellow','white'];
const normals=colors.map((_,j)=>[0,1,2].map(k=>k===(j>>1)?(j%2?1:-1):0));
const stickerNormals=pieces.map(({faces})=>[...new Set(faces.filter(f=>f.color).map(f=>colors.indexOf(f.color)))]);
const normalAfter=poses.map(m=>normals.map(n=>normals.findIndex(h=>apply(m,n).every((x,j)=>h[j]===x))));
// A same-color move within a uniform face is visually solved, even if it
// trades internal labels. The planner may also verify the stronger goal.
export const solved=q=>q.every((r,i)=>stickerNormals[i].every(n=>normalAfter[r][n]===n));
export const labeledSolved=q=>solved(q)&&q.every((r,i)=>destination[i][r]===i);
export function affected(q,id){
  const {axis,layer}=move(id);
  return q.flatMap((r,i)=>layerOf[axis][destination[i][r]]===layer?[i]:[]);
}
export function turn(q,id){
  const {axis,layer}=move(id), lookup=nextRotation[id];
  return q.map((r,i)=>layerOf[axis][destination[i][r]]===layer?lookup[r]:r);
}
export function scramble(length=28,random=Math.random){
  const result=[];
  for(let i=0;i<length;i++){
    const valid=nextRotation.map((_,j)=>j).filter(j=>(j>>1)!==(result.at(-1)>>1));
    result.push(valid[Math.floor(random()*valid.length)]);
  }
  return result;
}
export const write=poses=>({puzzle:'redi-cube-plus',version:1,poses});
export function read(data){
  const q=data?.poses;
  if(data?.puzzle!=='redi-cube-plus'||data.version!==1||!Array.isArray(q)||q.length!==pieces.length||q.some(r=>!Number.isInteger(r)||r<0||r>=poses.length))
    throw Error('Not a valid Redi Cube Plus state.');
  if(new Set(q.map((r,i)=>destination[i][r])).size!==q.length)throw Error('Two pieces overlap.');
  return q.slice();
}
export function group(){
  const base=[],homeStickers=[],byKey=new Map(),encode=(s,n)=>6*s+n;
  for(const [slot,ns] of stickerNormals.entries())for(const n of ns){
    const i=homeStickers.length;
    homeStickers.push([slot,n]);base.push(i);byKey.set(encode(slot,n),i);
  }
  const to=slot=>Array.from(homeStickers,([i,n],k)=>{
    const {axis,layer}=move(slot);
    if(layerOf[axis][i]!==layer)return k;
    const r=nextRotation[slot][0], target=byKey.get(encode(destination[i][r],normalAfter[r][n]));
    if(target===undefined)throw Error('A Redi Plus turn destroyed a sticker slot.');
    return target;
  });
  const actionMaps=actions.map((_,i)=>Uint16Array.from(to(2*i)));
  const pointers=q=>homeStickers.map(([slot,n])=>byKey.get(encode(destination[slot][q[slot]],normalAfter[q[slot]][n])));
  return {base,actionMaps,pointers};
}
