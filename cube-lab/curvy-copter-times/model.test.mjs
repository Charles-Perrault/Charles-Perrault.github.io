import {test} from 'node:test';
import assert from 'node:assert/strict';
import {axes,home,inverse,moves,phase,read,turn,write,key,pieces} from './model.mjs';
import {canonicalShape,table} from './shape.mjs';
import {solve,solved} from './solver.mjs';
import {prepareFinish} from './finish.mjs';
import {applyWord,goal,pointer} from './macrogroups.mjs';
import macroWords from './macros.mjs';
const h=home();
test('standalone archive has 12 edge jumble and 8 independent 120° vertex axes',()=>{
  assert.equal(pieces.length,101);
  assert.equal(pieces.filter(p=>p.faces.some(f=>f.color)).length,92);
  assert.equal(axes.filter(a=>a.kind==='edge').length,12);
  assert.equal(axes.filter(a=>a.kind==='vertex').length,8);
  assert.equal(moves(h).length,76);
  for(const m of moves(h)){
    const q=turn(h,m);
    assert.equal(key(turn(q,inverse(m))),key(h));
    if(axes[m.axis].kind==='vertex')assert.equal(key(turn(turn(q,m),m)),key(h));
    else if(m.to!==3)assert.notEqual(canonicalShape(q),canonicalShape(h));
  }
  assert.equal(table().size,3017);
});
test('normalized loop action has 120 representatives and complete triple families',()=>{
  const macros=macroWords.map(w=>{
    const seq=w.map(([axis,n])=>({axis,angle:n/1e7})), result=applyWord(h,seq);
    assert.ok(result);
    const p=pointer(result);assert.equal(new Set(p).size,goal.length);
    assert.ok(!p.includes(undefined));return {seq,p};
  });
  const finish=prepareFinish(macros,goal.length);
  assert.equal(goal.length,312);
  assert.equal(finish.projection.base.length,120);
  assert.deepEqual(finish.pure.map(({orbit,table})=>[orbit.length,table.size]),[[24,4048],[24,4048]]);
});
test('full history-free edge/vertex imports solve after up to ten thousand mixed turns',()=>{
  let peak=0;
  for(const [seed,n] of [...Array.from({length:20},(_,i)=>[i+165,100]),[821,1000],[23748,10_000]]){
    let q=home(),s=seed;
    const rand=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
    let tilted=0,corners=0;
    for(let i=0;i<n;i++){
      const choices=moves(q),m=choices[Math.floor(rand()*choices.length)];
      q=turn(q,m);
      assert.ok(q);
      assert.ok(axes.every((_,i)=>phase(q,i)>=0));
      if(axes[m.axis].kind==='vertex')corners++;
      else if(![0,3].includes(m.to))tilted++;
    }
    assert.ok(tilted>0&&corners>0);
    const saved=JSON.parse(JSON.stringify(write(q)));
    assert.deepEqual(Object.keys(saved),['puzzle','version','poses']);
    const restored=read(saved);
    const solution=solve(restored,({label})=>{if(label.startsWith('Searching additional'))throw Error('Fast solve could not finish seed '+seed);});
    const final=solution.reduce((s,m)=>{const next=turn(s,m);assert.ok(next);return next;},restored);
    assert.ok(solved(final));
    peak=Math.max(peak,solution.length);
  }
  assert.ok(peak<2000);
});
test('rejects malformed pose files and alternate definitions',()=>{
  assert.throws(()=>read({...write(h),puzzle:'curvy-copter-times-no-overhang'}),/state/);
  const q=write(h);q.poses[0][1]=.9;
  assert.throws(()=>read(q),/pose/);
});
