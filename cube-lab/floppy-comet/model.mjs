import {add,sub,dot,cross,scale} from '../shape-mods/geometry.mjs';
export {add,sub,dot,cross,scale};
const EPS=1e-7;
const ID=Object.freeze([1,0,0,1,0,0,1]);

// A half-turn around a horizontal pivot is a planar line reflection and a
// height flip. Keep the 2D affine maps (rather than whole vertex copies).
const poseAt=([x,y,z],[a,b,c,d,e,f,t])=>[a*x+b*y+e,c*x+d*y+f,t*z];
export {poseAt};
const compose=([a,b,c,d,e,f,t],[u,v,w,x,y,z,s])=>[
  u*a+v*c,u*b+v*d,w*a+x*c,w*b+x*d,u*e+v*f+y,w*e+x*f+z,t*s];
const normalize=p=>scale(p,1/Math.hypot(...p));
const middle=points=>scale(points.reduce(add,[0,0,0]),1/points.length);
const key=(p,precision=1e7)=>p.map(x=>Math.round(x*precision)).join('/');
const poseKey=pose=>key(pose);

function axisAt(normal,distance,pivotX,label,baseRelative){
  const n=normalize([...normal,0]), [x,y]=n;
  const a=2*x*x-1,b=2*x*y,c=2*y*y-1;
  const base=[pivotX,0,0];
  return {n,base,offset:distance+(baseRelative?dot(n,base):0),label,pose:[a,b,b,c,(1-a)*pivotX,-b*pivotX,-1]};
}
function classic(baseRelative){
  const x=1/Math.sqrt(3),d=x/3,h=.8;
  const ring=[[-2*x,1/3,0],[0,1,0],[2*x,1/3,0],[2*x,-1/3,0],[0,-1,0],[-2*x,-1/3,0]];
  const axes=[
    axisAt([1,0],0,0,'R',baseRelative),axisAt([-1,0],0,0,'L',baseRelative),
    ...[1,2,4,5].map((i,j)=>axisAt([Math.cos(i*Math.PI/3),Math.sin(i*Math.PI/3)],d,
      j===0||j===3?d:-d,['UR','UL','DL','DR'][j],baseRelative)),
  ];
  const colors=[2,3,4,5,6,7];
  return {h,ring,axes,colors,top:1,bottom:0,extra:[x,-x]};
}
function plus(baseRelative){
  const angle=Math.PI/10,d1=1/6, d2=d1*Math.cos(4*angle)/Math.cos(3*angle);
  const d3=.5,d4=d1*(3+Math.sqrt(5))/(4*Math.cos(3*angle));
  const outer=d3/Math.sin(4*angle),h=d4/Math.cos(2*angle)/2+outer;
  const right=d4+outer,x1=d4+outer*Math.cos(2*angle), y1=outer*Math.sin(2*angle),
    x2=outer*Math.sin(angle), y2=d4*Math.tan(2*angle)+outer*Math.cos(angle);
  const half=[[right,0,0],[x1,y1,0],[x2,y2,0],[-x2,y2,0],[-x1,y1,0]];
  const ring=[...half,...half.map(p=>scale(p,-1))];
  const axes=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j],k)=>
    axisAt([i*Math.cos(3*angle),j*Math.sin(3*angle)],d1,i*d2,['UR','UL','DL','DR'][k],baseRelative));
  const colors=[4,4,4,5,5,6,6,6,2,2];
  // The two horizontal sides change color halfway along without another
  // silhouette edge; insert paint splits at their midpoints below.
  return {h,ring,axes,colors,top:0,bottom:1,extra:[]};
}

