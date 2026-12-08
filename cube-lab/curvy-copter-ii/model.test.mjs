import {test} from 'node:test';
import assert from 'node:assert/strict';
import {axes,home,inverse,moves,phase,read,turn,write,key,pieces,cut} from './model.mjs';
import {canonicalShape,table} from './shape.mjs';
import {solve,solved} from './solver.mjs';
import {prepareFinish} from './finish.mjs';
import {applyWord,goal,pointer} from './macrogroups.mjs';
import macroWords from './macros.mjs';
const h=home();
test('deeper archived Curvy Copter II has 75 cells, hidden edge rotors, and twelve jumbling axes',()=>{
  assert.equal(pieces.length,75);
  assert.equal(pieces.filter(p=>p.faces.some(f=>f.color)).length,62);
  const memberships=pieces.map((_,j)=>axes.filter((_,i)=>cut(h,i).includes(j)).length);
  assert.equal(pieces.filter((p,j)=>memberships[j]===1&&p.faces.every(f=>!f.color)).length,12);
  assert.equal(axes.length,12);
  assert.equal(moves(h).length,60);
  for(const move of moves(h)){
    const q=turn(h,move);
    assert.equal(key(turn(q,inverse(move))),key(h));
    if(move.to!==3){
      assert.notEqual(canonicalShape(q),canonicalShape(h));
      assert.ok(new Set(moves(q).map(m=>m.axis)).size<12);
    }
  }
});
test('native three-turn shape lookup contains 3,017 states',()=>assert.equal(table().size,3017));
test('exact sticker compression exposes two independent 24-position cycles with complete triple tables',()=>{
  const macros=macroWords.map(w=>{
    const seq=w.map(([axis,n])=>({axis,angle:n/1e7})), result=applyWord(h,seq);
    assert.ok(result);
    const p=pointer(result);assert.equal(new Set(p).size,goal.length);
    assert.ok(!p.includes(undefined));
    return {seq,p};
  });
  const finish=prepareFinish(macros,goal.length);
  assert.equal(goal.length,270);
  assert.equal(finish.projection.base.length,102);
  assert.deepEqual(finish.pure.map(({orbit,table})=>[orbit.length,table.size]),[[24,4048],[24,4048]]);
});
test('whole puzzle history-free imports solve after full jumble scrambles through 10,000 turns',()=>{
  let peak=0;
  for(const [seed,n] of [...Array.from({length:20},(_,i)=>[i+55,100]),[821,1000],[23748,10_000]]){
    let q=home(),s=seed;
    const rand=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
    let tilted=0;
    for(let i=0;i<n;i++){
      const choices=moves(q),m=choices[Math.floor(rand()*choices.length)];
      q=turn(q,m);
      assert.ok(q);
      assert.ok(axes.every((_,i)=>phase(q,i)>=0));
      if(![0,3].includes(m.to))tilted++;
    }
    assert.ok(tilted>0);
    const saved=JSON.parse(JSON.stringify(write(q)));
    assert.deepEqual(Object.keys(saved),['puzzle','version','poses']);
    const restored=read(saved);
    const solution=solve(restored,({label})=>{if(label.startsWith('Searching additional'))throw Error('Fast solve could not finish seed '+seed);});
    const final=solution.reduce((s,m)=>{const next=turn(s,m);assert.ok(next);return next;},restored);
    assert.ok(solved(final));
    peak=Math.max(peak,solution.length);
  }
  assert.ok(peak<2500);
});
test('rejects malformed pose files',()=>{
  assert.throws(()=>read({...write(h),puzzle:'curvy-copter'}),/state/);
  const q=write(h);q.poses[0][1]=.9;
  assert.throws(()=>read(q),/pose/);
});
