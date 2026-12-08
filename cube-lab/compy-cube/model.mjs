/**
 * Original Ordynets Compy Cube: eight shallow 120° tips with a stationary core.
 * Geometry derived from the diagonal cut distance, not the Dino triangle mesh.
 * Physical reference: https://twistypuzzles.com/app/museum/museum_showitem.php?pkey=1821
 */
import { DinoCube, dinoCorners, dinoSlots, dinoCornerContains, dinoCornerName, dinoMoves, dinoColors,
  rotateDinoVector } from '../dino-cube/model.mjs';
import { add, dot, scale, cross, sub } from '../shape-mods/geometry.mjs';

export { dinoCorners as corners, dinoMoves as moves, dinoCornerName as cornerName };
const epsilon=1e-9, threshold=1.5;
const identity = Array.from({length:12},(_,i)=>i);
const zeros = Array(8).fill(0);
const axisVector=(i,n)=>[0,1,2].map(j=>i===j?n:0);
const mean = p => scale(p.reduce(add,[0,0,0]),1/p.length);
const directionBasis = dinoCorners.map((s, i)=>{
  const a=axisVector(0,s[0]);
  const b=rotateDinoVector(a,i,1);
  return [a,b,rotateDinoVector(b,i,1)];
});
export const contains = (corner,{kind,id}) => kind==='tip'?id===corner:kind==='edge'&&dinoCornerContains(corner,id);

function clip(polygon, axis, side) {
  const out=[];
  for (let i=0;i<polygon.length;i++){
    const a=polygon[i], b=polygon[(i+1)%polygon.length];
    const x=side*(dot(a,axis)-threshold), y=side*(dot(b,axis)-threshold);
    if(x>=-epsilon) out.push(a);
    if((x>epsilon&&y< -epsilon)||(x< -epsilon&&y>epsilon))
      out.push(add(a,scale(sub(b,a),x/(x-y))));
  }
  return out;
}

export const faces = Object.freeze([0,1,2].flatMap(axis=>[-1,1].flatMap(sign=>{
  const normal=axisVector(axis,sign);
  const x=axisVector((axis+1)%3,1),y=cross(normal,x);
  let polys=[[add(sub(normal,x),scale(y,-1)),add(add(normal,x),scale(y,-1)),
    add(add(normal,x),y),add(sub(normal,x),y)]];
  for(const corner of dinoCorners) polys=polys.flatMap(p=>{
    const d=p.map(v=>dot(v,corner)-threshold);
    if(d.every(v=>v>=-epsilon)||d.every(v=>v<=epsilon)) return [p];
    return [clip(p,corner,1),clip(p,corner,-1)];
  });
  return polys.map(vertices=>{
    const center=mean(vertices);
    const set=dinoCorners.flatMap((corner,j)=>dot(center,corner)>threshold?[j]:[]);
    let kind='center',id=2*axis+Number(sign===1),sticker=0;
    if(set.length===1){kind='tip';id=set[0];sticker=directionBasis[id].findIndex(n=>dot(n,normal)===1);}
    else if(set.length===2){
      kind='edge';
      const incident=dinoCorners[set[0]].map((v,j)=>v===dinoCorners[set[1]][j]?v:0);
      id=dinoSlots.findIndex(e=>String(e)===String(incident));
    }
    if(set.length>2||id<0||sticker<0)throw Error('Invalid Compy cut geometry.');
    return Object.freeze({kind,id,sticker,normal,vertices});
  });
})));
for(const kind of ['center','edge','tip']){
  const count=faces.filter(p=>p.kind===kind).length;
  if(count!==(kind==='center'?6:24))throw Error('Compy exterior must have 6 center, 24 edge, and 24 tip stickers.');
}
const colorForNormal = n => dinoColors[2*n.findIndex(v=>v!==0)+Number(n.some(v=>v>0))];
const normalKey=(id,n)=>id+':'+n.join(',');
export class CompyCube {
  constructor(permutation=identity,twists=zeros){
    this.edges=new DinoCube(permutation);
    if((!Array.isArray(twists)&&!(twists instanceof Uint8Array))||twists.length!==8||
      !Array.from(twists).every(v=>Number.isInteger(v)&&v>=0&&v<3))
      throw RangeError('Compy Cube needs eight corner twists from zero to two.');
    this.twists=Array.from(twists);
  }
  snapshot(){return {permutation:this.edges.permutation.slice(), twists:this.twists.slice()};}
  get solved(){return this.edges.canonical&&this.twists.every(t=>t===0);}
  get faces(){
    const edgeColors=new Map(this.edges.faces.map(f=>[normalKey(f.slot,f.normal),f.color]));
    return faces.map(f=>({...f,color:f.kind==='edge'?edgeColors.get(normalKey(f.id,f.normal)):
      f.kind==='tip'?colorForNormal(directionBasis[f.id][(f.sticker-this.twists[f.id]+3)%3]):colorForNormal(f.normal)}));
  }
  turn(move){
    if(!this.edges.turn(move))return false;
    this.twists[move.corner]=(this.twists[move.corner]+move.direction+3)%3;
    return true;
  }
  scramble(random=Math.random,length=24){ return this.edges.scramble(random,length); }
}
