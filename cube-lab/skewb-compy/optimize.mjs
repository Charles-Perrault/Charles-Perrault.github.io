// Orthogonal slices on the same body diagonal commute. Collect each run
// into four layer exponents; equal cap and inner powers are one wide turn.
import { moves } from './model.mjs';
export function reduceLayers(word){
  const result=[];
  for(let i=0;i<word.length;){
    const c=moves[word[i]].corner, a=Math.min(c,7-c);
    const powers=[[0,0],[0,0]];
    while(i<word.length){
      const m=moves[word[i]], x=Math.min(m.corner,7-m.corner);
      if(x!==a)break;
      const e=powers[Number(m.corner!==a)], d=m.direction<0?2:1;
      if(m.layer!=='inner')e[0]=(e[0]+d)%3;
      if(m.layer!=='outer')e[1]=(e[1]+d)%3;
      i++;
    }
    for(let j=0;j<2;j++){
      const c=j===0?a:7-a, [outer,inner]=powers[j];
      if(outer&&outer===inner)result.push(c*6+4+Number(outer===1));
      else {
        if(outer)result.push(c*6+Number(outer===1));
        if(inner)result.push(c*6+2+Number(inner===1));
      }
    }
  }
  return result;
}
