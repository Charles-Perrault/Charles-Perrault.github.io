// Skewb Diamond Master and Void Master Diamond, from geometric cut data only.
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
const W=.75,D=W*2/15,C=W/2-D*Math.sqrt(3)/2;
export const axes=[[1,1,1],[-1,1,1],[-1,-1,1],[1,-1,1]].map(v=>({
  normal:unit(v),name:v.map((s,i)=>'XYZ'[i]+(s<0?'−':'+')).join(''),
}));
const faces=[
  [-1,-1,1,'white'],[1,-1,1,'purple'],[1,1,1,'red'],[-1,1,1,'green'],
  [-1,-1,-1,'blue'],[1,-1,-1,'orange'],[1,1,-1,'yellow'],[-1,1,-1,'gray'],
];
const faceNormals=faces.map(a=>a.slice(0,3));
const domain=faces.map(([x,y,z,color])=>{
  const corners=[[x*W,0,0],[0,y*W,0],[0,0,z*W]];
  if(x*y*z<0)corners.reverse();
  return {v:corners,color};
});
const caps=Array.from({length:6},(_,j)=>[0,1,2].map(k=>k===(j>>1)?(j%2?1:-1):0));
const axisCuts=axes.flatMap(({normal:n})=>[-D,D].map(d=>({n,d})));
const capCuts=caps.map(n=>({n,d:C}));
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


function split(initial,planes){
  let chunks=initial;
  for(const {n,d} of planes){
    chunks=chunks.flatMap(poly=>{
      const signed=poly.flatMap(f=>f.v.map(v=>dot(v,n)-d));
      return Math.min(...signed)< -eps&&Math.max(...signed)>eps
        ?[clip(poly,n,d),clip(poly,mul(n,-1),-d)]:[poly];
    });
  }
  return chunks;
}
function center(faces){
  const vertices=unique(faces.flatMap(f=>f.v));
  return mul(vertices.reduce(add,[0,0,0]),1/vertices.length);
}
const level=(p,a)=>{const t=dot(p,axes[a].normal);return t < -D ? 0 : t > D ? 2 : 1;};
const descriptor=(p,voided)=>axes.map((_,j)=>level(p,j)).join('')+
 (voided?caps.map(n=>Number(dot(p,n)>C)).join(''):'');
const slices=split([domain],axisCuts).filter(faces=>faces.some(f=>f.color));
const holeCells=new Set(faceNormals.map(n=>descriptor(mul(n,W/3),false)));
export const poses=[I];
const matKey=m=>m.join(',');
const index=new Map([[matKey(I),0]]);
const exactTurn=axes.map(({normal})=>rotation(normal,2*Math.PI/3).map(Math.round));
for(let r=0;r<poses.length;r++)for(const m of exactTurn){
  const q=times(m,poses[r]);const k=matKey(q);
  if(index.has(k))continue;index.set(k,poses.length);poses.push(q);
}
export const actions=axes.flatMap((_,axis)=>[0,1,2].map(layer=>({axis,layer})));
export const move=id=>({...actions[id>>1],direction:id%2?-1:1});
export const label=id=>{
  const {axis,layer,direction}=move(id);
  const name=axes[axis].name.replace(/[+−]/g,(s)=>layer===0?(s==='+'?'−':'+'):s);
  return name+(layer===1?' middle':' face')+(direction*(layer===0?-1:1)<0?'′':'');
};
const nextRotation=Array.from({length:2*actions.length},(_,id)=>{
  const {axis,direction}=move(id), m=direction===1?exactTurn[axis]:times(exactTurn[axis],exactTurn[axis]);
  return poses.map(q=>index.get(matKey(times(m,q))));
});
export function build(voided=false){
  const puzzle=voided?'master-skewb-diamond-void':'master-skewb-diamond';
  // Remove the eight center cells before the six shallow tip planes split the
  // remaining shell. Discard completely internal cells (no exposed sticker).
  const parts=voided?split(slices.filter(f=>!holeCells.has(descriptor(center(f),false))),capCuts):slices;
  const pieces=parts.filter(f=>f.some(p=>p.color)).map(faces=>({faces,center:center(faces)}));
  const slots=new Map(pieces.map(({center},i)=>[descriptor(center,voided),i]));
  if(slots.size!==pieces.length)throw Error('Ambiguous Diamond cell.');
  const destination=pieces.map(({center})=>poses.map(q=>slots.get(descriptor(apply(q,center),voided))));
  if(destination.some(row=>row.includes(undefined)))throw Error('A rotation broke the Diamond geometry.');
  const layerOf=axes.map((_,axis)=>pieces.map(({center})=>level(center,axis)));
  const home=()=>pieces.map(()=>0);
  const inkNormals=pieces.map(({faces:polys})=>[...new Set(polys.filter(p=>p.color).map(p=>faces.findIndex(f=>f[3]===p.color)))]);
  const normalAfter=poses.map(m=>faceNormals.map(n=>faceNormals.findIndex(h=>apply(m,n).every((x,j)=>h[j]===x))));
  const solved=q=>q.every((r,i)=>destination[i][r]===i&&inkNormals[i].every(n=>normalAfter[r][n]===n));
  function affected(q,id){
    const {axis,layer}=move(id);
    return q.flatMap((r,i)=>layerOf[axis][destination[i][r]]===layer?[i]:[]);
  }
  function turn(q,id){
    const {axis,layer}=move(id), lookup=nextRotation[id];
    return q.map((r,i)=>layerOf[axis][destination[i][r]]===layer?lookup[r]:r);
  }
  const write=poses=>({puzzle,version:1,poses});
  function read(data){
    const q=data?.poses;
    if(data?.puzzle!==puzzle||data.version!==1||!Array.isArray(q)||q.length!==pieces.length||q.some(r=>!Number.isInteger(r)||r<0||r>=poses.length))
      throw Error('Not a valid state for this Diamond variant.');
    if(new Set(q.map((r,i)=>destination[i][r])).size!==q.length)throw Error('Two pieces overlap.');
    return q.slice();
  }
  function group(){
    // Track the destination of every labeled sticker rather than material
    // orientation hidden by a rotationally symmetric single-color cap.
    const base=[], homeStickers=[], byKey=new Map(), encode=(s,n)=>8*s+n;
    for(const [slot,normals] of inkNormals.entries())for(const n of normals){
      const i=homeStickers.length;
      homeStickers.push([slot,n]);base.push(i);byKey.set(encode(slot,n),i);
    }
    const actionMaps=actions.map(({axis,layer},g)=>Uint16Array.from(homeStickers,([slot,n],i)=>{
      if(layerOf[axis][slot]!==layer)return i;
      const r=nextRotation[2*g][0], target=byKey.get(encode(destination[slot][r],normalAfter[r][n]));
      if(target===undefined)throw Error('A Diamond turn destroyed a sticker slot.');
      return target;
    }));
    const pointers=q=>homeStickers.map(([slot,n])=>byKey.get(encode(destination[slot][q[slot]],normalAfter[q[slot]][n])));
    return {base,actionMaps,pointers};
  }
  return {puzzle,pieces,home,solved,affected,turn,write,read,group};
}
export function scramble(length=28,random=Math.random){
  const result=[];
  for(let i=0;i<length;i++){
    const options=nextRotation.map((_,j)=>j).filter(j=>(j>>1)!==(result.at(-1)>>1));
    result.push(options[Math.floor(random()*options.length)]);
  }
  return result;
}