function cutInfo(piece,axis){
  const d=piece.points.map(p=>dot(poseAt(p,piece.pose),axis.n)-axis.offset);
  return {d,inside:d.some(x=>x>EPS),outside:d.some(x=>x< -EPS)};
}
function slice(pieces,axis){
  return pieces.flatMap(piece=>{
    const {d,inside,outside}=cutInfo(piece,axis);
    if(!(inside&&outside))return piece;
    const shards=[[],[]];
    for(const [i,a] of piece.points.entries()){
      const j=(i+1)%piece.points.length,b=piece.points[j],da=d[i],db=d[j];
      if(da<=EPS)shards[0].push(a);
      if(da>=-EPS)shards[1].push(a);
      if(da*db<0 && Math.min(Math.abs(da),Math.abs(db))>EPS){
        const p=add(a,scale(sub(b,a),da/(da-db)));
        shards[0].push(p);shards[1].push(p);
      }
    }
    return shards.map(points=>({...piece,points}));
  });
}
function constructionTurn(pieces,axis){
  return pieces.map(piece=>{
    const {inside,outside}=cutInfo(piece,axis);
    if(inside&&outside)throw Error('Construction turn crosses an unsplit cell.');
    return !inside?piece:{...piece,pose:compose(piece.pose,axis.pose)};
  });
}
function planarArea(points){
  return points.reduce((a,[x,y],i)=>{
    const [u,v]=points[(i+1)%points.length];return a+x*v-y*u;
  },0)/2;
}
function buildFaces(points,config,variant){
  const {h,ring,colors,top,bottom}=config;
  if(planarArea(points)<0)points=points.toReversed();
  const at=(p,z)=>[p[0],p[1],z];
  const sides=points.map((a,i)=>{
    const b=points[(i+1)%points.length];
    let color=null;
    for(const [j,v] of ring.entries()){
      const w=ring[(j+1)%ring.length],u=sub(w,v);
      if(Math.abs(cross(u,sub(a,v))[2])<EPS&&Math.abs(cross(u,sub(b,v))[2])<EPS){color=colors[j];break;}
    }
    const n=normalize([b[1]-a[1],a[0]-b[0],0]);
    if(variant==='plus'&&color!==null&&Math.abs(a[1]-b[1])<EPS){
      const lo=a[1]>0?5:6,hi=a[1]>0?4:2;
      if(a[0]*b[0]<-EPS){
        const m=middle([a,b]);m[0]=0;
        return [[a,m],[m,b]].map(([u,v])=>({normal:n,color:(u[0]+v[0])>0?hi:lo,
          points:[at(u,-h),at(v,-h),at(v,h),at(u,h)]}));
      }
      color=(a[0]+b[0])>0?hi:lo;
    }
    return {normal:n,color,points:[at(a,-h),at(b,-h),at(b,h),at(a,h)]};
  }).flat();
  return [{normal:[0,0,1],color:top,points:points.map(p=>at(p,h))},
    {normal:[0,0,-1],color:bottom,points:points.toReversed().map(p=>at(p,-h))},...sides];
}

