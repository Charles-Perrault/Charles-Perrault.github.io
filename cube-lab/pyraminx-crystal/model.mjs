import { add,colors,cross,dot,faces,faceVertices,rotate,scale,step } from '../megaminx/puzzle.mjs';
export { add,colors,cross,dot,faces,faceVertices,rotate,scale,step };
export const threshold=1/Math.sqrt(5);
const near=(a,b)=>Math.abs(a-b)<1e-7;
const mix=(a,b,t)=>add(scale(a,1-t),scale(b,t));
const onShell=v=>faces.flatMap((normal,i)=>near(dot(normal,v),1)?[i]:[]);

export const stickers=[];
for(const [face,normal] of faces.entries()){
  const ring=faceVertices[face];
  const boundary = ring.map((v,i)=>{
    const w=ring[(i+1)%5], points=[];
    for(const axis of faces.filter(a=>near(dot(a,normal),threshold))){
      const pa=dot(v,axis)-threshold, pb=dot(w,axis)-threshold;
      if(pa*pb<0)points.push(pa/(pa-pb));
    }
    points.sort((a,b)=>a-b);
    if(points.length!==2)throw new Error('Crystal geometry expected two cuts per edge.');
    return points.map(t=>mix(v,w,t));
  });
  const addSticker=(polygon,incident)=>{
    const point=scale(polygon.reduce(add),1/polygon.length);
    const movingFaces=faces.flatMap((axis,i)=>dot(axis,point)>threshold+1e-8?[i]:[]);
    if(faces.some(axis=>dot(axis,point)>threshold+1e-8&&polygon.some(v=>dot(axis,v)<threshold-1e-7) ||
                        dot(axis,point)<threshold-1e-8&&polygon.some(v=>dot(axis,v)>threshold+1e-7))){
      throw new Error('A deep cut crossed a rigid Crystal sticker.');
    }
    stickers.push({face,normal,polygon,point,incident,movingFaces,
      inset:polygon.map(p=>mix(point,p,.94)),
    });
  };
  for(const [i,v] of ring.entries()){
    const w=ring[(i+1)%5];
    addSticker([v,boundary[i][0],normal,boundary[(i+4)%5][1]],onShell(v));
    addSticker([...boundary[i],normal],onShell(v).filter(f=>onShell(w).includes(f)));
  }
}

export const moves=Array.from({length:24},(_,i)=>({face:i>>1,direction:i%2?-1:1}));
export const identity=Uint8Array.from(stickers,(_,i)=>i);
export const home=Uint8Array.from(stickers,s=>s.face);
export const push=moves.map(({face,direction})=>stickers.map((tile,id)=>{
  if(!tile.movingFaces.includes(face))return id;
  const point=rotate(tile.point,faces[face],-step*direction);
  const normal=rotate(tile.normal,faces[face],-step*direction);
  const target=stickers.findIndex(s=>dot(s.normal,normal)>1-1e-8&&s.point.every((v,i)=>near(v,point[i])));
  if(target<0)throw new Error('Crystal turn must transport whole, aligned tiles.');
  return target;
}));
export const pull=push.map((_,i)=>Uint8Array.from(push[i^1]));
export const apply=(state,id)=>pull[id].map(i=>state[i]);
export const applyWord=(state,word)=>word.reduce(apply,state);
export const solved=state=>state.length===home.length&&state.every((color,i)=>color===home[i]);
export const undo=word=>word.slice().reverse().map(i=>i^1);

const byFaces=new Map();
for(const [i,tile] of stickers.entries()){
  const key=tile.incident.join(',');
  if(!byFaces.has(key))byFaces.set(key,[]);
  byFaces.get(key).push(i);
}
export const pieces=[...byFaces.values()];
export const pieceIndex=new Int8Array(stickers.length);
for(const [i,piece] of pieces.entries())for(const id of piece)pieceIndex[id]=i;

export function identify(state){
  if(!ArrayBuffer.isView(state)&&!Array.isArray(state)||state.length!==home.length)
    throw new TypeError('Expected 120 Crystal stickers.');
  const result=identity.slice(), taken=new Set();
  for(const piece of pieces){
    const original=byFaces.get(piece.map(i=>state[i]).sort((a,b)=>a-b).join(','));
    if(!original||original.length!==piece.length||taken.has(original))throw new Error('Invalid Crystal cubie colors.');
    taken.add(original);
    for(const i of piece){
      const label=original.find(id=>stickers[id].face===state[i]);
      if(label===undefined)throw new Error('Invalid Crystal sticker identity.');
      result[i]=label;
    }
  }
  return result;
}
export function scramble(random=Math.random,count=40){
  const word=[];let previous=-1;
  for(let i=0;i<count;i++){
    let face=Math.floor(random()*(previous<0?12:11));
    if(previous>=0&&face>=previous)face++;
    word.push(face*2+Number(random()<.5));previous=face;
  }
  return word;
}
