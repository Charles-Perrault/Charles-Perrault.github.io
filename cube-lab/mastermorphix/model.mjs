const vertices = [[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]];
const triangles = [[1,2,3],[0,3,2],[0,1,3],[0,2,1]];
const palette = [[.96,.76,.13],[.12,.61,.34],[.79,.13,.13],[.12,.34,.78]];
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=v=>{const d=Math.hypot(...v);return v.map(x=>x/d)};
function clip(faces, normal, limit) {
  const result=[], intersections=[];
  let hasOutside=false;
  for (const face of faces) {
    const out=[];
    for(let i=0;i<face.points.length;i++) {
      const a=face.points[i],b=face.points[(i+1)%face.points.length];
      const da=dot(a,normal)-limit,db=dot(b,normal)-limit;
      if(da>1e-9) hasOutside=true;
      if(Math.abs(da)<=1e-9) intersections.push(a);
      if(da<=1e-9) out.push(a);
      if((da < -1e-9 && db > 1e-9)||(da > 1e-9 && db < -1e-9)) {
        const p=a.map((x,j)=>x+(b[j]-x)*da/(da-db)); out.push(p); intersections.push(p);
      }
    }
    if(out.length>=3) result.push({...face,points:out});
  }
  const unique=[];
  for(const p of intersections) if(!unique.some(q=>Math.hypot(...p.map((x,i)=>x-q[i]))<1e-7)) unique.push(p);
  if(hasOutside && unique.length>=3) {
    const center=[0,1,2].map(i=>unique.reduce((sum,p)=>sum+p[i],0)/unique.length);
    const u=norm(unique[0].map((v,i)=>v-center[i])),v=cross(normal,u);
    unique.sort((a,b)=>Math.atan2(dot(a.map((x,i)=>x-center[i]),v),dot(a.map((x,i)=>x-center[i]),u))-Math.atan2(dot(b.map((x,i)=>x-center[i]),v),dot(b.map((x,i)=>x-center[i]),u)));
    result.push({points:unique,color:[.035,.04,.05],outer:false});
  }
  return result;
}
export function createPieces() {
  const pieces=[];
  for(let x=0;x<3;x++) for(let y=0;y<3;y++) for(let z=0;z<3;z++) {
    let faces=triangles.map((t,i)=>({points:t.map(index=>vertices[index].slice()),color:palette[i],outer:true}));
    const cell=[x,y,z];
    for(let axis=0;axis<3;axis++) {
      const normal=[0,0,0]; normal[axis]=1;
      faces=clip(faces,normal,-1+2*(cell[axis]+1)/3);
      faces=clip(faces,normal.map(v=>-v),1-2*cell[axis]/3);
    }
    if(faces.length>=4) pieces.push({cell,faces});
  }
  return pieces;
}
export function rotatePoint(point,axis,turns) {
  const result=point.slice(), a=(axis+1)%3,b=(axis+2)%3;
  for(let t=0;t<(turns+4)%4;t++) {const old=result[a];result[a]=-result[b];result[b]=old;}
  return result;
}
export function turnPieces(pieces,axis,layer,turns) {
  for(const piece of pieces) if(piece.cell[axis]===layer) {
    piece.cell=rotatePoint(piece.cell.map(x=>x-1),axis,turns).map(x=>x+1);
    for(const face of piece.faces) face.points=face.points.map(point=>rotatePoint(point,axis,turns));
  }
}
