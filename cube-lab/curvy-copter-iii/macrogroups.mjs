import {action} from '../gear-cube/stabilizer.mjs';
import {canonicalShape,isFlat,shapePath,table} from './shape.mjs';
import {angle,axes,home,legal,moves,perform,turn} from './model.mjs';
import {apply,pieces} from './geometry.mjs';
const h=home();
const round=v=>v.map(x=>Math.round(x*1e6)).join(',');
const marker=(points,m)=>points.map(p=>round(apply(m,p))).sort().join('/');
const exterior=pieces.flatMap(({faces},i)=>faces.filter(f=>f.color).map(f=>({i,v:f.v,color:f.color})));
const positions=new Map(exterior.map(({i,v},j)=>[marker(v,h[i]),j]));
export const pointer=q=>exterior.map(({i,v})=>positions.get(marker(v,q[i])));
export const colorsSolved=q=>pointer(q).every((at,i)=>exterior[at]?.color===exterior[i].color);
export const goal=Uint16Array.from(exterior,(_,i)=>i);
const invert=m=>({axis:m.axis,angle:-m.angle});
const toWord=path=>path.map(m=>({axis:m.axis,angle:angle(m)}));
export const reverse=path=>path.slice().reverse().map(invert);
export function applyWord(q,word){
 for(const step of word){
  const move=legal(q,step.axis).find(m=>Math.abs(Math.sin((angle(m)-step.angle)/2))<1e-7);
  if(!move)return null;
  q=perform(q,move);
 }
 return q;
}
const equal=(a,b)=>Math.abs(Math.sin((a-b)/2))<1e-7;
export const shorten=word=>{
 const out=[];
 for(const m of word){
  if(out.at(-1)?.axis===m.axis){
   const previous=out.pop(),v=m.angle+previous.angle;
   const a=Math.atan2(Math.sin(v),Math.cos(v));
   if(!equal(a,0))out.push({axis:m.axis,angle:a});
  }else out.push(m);
 }
 return out;
};
export function loops(max){
 const known=table(), methods=new Map(), placed=new Set();
 for(const {q,path} of known.values()){
  for(const m of moves(q)){
   if(path.at(-1)?.axis===m.axis)continue;
   const next=perform(q,m), key=canonicalShape(next);
   const to=known.get(key);if(!to)continue;
   const seq=shorten([...toWord(path),...toWord([m]),...reverse(toWord(to.path))]);
   if(!seq.length)continue;
   const stamp=seq.map(m=>m.axis+':'+Math.round(Math.abs(Math.sin(m.angle))<1e-7?Math.PI*1e6:m.angle*1e6)).join(';');
   if(placed.has(stamp))continue;
   placed.add(stamp);
   const result=applyWord(h,seq);
   if(!result||!isFlat(result))continue;
   const p=pointer(result);
   if(p.includes(undefined)||new Set(p).size!==p.length)continue;
   const degree=p.reduce((s,v,i)=>s+Number(v!==i),0);
   if(!degree)continue;
   const key2=String.fromCharCode(...p), existing=methods.get(key2);
   if(!existing||seq.length<existing.seq.length)methods.set(key2,{seq,p,degree});
  }
 }
 const all=[...methods.values()], sorted=all.sort((a,b)=>a.seq.length-b.seq.length||a.degree-b.degree);
 return max?sorted.slice(0,max):sorted;
}
export function generators(methods){
 const g=methods.flatMap(({p},i)=>action(Uint16Array.from(p),i));
 for(const a of g)a.word.length=methods[a.word.move>>1].seq.length;
 return g;
}
