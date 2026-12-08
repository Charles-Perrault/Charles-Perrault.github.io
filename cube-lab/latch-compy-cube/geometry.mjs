import { corners, faces as compyFaces } from '../compy-cube/model.mjs';
import { add, scale, dot, cross } from '../shape-mods/geometry.mjs';

export const cut=1.2; // planar interior guide used during animation
const radius=1.34; // one equal circle per face corner, 1 < radius < sqrt(2)
const h=1-Math.sqrt(radius*radius-1), edgeOverlap=radius-1;
const A=[1,1], B=[1,-1], C=[-1,1], D=[-1,-1];
const east=[h,0], north=[0,h], west=[-h,0], south=[0,-h];
const arc=(center,from,to)=>{
  const angle = p=>Math.atan2(p[1]-center[1],p[0]-center[0]);
  const a=angle(from), delta=(angle(to)-a+3*Math.PI)%(2*Math.PI)-Math.PI;
  return Array.from({length:12},(_,i)=>{
    const t=a+delta*i/12;
    return [center[0]+radius*Math.cos(t),center[1]+radius*Math.sin(t)];
  });
};
const patterns=[
  // Reflected and quarter-turned below to form the other caps/edges.
  { cornerSet:[A], representative:[.85,.85], polygon:[
    A,...arc(B,[1,edgeOverlap],east),...arc(A,east,north),
    ...arc(C,north,[edgeOverlap,1]),[edgeOverlap,1],
  ]},
  { cornerSet:[A,B], representative:[.79,0], polygon:[
    ...arc(A,[1,-edgeOverlap],east),...arc(B,east,[1,edgeOverlap]),[1,edgeOverlap],
  ]},
];
const squareTurn=([u,v])=>[-v,u];
const centerPattern={
  cornerSet:[], representative:[0,0], polygon:[
    ...arc(A,east,north),...arc(C,north,west),
    ...arc(D,west,south),...arc(B,south,east),
  ],
};
const facePatterns=[centerPattern];
for(let {cornerSet,representative,polygon} of patterns)for(let i=0;i<4;i++){
  facePatterns.push({cornerSet,representative,polygon});
  cornerSet=cornerSet.map(squareTurn);representative=squareTurn(representative);polygon=polygon.map(squareTurn);
}
const planes=compyFaces.map(f=>f.normal).filter((v,i,a)=>a.findIndex(w=>String(v)===String(w))===i);
const mean = p => scale(p.reduce(add,[0,0,0]),1/p.length);
const idOf = p=>corners.findIndex(c=>String(c)===String(p));
const key=(normal,set)=>normal+':'+Array.from(set).sort().join(',');
const template = new Map(compyFaces.map(f=>[
  key(f.normal,corners.flatMap((c,i)=>dot(mean(f.vertices),c)>1.5?[i]:[])),f,
]));
export const latchFaces=Object.freeze(planes.flatMap(normal=>{
  const axis=normal.findIndex(v=>v!==0);
  const u=[0,0,0];u[(axis+1)%3]=1;
  const v=cross(normal,u);
  const point = ([a,b])=>add(normal,add(scale(u,a),scale(v,b)));
  return facePatterns.map(({cornerSet,representative,polygon})=>{
    const f=template.get(key(normal,cornerSet.map(c=>idOf(point(c)))));
    if(!f)throw Error('Curved Latch Compy sticker lost its slot.');
    return Object.freeze({...f,vertices: polygon.map(point), mark:point(representative)});
  });
}));
if(latchFaces.length!==54)throw Error('Latch Compy needs 54 outer stickers.');