function build(variant,baseRelative){
  const config=(variant==='plus'?plus:classic)(baseRelative),{axes,ring,extra}=config;
  let pieces=axes.reduce(slice,[{points:ring,pose:ID}]);
  const stageCounts=[pieces.length];
  if(variant==='plus'){
    const word=[[0,2],[1,3],[0,2]];
    for(const pair of word){
      for(const i of pair)pieces=constructionTurn(pieces,axes[i]);
      pieces=axes.reduce(slice,pieces);stageCounts.push(pieces.length);
    }
    for(const i of word.flat().reverse())pieces=constructionTurn(pieces,axes[i]);
  }else for(const offset of extra)pieces=slice(pieces,{n:[1,0,0],offset});
  if(pieces.some(p=>poseKey(p.pose)!==poseKey(ID)))throw Error('Cut construction failed to restore its assembly.');
  return {config,stageCounts,pieces:pieces.map(({points},index)=>({index,points,center:middle(points),faces:buildFaces(points,config,variant)}))};
}
export function createPuzzle(variant='classic'){
  if(!['classic','plus'].includes(variant))throw Error('Unknown Floppy Comet variant.');
  const {config,stageCounts,pieces}=build(variant,true), {axes}=config;
  const cache=new WeakMap();
  function capture(state,move){
    const axis=axes[move];if(!axis)return null;
    let memo=cache.get(state);if(!memo)cache.set(state,memo=[]);
    if(memo[move]!==undefined)return memo[move];
    const selected=[];
    for(const [i,{points}] of pieces.entries()){
      const {inside,outside}=cutInfo({points,pose:state[i]},axis);
      if(inside&&outside)return memo[move]=null;
      if(inside)selected.push(i);
    }
    return memo[move]=selected.length?selected:null;
  }
  const home=()=>pieces.map(()=>ID);
  const stateKey=state=>state.map(poseKey).join(';');
  function turn(state,move){
    const selected=capture(state,move);if(!selected)return null;
    const next=state.slice();
    for(const i of selected)next[i]=compose(state[i],axes[move].pose);
    return next;
  }
  const patchKey=points=>points.map(p=>key(p.slice(0,2))).sort().join(';');
  const slots=new Map(pieces.map(({points},id)=>[patchKey(points),id]));
  const locate=({points},pose)=>slots.get(patchKey(points.map(p=>poseAt(p,pose))));
  const moves=axes.map((_,axis)=>{
    const selected=capture(home(),axis);
    if(!selected)throw Error('Solved puzzle has a blocked archived move.');
    const map=Uint8Array.from({length:2*pieces.length},(_,k)=>{
      const i=k>>1;
      if(!selected.includes(i))return k;
      const dest=locate(pieces[i],axes[axis].pose);
      if(dest===undefined)throw Error('A half-turn does not close on the fixed slots.');
      return (dest<<1)|((k&1)^1);
    });
    if(new Set(map).size!==map.length||map.some((j,i)=>map[j]!==i))throw Error('Invalid half-turn permutation.');
    return map;
  });
  // Certify that two poses with the same geometric slot/height sign are
  // identical for this part. Then the 2N signed slots encode full geometry.
  const knownPoses=pieces.map(piece=>{
    const queue=[{slot:piece.index*2,pose:ID}], seen=new Map([[queue[0].slot,ID]]);
    for(const {slot,pose} of queue)for(const [axis,map] of moves.entries()){
      const dest=map[slot];
      const next=dest===slot?pose:compose(pose,axes[axis].pose), code=poseKey(next);
      if(seen.has(dest)){
        if(poseKey(seen.get(dest))!==code)throw Error('Signed slots do not uniquely identify the affine pose.');
      }else{seen.set(dest,next);queue.push({slot:dest,pose:next});}
    }
    return seen;
  });
  function encode(state){
    if(state?.length!==pieces.length)throw Error('Snapshot has the wrong number of pieces.');
    const perm=new Uint8Array(2*pieces.length), used=new Set();
    for(const [i,pose] of state.entries()){
      if(!Array.isArray(pose)||pose.length!==7||!pose.every(Number.isFinite)||Math.abs(Math.abs(pose[6])-1)>EPS)
        throw Error('Invalid Floppy Comet rigid pose.');
      const j=locate(pieces[i],pose);
      if(j===undefined||used.has(j))throw Error('Invalid or overlapping Floppy Comet slot.');
      used.add(j);
      const sign=Number(pose[6]<0);
      perm[i*2]=(j<<1)|sign;
      perm[i*2+1]=(j<<1)|(sign^1);
    }
    return perm;
  }
  const snapshot=state=>Array.from(encode(state));
  function decode(data){
    if(data?.length!==2*pieces.length||!Array.from(data).every(x=>Number.isInteger(x)&&x>=0&&x<data.length)||
      new Set(data).size!==data.length)throw Error('Invalid signed Floppy Comet snapshot.');
    return knownPoses.map((table,i)=>{
      const x=data[i*2], pose=table.get(x);
      if(!pose||data[i*2+1]!==(x^1))throw Error('Impossible signed piece position.');
      return pose;
    });
  }
  return {axes,pieces,config,stageCounts,home,turn,capture,snapshot,stateKey,variant,moves,encode,decode,
    solved:state=>state.every(pose=>poseKey(pose)===poseKey(ID))};
}
