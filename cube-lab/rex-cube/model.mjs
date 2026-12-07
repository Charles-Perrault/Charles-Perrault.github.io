import {dinoCorners, dinoSlots, dinoCornerName, dinoMoves, rotateDinoVector} from '../dino-cube/model.mjs';

// Rex = 12 Dino-like edges, six face centers, and two alternating
// 12-piece petal orbits. No corner piece is visible on the regular Rex.
// https://www.jaapsch.net/puzzles/mastskewb.htm
export const rexCorners=dinoCorners, rexEdges=dinoSlots, rexCornerName=dinoCornerName, rexMoves=dinoMoves;
const axes=[0,1,2], signs=[-1,1];
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const keyOf=String;
export const rexNormals=Object.freeze(axes.flatMap(axis=>signs.map(sign=>Object.freeze(axes.map(i=>i===axis?sign:0)))));
export const rexColors=Object.freeze(['#ff8b38','#e74b50','#f6d64d','#f8f6ee','#477ed5','#37ab70']);
const edgeIndex=new Map(rexEdges.map((p,i)=>[keyOf(p),i]));
const faceIndex=new Map(rexNormals.map((p,i)=>[keyOf(p),i]));
const vertexIndex=new Map(rexCorners.map((p,i)=>[keyOf(p),i]));
const adjacent=(corner,p)=>p.every((x,i)=>!x||x===corner[i]);
const same=(a,b)=>a.every((x,i)=>x===b[i]);
const diagonalOnFace=(q,s,face)=>q.every((x,i)=>rexNormals[face][i]?x===s[i]:x===-s[i]);
const capParity=corner=>corner.reduce((p,x)=>p*x,1);
const petalGroups=signs.map(parity=>rexNormals.flatMap((normal,face)=>
  rexCorners.flatMap((corner,tip)=>adjacent(corner,normal)&&capParity(corner)===parity?[Object.freeze({face,tip})]:[])));
export const rexPetals=Object.freeze(petalGroups.flat());
const petalIndex=new Map(rexPetals.map(({face,tip},i)=>[`${face}:${tip}`,i]));

export const rexPieceCount=42;
export const rexOrbitBounds=Object.freeze([[0,12],[12,18],[18,30],[30,42]].map(Object.freeze));
export function rexPieceMoves(piece,corner){
  const s=rexCorners[corner];
  if(piece<12)return adjacent(s,rexEdges[piece]);
  if(piece<18)return adjacent(s,rexNormals[piece-12]);
  const {face,tip}=rexPetals[piece-18];
  return adjacent(s,rexNormals[face])&&!diagonalOnFace(rexCorners[tip],s,face);
}
function destination(id,corner,direction){
  if(!rexPieceMoves(id,corner))return id;
  const rotate=p=>rotateDinoVector(p,corner,direction);
  if(id<12)return edgeIndex.get(keyOf(rotate(rexEdges[id])));
  if(id<18)return 12+faceIndex.get(keyOf(rotate(rexNormals[id-12])));
  const {face,tip}=rexPetals[id-18];
  return 18+petalIndex.get(faceIndex.get(keyOf(rotate(rexNormals[face])))+':'+vertexIndex.get(keyOf(rotate(rexCorners[tip]))));
}
export const rexDestinations=Object.freeze(rexMoves.map(({corner,direction})=>
  Object.freeze(Array.from({length:rexPieceCount},(_,i)=>destination(i,corner,direction)))));
export const rexMoveId=({corner,direction})=>2*corner+Number(direction===1);

