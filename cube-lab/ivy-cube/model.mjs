/** Six face leaves and the four fixed, twistable corner caps of an Ivy Cube.
 *  Eitan Cher's Eye Skewb appearance and production model are documented at
 *  https://robspuzzlepage.com/rearrangement.htm and QY Cube's Ivy Cube M catalogue.
 */
const axes = [0,1,2], signs = [-1,1];
const freezeVectors=points=>Object.freeze(points.map(Object.freeze));
export const ivyCorners=freezeVectors(signs.flatMap(x=>signs.map(y=>[x,y,x*y])));
export const ivyNormals=freezeVectors(axes.flatMap(axis=>signs.map(sign=>axes.map(i=>i===axis?sign:0))));
export const ivyColors=Object.freeze(['#fd954a','#e94e52','#ffdb57','#f8f7ee','#528cf2','#4abf85']);
export const ivyMoves=Object.freeze(ivyCorners.flatMap((_,corner)=>signs.map(direction=>Object.freeze({corner,direction}))));
const mod3=x=>(x+3)%3;
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const normalIndex=new Map(ivyNormals.map((normal,i)=>[String(normal),i]));
const solvedLeaves=Object.freeze([0,1,2,3,4,5]);
const solvedTwists=Object.freeze([0,0,0,0]);

export function ivyCornerName(corner) {
  const [x,y,z]=ivyCorners[corner];
  return (y>0?'U':'D')+(x>0?'R':'L')+(z>0?'F':'B');
}
export function ivyFaceMoves(face,corner){return dot(ivyNormals[face],ivyCorners[corner])===1;}
export function ivyRotate(vector,corner,direction) {
  const signs=ivyCorners[corner];
  return axes.map(i=>{
    const j=(i+(direction===1?2:1))%3;
    return signs[i]*signs[j]*vector[j] || 0;
  });
}
export const ivyDestinations=Object.freeze(ivyMoves.map(({corner,direction})=>Object.freeze(
  ivyNormals.map((normal,face)=>ivyFaceMoves(face,corner)?normalIndex.get(String(ivyRotate(normal,corner,direction))):face))));

const subdiv=20;
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
export const ivySurfaces=Object.freeze(ivyNormals.flatMap((normal,face)=>{
  const axis=face>>1, u=(axis+1)%3, v=(axis+2)%3;
  const point=(x,y)=>normal.map((n,i)=>i===u?x:i===v?y:n);
  const incident=ivyCorners.map((s,corner)=>({s,corner})).filter(({corner})=>ivyFaceMoves(face,corner));
  // Around the opposite face corner draw a 90° arc joining the inactive
  // corners. Intersecting the two inward disks is the signature leaf.
  const arcs=incident.map(({s})=>Array.from({length:subdiv+1},(_,i)=>{
    const theta=i*Math.PI/(2*subdiv);
    return point(s[u]*(2*Math.cos(theta)-1),s[v]*(2*Math.sin(theta)-1));
  }));
  const make=(corner,vertices,anchor)=>{
    const front=dot(cross(sub(vertices[1],vertices[0]),sub(vertices[2],vertices[0])),normal)>0;
    // Rotate the suffix, not the first vertex; each cap triangulates from
    // that corner, which sees the complete concave arc.
    if(!front) vertices=[vertices[0],...vertices.slice(1).reverse()];
    return Object.freeze({face,normal,corner,vertices:freezeVectors(vertices),anchor:Object.freeze(anchor)});
  };
  return [
    make(null,[...arcs[0],...arcs[1].slice(1,-1)],normal),
    ...incident.map(({s,corner},i)=>make(corner,[s,...arcs[i]],point(.93*s[u],.93*s[v]))),
  ];
}));

export function isEvenIvyPermutation(leaves){
  if(!(Array.isArray(leaves)||leaves instanceof Uint8Array)||leaves.length!==6||
    new Set(leaves).size!==6||!Array.from(leaves).every(n=>Number.isInteger(n)&&n>=0&&n<6))return false;
  let parity=0;
  for(let i=0;i<6;i++)for(let j=0;j<i;j++)if(leaves[j]>leaves[i])parity^=1;
  return parity===0;
}
export const ivyMoveId=({corner,direction})=>2*corner+Number(direction===1);

export class IvyCube {
  constructor({leaves=solvedLeaves,twists=solvedTwists}={}){
    if(!isEvenIvyPermutation(leaves)||
       !(Array.isArray(twists)||twists instanceof Uint8Array)||twists.length!==4||
       !Array.from(twists).every(n=>Number.isInteger(n)&&n>=0&&n<=2)){
      throw RangeError('Invalid Ivy Cube leaf permutation or corner twists.');
    }
    this.leaves=Array.from(leaves);this.twists=Array.from(twists);
  }
  snapshot(){return {leaves:this.leaves.slice(),twists:this.twists.slice()};}
  get solved(){return this.leaves.every((piece,face)=>piece===face)&&this.twists.every(n=>n===0);}
  get faces(){
    return ivySurfaces.map(surface=>{
      const {face,normal,corner}=surface;
      if(corner===null) return {...surface,color:ivyColors[this.leaves[face]]};
      const twist=this.twists[corner];
      const home=twist===0?face:normalIndex.get(String(ivyRotate(normal,corner,twist===2?1:-1)));
      return {...surface,color:ivyColors[home]};
    });
  }
  turn(move){
    if(!Number.isInteger(move?.corner)||!ivyCorners[move.corner]||!signs.includes(move.direction))return false;
    const next=this.leaves.slice();
    ivyDestinations[ivyMoveId(move)].forEach((dest,face)=>{next[dest]=this.leaves[face];});
    this.leaves=next;
    this.twists[move.corner]=mod3(this.twists[move.corner]+move.direction);
    return true;
  }
  scramble(random=Math.random,length=16){
    if(!Number.isSafeInteger(length)||length<0)throw RangeError('Enter a nonnegative whole scramble length.');
    const word=[];
    while(word.length<length){
      const previous=word.at(-1)?.corner;
      let corner=Math.floor(random()*(previous===undefined?4:3));
      if(previous!==undefined&&corner>=previous)corner++;
      word.push({corner,direction:random()<.5?-1:1});
    }
    return word;
  }
}
