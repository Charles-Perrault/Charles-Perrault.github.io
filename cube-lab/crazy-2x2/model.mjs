import {faceCoordinates} from '../cube.mjs';
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export function rotate(v,axis,angle){
  const result=v.slice(),a=(axis+1)%3,b=(axis+2)%3,c=Math.cos(angle),s=Math.sin(angle);
  result[a]=v[a]*c-v[b]*s;result[b]=v[a]*s+v[b]*c;return result;
}
const r=.69, tau=Math.PI/2, curve=Array.from({length:17},(_,i)=>[r*Math.cos(tau*i/16),r*Math.sin(tau*i/16)]);

// Hladzilin Circle 2×2 / Crazy 000:
// https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=1915 The six circles expose
// three pairs of opposite axial views of the hidden 3×3 edge mechanism.
// The all-negative corner and its three incident edge pairs are fused.
export const moves=[['U',1],['R',0],['F',2]].flatMap(([label,axis])=>[1,-1].map(direction=>({label,axis,direction})));
export const stickers=[];
const indices=new Map();
const key=(kind,face,cell)=>kind+':'+face+':'+cell.join(',');
for(const [face,{normal,col,row}] of faceCoordinates.entries())for(const u of [-1,1])for(const v of [-1,1]){
  const disk=normal.map((_,i)=>u*col[i]+v*row[i]);
  for(const kind of [2,3]){
    const cell=disk.map((x,i)=>x+(kind===3?normal[i]:0));
    const outline=kind===2?[[0,0],...curve]:[[1,1],[0,1],[0,r],...curve.slice(1,-1).reverse(),[r,0],[1,0]];
    const polygon=outline.map(([x,y])=>normal.map((z,i)=>z+u*x*col[i]+v*y*row[i]));
    const inner=kind===2?[.285,.285]:[.75,.75];
    const inset=outline.map(([x,y])=>normal.map((z,i)=>1.002*z+u*(inner[0]+(x-inner[0])*.962)*col[i]+v*(inner[1]+(y-inner[1])*.962)*row[i]));
    indices.set(key(kind,face,cell),stickers.length);
    stickers.push({kind,face,cell,normal,polygon,inset});
  }
}
export const home=Uint8Array.from(stickers,(_,i)=>i);
export const push=moves.map(({axis,direction})=>Uint8Array.from(stickers,(tile,id)=>{
  if(tile.cell[axis]!==1)return id;
  const angle=-Math.PI/2*direction;
  const cell=rotate(tile.cell,axis,angle).map(Math.round);
  const normal=rotate(tile.normal,axis,angle);
  const face=faceCoordinates.findIndex(f=>dot(normal,f.normal)>.999);
  const target=indices.get(key(tile.kind,face,cell));
  if(target===undefined)throw new Error('Transported Crazy sector did not meet an aligned slot.');
  return target;
}));
const pull=push.map((_,i)=>push[i^1]);
export const apply=(state,id)=>pull[id].map(i=>state[i]);
export const applyWord=(state,word)=>word.reduce(apply,state);
export const solved=state=>state.length===home.length&&state.every((label,i)=>stickers[label]?.face===stickers[i].face);
export const exact=state=>state.length===home.length&&state.every((label,i)=>label===i);
export const visible=state=>Uint8Array.from(state,label=>stickers[label].face);
export const undo=word=>word.slice().reverse().map(i=>i^1);
const groups=new Map();
stickers.forEach(({cell},id)=>{
  const k=cell.join(',');
  if(!groups.has(k))groups.set(k,[]);
  groups.get(k).push(id);
});
export const pieces=[...groups.values()];
export const pieceIndex=new Int8Array(stickers.length);
for(const [i,piece] of pieces.entries())for(const id of piece)pieceIndex[id]=i;
export const mobile=pieces.filter(p=>p.some(i=>push.some(a=>a[i]!==i)));
export function validate(state){
  if((!ArrayBuffer.isView(state)&&!Array.isArray(state))||state.length!==home.length||
      new Set(state).size!==home.length||state.some(i=>!Number.isInteger(i)||i<0||i>=home.length))
    throw new TypeError('Expected the 48 Crazy Cube sticker labels.');
  for(const piece of pieces){
    const homeIndex=pieceIndex[state[piece[0]]];
    if(pieces[homeIndex].length!==piece.length||piece.some(i=>pieceIndex[state[i]]!==homeIndex))
      throw new Error('A Crazy Cube snapshot separates a rigid piece.');
    if(!mobile.includes(piece)&&piece.some(i=>state[i]!==i))throw new Error('The fused anchor cannot move.');
  }
}

export function scramble(random=Math.random,count=26){
  const word=[];let previous=-1;
  for(let i=0;i<count;i++){
    let face=Math.floor(random()*(previous<0?3:2));
    if(previous>=0&&face>=previous)face++;
    word.push(face*2+Number(random()<.5));previous=face;
  }
  return word;
}
