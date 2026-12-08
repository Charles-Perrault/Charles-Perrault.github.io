import {test} from 'node:test';
import assert from 'node:assert/strict';
import {surface,A1,A2,apply,dot,eps,rotors} from './geometry.mjs';
import {axes,cut,depth,phases,pieces,poses,NEUTRAL,home,inverse,key,moves,phase,read,solved,turn,write} from './model.mjs';
import {solve} from './solver.mjs';
const initial=home(), captures=axes.map((_,i)=>cut(initial,i));
const owners=pieces.map((_,p)=>captures.flatMap((xs,a)=>xs.includes(p)?[a]:[]));
const poseId=(axis,stop)=>stop===NEUTRAL?0:1+9*axis+stop;
const side=(piece,id,axis)=>{
  const ds=piece.vertices.map(v=>dot(apply(poses[id],v),axes[axis].normal)-depth);
  return Math.min(...ds)<-eps&&Math.max(...ds)>eps?-1:Number(Math.max(...ds)>eps);
};
test('archived snub geometry, four colors, and two nonstandard stop angles',()=>{
  assert.equal(surface.filter(f=>f.v.length===4).length,6);
  assert.equal(surface.filter(f=>f.v.length===3).length,32);
  assert.equal(axes.length,24);
  assert.equal(pieces.length,61);
  assert.equal(new Set(rotors).size,24);
  assert.equal(phases.length,9);
  assert.ok(Math.abs(A1*180/Math.PI-97.69871758)<1e-7);
  assert.ok(Math.abs(A2*180/Math.PI-55.58431760)<1e-7);
  assert.equal(owners.filter(o=>o.length===2).length,12);
  assert.equal(owners.filter(o=>o.length===0).length,1);
  assert.ok(owners.every(o=>o.length<=2));
});
test('all initial turns are reversible; shifted bands block cuts from geometry',()=>{
  assert.equal(moves(initial).length,192);
  for(const move of moves(initial)){
    const q=turn(initial,move);
    assert.ok(q);
    assert.ok(solved(turn(q,inverse(move))));
    assert.ok(axes.some((_,i)=>cut(q,i)===null));
  }
});
test('every potential transfer of a moved band is blocked by a private co-rotating piece',()=>{
  let witnessed=0;
  for(const {axis,to} of moves(initial))for(const p of captures[axis])for(let other=0;other<axes.length;other++){
    if(other===axis||side(pieces[p],poseId(axis,to),other)!==1)continue;
    assert.ok(captures[axis].some(q=>owners[q].length===1&&side(pieces[q],poseId(axis,to),other)===-1));
    witnessed++;
  }
  assert.equal(witnessed,12);
});
test('the twelve local band-pair graphs never leave an active shaft missing an unowned band',()=>{
  let count=0;
  for(let a=0;a<axes.length;a++)for(let b=a+1;b<axes.length;b++){
    const shared=captures[a].filter(p=>captures[b].includes(p));
    if(!shared.length)continue;
    assert.equal(shared.length,1);
    count++;
    // Keep only the two shafts’ private pieces and their one shared band.
    // Other pieces may add restrictions, but cannot remove these witnesses.
    const subset=[...new Set([...captures[a],...captures[b]])].filter(p=>owners[p].length===1||shared.includes(p));
    const h=subset.map(()=>0),queue=[h],visited=new Set([key(h)]);
    for(const q of queue){
      const stop=axis=>{const id=q[subset.indexOf(rotors[axis])];return id?(id-1)%9:NEUTRAL;};
      if([a,b].some(axis=>stop(axis)!==NEUTRAL))assert.notEqual(q[subset.indexOf(shared[0])],0);
      for(const axis of [a,b]){
        const sides=q.map((event,i)=>side(pieces[subset[i]],event,axis));
        if(sides.includes(-1))continue;
        const from=stop(axis),expected=poseId(axis,from);
        assert.ok(q.every((event,i)=>!sides[i]||event===expected));
        for(let to=0;to<phases.length;to++){
          if(to===from)continue;
          const next=q.map((event,i)=>sides[i]?poseId(axis,to):event), k=key(next);
          if(!visited.has(k)){visited.add(k);queue.push(next);}
        }
      }
    }
    assert.equal(queue.length,25);
  }
  assert.equal(count,12);
});
test('state-only greedily releases imported deep states, at most once per active rotor',()=>{
  let seed=137138;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  let cases=0;
  for(const lengths of [[1,2,3,5,8,16,24,28,32,40,100,1000,10_000],Array(100).fill(100)]){
    for(const n of lengths){
      let q=initial;
      for(let i=0;i<n;i++){
        const can=moves(q), move=can[Math.floor(rand()*can.length)];
        q=turn(q,move);
      }
      q=read(JSON.parse(JSON.stringify(write(q))));
      const expected=axes.filter((_,i)=>phase(q,i)!==NEUTRAL).length;
      const solution=solve(q);
      assert.equal(solution.length,expected);
      assert.ok(solved(solution.reduce((s,m)=>turn(s,m),q)));
      cases++;
    }
  }
  assert.equal(cases,113);
});
test('reject states separating a band from its shaft',()=>{
  const q=turn(initial,moves(initial)[0]);const altered=q.slice();
  altered[rotors[0]]=0;
  assert.throws(()=>read(write(altered)),/separated/);
});
