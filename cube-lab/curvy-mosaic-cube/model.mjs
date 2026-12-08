// Procedural pillowed cube and four diagonal cut tiers. Distances are taken
// from the archived puzzle's published mechanical definition.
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
const W=.5,A=W*1.2,B=W*2-A;
export const axes=[[-1,-1,-1],[1,1,-1],[1,-1,1],[-1,1,1]].map(v=>({
  normal:unit(v),name:(v[0]>0?'R':'L')+(v[1]>0?'U':'D')+(v[2]>0?'F':'B'),
}));
const tiers=[-1,-.6,.6,1].map(v=>v/Math.sqrt(3));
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
for(const {normal:n} of axes)for(const d of tiers){
  chunks=chunks.flatMap(poly=>{
    const signed=poly.flatMap(f=>f.v.map(v=>dot(v,n)-d));
    return Math.min(...signed)< -eps&&Math.max(...signed)>eps
      ?[clip(poly,n,d),clip(poly,mul(n,-1),-d)]:[poly];
  });
}
const layer=(p,axis)=>tiers.filter(q=>dot(p,axes[axis].normal)>q).length;
export const pieces=chunks.filter(faces=>faces.some(f=>f.color)).map(faces=>{
  // Use the cut cell's intrinsic vector of half-space region indices to
  // identify geometry after an exact cube rotation; no centroid matching.
  const vertices=unique(faces.flatMap(f=>f.v));
  const center=mul(vertices.reduce(add,[0,0,0]),1/vertices.length);
  return {faces,center};
});
const slotKey=p=>axes.map((_,axis)=>layer(p,axis)).join('');
const slots=new Map(pieces.map(({center},i)=>[slotKey(center),i]));
if(slots.size!==pieces.length)throw Error('Ambiguous Mosaic piece slot.');
export const poses=[I];
const matKey=m=>m.join(',');
const index=new Map([[matKey(I),0]]);
const exactTurn=axes.map(({normal})=>rotation(normal,2*Math.PI/3).map(Math.round));
for(let r=0;r<poses.length;r++)for(const m of exactTurn){
  const q=times(m,poses[r]);const k=matKey(q);
  if(index.has(k))continue;
  index.set(k,poses.length);poses.push(q);
}
export const actions=axes.flatMap((_,axis)=>[0,1,3,4].map(layer=>({axis,layer})));
export function move(id){return {...actions[id>>1],direction:id%2?-1:1};}
export const label=id=>{
  const {axis,layer,direction}=move(id), name=axes[axis].name;
  const corner=layer<2?name.split('').map(c=>({R:'L',L:'R',U:'D',D:'U',F:'B',B:'F'})[c]).join(''):name;
  return corner+(layer===1||layer===3?' inner':' tip')+(direction*(layer<2?-1:1)<0?'′':'');
};
export const nextRotation=Array.from({length:2*actions.length},(_,id)=>{
  const {axis,direction}=move(id), m=direction===1?exactTurn[axis]:times(exactTurn[axis],exactTurn[axis]);
  return poses.map(q=>index.get(matKey(times(m,q))));
});
const destination=pieces.map(({center})=>poses.map(q=>slots.get(slotKey(apply(q,center)))));
if(destination.some(row=>row.includes(undefined)))throw Error('A rotation broke the cut geometry.');
const layerOf=axes.map((_,axis)=>pieces.map(({center})=>layer(center,axis)));
export const home=()=>pieces.map(()=>0);
export const solved=q=>q.every(n=>n===0);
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
export const write=poses=>({puzzle:'curvy-mosaic-cube',version:1,poses});
export function read(data){
  const q=data?.poses;
  if(data?.puzzle!=='curvy-mosaic-cube'||data.version!==1||!Array.isArray(q)||q.length!==pieces.length||q.some(r=>!Number.isInteger(r)||r<0||r>=poses.length))
    throw Error('Not a valid Curvy Mosaic Cube state.');
  if(new Set(q.map((r,i)=>destination[i][r])).size!==q.length)throw Error('Two pieces overlap.');
  return q.slice();
}
// A pointer is one oriented slot, where orientation is an exact integer
// rotation. Close only the pointers reachable from real home pieces.
export function group(){
  const nodes=[], byKey=new Map(), encode=(s,r)=>24*s+r;
  const intern=(s,r)=>{
    const k=encode(s,r);
    if(!byKey.has(k)){byKey.set(k,nodes.length);nodes.push([s,r]);}
    return byKey.get(k);
  };
  const base=home().map((r,s)=>intern(s,r));
  const cols=actions.map(()=>[]);
  for(let p=0;p<nodes.length;p++)for(const [g,{axis,layer}] of actions.entries()){
    const [slot,r]=nodes[p], id=2*g;
    if(layerOf[axis][slot]!==layer){cols[g].push(p);continue;}
    cols[g].push(intern(destination[slot][nextRotation[id][0]],nextRotation[id][r]));
  }
  const actionMaps=cols.map(x=>Uint16Array.from(x));
  return {base,actionMaps,pointers:q=>q.map((r,i)=>byKey.get(encode(destination[i][r],r)))};
}
