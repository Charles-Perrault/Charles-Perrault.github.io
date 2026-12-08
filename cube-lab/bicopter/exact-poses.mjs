// For an axis (0,-1,1) or (1,0,1) normalized by sqrt(2), Rodrigues'
// entries at any allowed detent are integers divided by 3. In particular
// cos(acos(1/3))=1/3 and sin(acos(1/3))/sqrt(2)=2/3.
const coordAxes=[[0,-1,1],[1,0,1]];
const detents=[[0,1,0],[0,-1,0],[1,1,2],[1,1,-2],[1,-1,2],[1,-1,-2]];
const norm=({num,exponent})=>{
 while(exponent>0&&num.every(value=>value%3n===0n)){num=num.map(value=>value/3n);exponent--;}
 return {num,exponent};
};
const transpose=({num,exponent})=>({
 exponent,
 num:num.map((_,i)=>num[(i%3)*3+Math.floor(i/3)]),
});
export function compose(left,right){
 return norm({exponent:left.exponent+right.exponent,num:left.num.map((_,i)=>{
  const row=i%3,col=i-row;
  return left.num[row]*right.num[col]+left.num[row+3]*right.num[col+1]+left.num[row+6]*right.num[col+2];
 })});
}
export const exactIdentity={num:[1n,0n,0n,0n,1n,0n,0n,0n,1n],exponent:0};
const at=(axis,detent)=>{
 const [exponent,c,s]=detents[detent], den=exponent?3:1, raw=coordAxes[axis];
 const num=exactIdentity.num.map((identity,i)=>{
  const row=i%3,col=(i-row)/3;
  const wedge=raw[(row+1)%3]*Number(col===(row+2)%3)-raw[(row+2)%3]*Number(col===(row+1)%3);
  return BigInt(c*Number(identity)+(den-c)/2*raw[row]*raw[col]+s*wedge);
 });
 return norm({exponent,num});
};
const stops=coordAxes.map((_,axis)=>detents.map((_,detent)=>at(axis,detent)));
export const deltas=stops.map(row=>row.map(from=>row.map(to=>compose(to,transpose(from)))));
export const poseKey=({num,exponent})=>exponent+':'+num.join(',');
export const poseData=({num,exponent})=>[exponent,...num.map(String)];
export function readPose(data) {
 if(!Array.isArray(data)||data.length!==10||!Number.isSafeInteger(data[0])||data[0]<0||data[0]>8192||
   data.slice(1).some(value=>typeof value!=='string'||! /^-?\d{1,4000}$/.test(value)))return null;
 const pose=norm({exponent:data[0],num:data.slice(1).map(BigInt)});
 const squared=compose(pose,transpose(pose));
 if(squared.exponent!==0||squared.num.some((value,i)=>value!==exactIdentity.num[i]))return null;
 const [a,b,c,d,e,f,g,h,i]=pose.num;
 const determinant=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);
 return determinant>0n?pose:null;
}
export function toFloat({num,exponent}) {
 const den=3n**BigInt(exponent), precision=1n<<53n;
 const numeric=num.map(value=>Number(value*precision/den)/Number(precision));
 return [numeric.slice(0,3),numeric.slice(3,6),numeric.slice(6,9)];
}