// Each face has a curved quadrilateral center, four petals near its
// corners, and the visible half of each neighboring two-color edge.
const samples=10;
function faceRegions(face){
  const normal=rexNormals[face], axis=face>>1, u=(axis+1)%3, v=(axis+2)%3;
  const point=(a,b)=>normal.map((n,i)=>i===u?a:i===v?b:n);
  const at=(a,b)=>point(a,b);
  const arc=(a,b,start,end)=>Array.from({length:samples+1},(_,i)=>{
    const t=(start+(end-start)*i/samples)*Math.PI/6;
    return at(a*(2*Math.cos(t)-1),b*(2*Math.sin(t)-1));
  });
  const join=(...parts)=>parts.flatMap((p,i)=>i===0?p:p.slice(1));
  const make=(piece,vertices,anchor)=>{
    if(vertices.length>2&&same(vertices[0],vertices.at(-1)))vertices.pop();
    const orientation=vertices.reduce((sum,p,i)=>sum+dot(cross(p,vertices[(i+1)%vertices.length]),normal),0);
    if(orientation<0)vertices.reverse();
    return Object.freeze({piece,face,normal,vertices:Object.freeze(vertices.map(Object.freeze)),anchor:Object.freeze(anchor)});
  };
  const center=make(12+face,join(arc(1,1,1,2),arc(-1,1,2,1),arc(-1,-1,1,2),arc(1,-1,2,1)).slice(0,-1),normal);
  const petals=signs.flatMap(a=>signs.map(b=>{
    const tip=vertexIndex.get(keyOf(point(a,b)));
    const p=join(arc(a,b,1,2),arc(-a,b,2,3),arc(a,-b,0,1)).slice(0,-1);
    return make(18+petalIndex.get(face+':'+tip),p,at(.66*a,.66*b));
  }));
  const edgeU=signs.map(a=>make(edgeIndex.get(keyOf(point(a,0))),
    join(arc(a,1,0,1),arc(a,-1,1,0)),at(.94*a,0)));
  const edgeV=signs.map(b=>make(edgeIndex.get(keyOf(point(0,b))),
    join(arc(1,b,3,2),arc(-1,b,2,3)),at(0,.94*b)));
  return [center,...petals,...edgeU,...edgeV];
}
export const rexSurfaces=Object.freeze(rexNormals.flatMap((_,face)=>faceRegions(face)));
const edgeFaces=rexSurfaces.filter(s=>s.piece<12);
const edgeStickerAt=new Map(edgeFaces.map(({piece,face},i)=>[piece+':'+face,i]));
const stickerOrbit=Array(24).fill(-1), edgeHomeColors=Array.from({length:12},()=>[]);
let stickerOrbitCount=0;
for(const start of edgeFaces.keys()){
  if(stickerOrbit[start]>=0)continue;
  const group=stickerOrbitCount++, queue=[start], slots=new Set();
  stickerOrbit[start]=group;
  for(const index of queue){
    const face=edgeFaces[index], piece=face.piece;
    if(slots.has(piece))throw Error('Rex edges unexpectedly flip.');
    slots.add(piece);edgeHomeColors[piece][group]=face.face;
    for(const [i,{corner,direction}] of rexMoves.entries()){
      if(!rexPieceMoves(piece,corner))continue;
      const target=edgeStickerAt.get(rexDestinations[i][piece]+':'+faceIndex.get(keyOf(rotateDinoVector(face.normal,corner,direction))));
      if(stickerOrbit[target]<0){stickerOrbit[target]=group;queue.push(target);}
    }
  }
  if(slots.size!==12)throw Error('Rex edge color orbit is incomplete.');
}
if(stickerOrbitCount!==2)throw Error('Rex edges must have two sticker orbits.');

const home=Object.freeze(Array.from({length:rexPieceCount},(_,i)=>i));
export function isRexPermutation(p){
  if(!(Array.isArray(p)||p instanceof Uint8Array)||p.length!==rexPieceCount||new Set(p).size!==rexPieceCount)return false;
  return rexOrbitBounds.every(([first,end])=>{
    let odd=0;
    for(let i=first;i<end;i++){
      if(!Number.isInteger(p[i])||p[i]<first||p[i]>=end)return false;
      for(let j=first;j<i;j++)if(p[j]>p[i])odd^=1;
    }
    return !odd;
  });
}

function faceInk({face,piece},p){
  const id=p[piece];
  if(piece<12)return edgeHomeColors[id][stickerOrbit[edgeStickerAt.get(piece+':'+face)]];
  if(piece<18)return id-12;
  return rexPetals[id-18].face;
}
export class RexCube {
  constructor(permutation=home){
    if(!isRexPermutation(permutation))throw RangeError('Rex Cube requires even permutations in all four piece orbits.');
    this.permutation=Array.from(permutation);
  }
  snapshot(){return {permutation:this.permutation.slice()};}
  get canonical(){return this.permutation.every((id,i)=>id===i);}
  get solved(){
    const inks=Array(6).fill(-1);
    return rexSurfaces.every(surface=>{
      const color=faceInk(surface,this.permutation);
      if(inks[surface.face]<0)inks[surface.face]=color;
      return inks[surface.face]===color;
    });
  }
  get faces(){return rexSurfaces.map(s=>({...s,color:rexColors[faceInk(s,this.permutation)]}));}
  turn(move){
    if(!Number.isInteger(move?.corner)||!rexCorners[move.corner]||!signs.includes(move.direction))return false;
    const next=this.permutation.slice();
    rexDestinations[rexMoveId(move)].forEach((to,from)=>{next[to]=this.permutation[from];});
    this.permutation=next;
    return true;
  }
  scramble(random=Math.random,length=30){
    if(!Number.isSafeInteger(length)||length<0)throw RangeError('Enter a nonnegative whole scramble length.');
    const word=[];
    while(word.length<length){
      const previous=word.at(-1)?.corner;
      let corner=Math.floor(random()*(previous===undefined?8:7));
      if(previous!==undefined&&corner>=previous)corner++;
      word.push({corner,direction:random()<.5?-1:1});
    }
    return word;
  }
}
