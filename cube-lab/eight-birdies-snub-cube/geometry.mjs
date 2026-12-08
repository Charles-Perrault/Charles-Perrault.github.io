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

// Generate the oriented snub cube's 24 vertices by signed cyclic
// coordinate permutations; discover every face by its supporting plane.
const W=.55;
function positiveRoot(a,b){
  let lo=0,hi=1;
  for(let i=0;i<55;i++){const x=(lo+hi)/2;if(x*x*x+a*x<b)lo=x;else hi=x;}
  return (lo+hi)/2;
}
const a=W*positiveRoot(3,1), b=W*positiveRoot(2,1), c=W;
const t=(a+b+c)/3, q=(b+2*c)/3, p=b/3;
const m=(a+b)/2,n=(b+c)/2,o=(c+a)/2;
const vertices=[];
for(const [vs,parity] of [[[[b,a,c],[c,b,a],[a,c,b]],1],[[[a,b,c],[c,a,b],[b,c,a]],-1]])for(const v of vs)
 for(const x of [1,-1])for(const y of [1,-1])vertices.push([v[0]*x,v[1]*y,v[2]*x*y*parity]);
function hull(){
  const faces=new Map();
  for(let i=0;i<vertices.length;i++)for(let j=i+1;j<vertices.length;j++)for(let k=j+1;k<vertices.length;k++){
    const v=vertices[i], axis=cross(sub(vertices[j],v),sub(vertices[k],v));
    if(Math.hypot(...axis)<eps)continue;
    const n=unit(axis),d=dot(n,v), gaps=vertices.map(u=>dot(n,u)-d);
    if(Math.min(...gaps)<-eps&&Math.max(...gaps)>eps)continue;
    const face=gaps.flatMap((g,k)=>Math.abs(g)<eps?[k]:[]);
    const outward=d<0?mul(n,-1):n;
    const rim=face.map(i=>vertices[i]);
    const center=mul(rim.reduce(add,[0,0,0]),1/rim.length), u=unit(sub(rim[0],center)),v2=cross(outward,u);
    const polar=v=>Math.atan2(dot(sub(v,center),v2),dot(sub(v,center),u));
    rim.sort((a,b)=>polar(a)-polar(b));
    faces.set(face.join(','),{v:rim,color:'shell'});
  }
  return [...faces.values()];
}
export const surface=hull();
export const axes=vertices.map((v,i)=>({normal:unit(v),name:'V'+String(i+1)}));
export const depth=c*c/Math.hypot(a,b,c);
function archiveAngle(to){
  const axis=[c,-a,b], ref=cross(axis,[c,b,a]);
  return Math.acos(dot(ref,cross(axis,to))/dot(ref,ref));
}
export const A1=archiveAngle([c,-b,-a]);
export const A2=archiveAngle([b,a,c]);
export const phases=[-3*A2,-2*A2,-A2,-A1,0,A1,A2,2*A2,3*A2];
const vertexKey=p=>p.map(x=>Math.round(x*1e8)).join(',');
const unique=xs=>[...new Map(xs.map(x=>[vertexKey(x),x])).values()];
export function clip(body,n,d){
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


const byMask=(p)=>axes.map(({normal})=>Number(dot(p,normal)>depth+eps)).join('');
function cells(radius){
  let chunks=[surface.map(f=>({...f,v:f.v.map(p=>mul(p,radius))}))];
  for(const {normal:n} of axes){
    chunks=chunks.flatMap(part=>{
      const ds=part.flatMap(f=>f.v.map(v=>dot(n,v)-depth));
      return Math.min(...ds) < -eps && Math.max(...ds)>eps
        ?[clip(part,n,depth),clip(part,mul(n,-1),-depth)]:[part];
    });
  }
  return chunks.map(faces=>{
    const vertices=unique(faces.flatMap(f=>f.v));
    const center=mul(vertices.reduce(add,[0,0,0]),1/vertices.length);
    return {faces,vertices,center};
  });
}
// One assembly sector is determined from the three exposed vertices,
// three edge-region anchors, and three recessed cap anchors. The other
// colors are its rigid half-turn images in the tetrahedral color layout.
const outerSamples=[[a,-b,c],[b,-c,a],[c,-a,b],
  [o,-n,-m],[n,m,o],[-m,-o,n],
  [.95*c,-.95*b,-.95*a],[.95*b,.95*a,.95*c],[-.95*a,-.95*c,.95*b]];
// Eight recessed triangle regions fill the corresponding shell gaps.
const innerSamples=[[p,-t,-q],[-q,-p,t],[t,q,p],[-t,p,q],[q,t,-p],[-p,-q,-t],[-t,-t,-t],[t,-t,t]];
const outer=cells(1), inner=cells(.95);
const select=(body,samples)=>{
  const keys=new Set(samples.map(byMask));
  return body.filter(x=>keys.has(byMask(x.center)));
};
const central='0'.repeat(axes.length);
const chosenInner=innerSamples.map(p=>mul(p,.95));
const seed=[...select(outer,outerSamples),...select(inner,chosenInner).filter(x=>byMask(x.center)!==central)];
const sectors=[['black',[1,1,1]],['blue',[-1,-1,1]],['yellow',[1,-1,-1]],['white',[-1,1,-1]]];
function paint(part,color,sign){
  const {faces,vertices,center}=part;
  const transform=p=>p.map((x,i)=>x*sign[i]);
  return {faces:faces.map(f=>({...f,color,v:f.v.map(transform)})),
    vertices:vertices.map(transform),center:transform(center),color};
}
export const pieces=sectors.flatMap(([color,sign])=>seed.map(part=>paint(part,color,sign)));
export const rotors=axes.map(({normal:n})=>pieces.findIndex(p=>p.vertices.some(v=>
  Math.abs(dot(v,n)-Math.hypot(a,b,c))<eps)));
const core=inner.find(x=>byMask(x.center)===central);
const coreSamples=sectors.flatMap(([color,sign])=>chosenInner.filter(p=>byMask(p)===central)
 .map(p=>({p:p.map((x,i)=>x*sign[i]),color})));
pieces.push({...core,faces:core.faces.map(f=>{
  const n=unit(cross(sub(f.v[1],f.v[0]),sub(f.v[2],f.v[0]))),d=dot(n,f.v[0]);
  const found=f.color&&coreSamples.find(({p})=>Math.abs(dot(n,p)-d)<eps);
  return {...f,color:found?.color??null};
}),color:'dark'});
