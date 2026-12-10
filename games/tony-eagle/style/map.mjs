import { Matrix4, Vector3, Quaternion, BoxGeometry } from './vendor/three.module.js';

export function compileMap(scene) {
  const nodes=new Map(scene.nodes.map(n=>[n.id,n])), world=new Map(), cells=new Map(), size=3;
  const pose=id=>{
    if(world.has(id))return world.get(id);
    const n=nodes.get(id);
    if(!n)return new Matrix4();
    const m=new Matrix4().compose(new Vector3(n.position[0],n.position[1],-n.position[2]),new Quaternion(-n.quaternion[0],-n.quaternion[1],n.quaternion[2],n.quaternion[3]),new Vector3(...n.scale));
    if(nodes.has(n.parent))m.premultiply(pose(n.parent));
    world.set(id,m);return m;
  };
  const key=(x,z)=>(x+8192)*16384+z+8192;
  const box=new BoxGeometry(1,1,1);
  let triangles=0;
  for(const n of scene.nodes){
    if(n.category!=='level'||n.activeInHierarchy===false)continue;
    for(const c of n.colliders??[]){
      if(!c.enabled||c.trigger)continue;
      const mesh=c.type==='mesh'?scene.meshes[c.mesh]:null;
      if(!mesh&&c.type!=='box')continue;
      const src=mesh?.positions??box.attributes.position.array, idx=mesh?.indices??box.index.array;
      const v=[];const m=pose(n.id);const cx=c.center??[0,0,0],sz=mesh?[1,1,1]:c.size;
      for(let i=0;i<src.length;i+=3)v.push(new Vector3(src[i]*sz[0]+cx[0],src[i+1]*sz[1]+cx[1],-src[i+2]*sz[2]-cx[2]).applyMatrix4(m));
      for(let i=0;i<idx.length;i+=3){
        const a=v[idx[i]],b=v[idx[i+1]],d=v[idx[i+2]];
        const bx=b.x-a.x,bz=b.z-a.z,by=b.y-a.y,dx=d.x-a.x,dz=d.z-a.z,dy=d.y-a.y;
        const den=bx*dz-bz*dx;if(Math.abs(den)<1e-7)continue;
        const gx=(by*dz-dy*bz)/den,gz=(bx*dy-dx*by)/den;
        if(gx*gx+gz*gz>25)continue;
        const t=[a.x,a.y,a.z,bx,bz,dx,dz,1/den,gx,gz,n.id,n.name==='Terrain'?0:1];
        for(let x=Math.floor(Math.min(a.x,b.x,d.x)/size);x<=Math.floor(Math.max(a.x,b.x,d.x)/size);x++)
          for(let z=Math.floor(Math.min(a.z,b.z,d.z)/size);z<=Math.floor(Math.max(a.z,b.z,d.z)/size);z++){
            const k=key(x,z);let l=cells.get(k);if(!l)cells.set(k,l=[]);l.push(t);
          }
        triangles++;
      }
    }
  }
  const scratch={y:-999,gx:0,gz:0,id:'',type:0};
  function floor(x,z,top=100,out=scratch){
    out.y=-999;out.gx=out.gz=0;out.id='';out.type=0;
    const list=cells.get(key(Math.floor(x/size),Math.floor(z/size)));if(!list)return out;
    for(const t of list){
      const rx=x-t[0],rz=z-t[2],u=(rx*t[6]-rz*t[5])*t[7],v=(t[3]*rz-t[4]*rx)*t[7];
      if(u<-.0001||v<-.0001||u+v>1.0001)continue;
      const y=t[1]+t[8]*rx+t[9]*rz;
      if(y>out.y&&y<=top){out.y=y;out.gx=t[8];out.gz=t[9];out.id=t[10];out.type=t[11];}
    }
    return out;
  }
  return {floor,triangles};
}