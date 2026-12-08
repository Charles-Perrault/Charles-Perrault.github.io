import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {keepCell,variants} from './variant-config.mjs';

for(const [mode,count] of [['2x3x3',18],['2x2x3',12],['2x2x2',8]]){
  const initial=[];
  for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){
    if(keepCell(x,y,z,mode))initial.push([x,y,z]);
  }
  assert.equal(initial.length,count);
  assert.ok(Object.hasOwn(variants,mode));
  const test=`
    import assert from 'node:assert/strict';
    globalThis.location={search:'?mode='+process.argv[1]};
    const {mode,pieces,home,moving,moves,scramble,solved,turn,validState}=await import('./model.mjs');
    const {solve}=await import('./solver.mjs');
    assert.equal(mode,process.argv[1]);
    assert.equal(pieces.length,${count});
    assert.deepEqual(new Set(pieces.map(p=>p.center.join(','))),new Set(${JSON.stringify(initial)}.map(p=>p.join(','))));
    assert.ok(pieces.every(p=>p.faces.length===6&&p.faces.every(f=>Array.isArray(f.color)&&f.color.length===3)));
    const stationary=home(), genuinelyRead=JSON.parse(JSON.stringify(stationary));
    assert.ok(validState(genuinelyRead));assert.deepEqual(solve(genuinelyRead),[]);
    let max=0;
    for(let seed=1;seed<=8;seed++){
      let rng=seed,state=home();
      const random=()=>((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/4294967296);
      const path=scramble(state,120,random);
      assert.equal(path.length,120);
      state=path.reduce((s,m)=>{assert.ok(moving(s,m));return turn(s,m);},state);
      assert.ok(validState(state));
      const plan=solve(JSON.parse(JSON.stringify(state)));
      for(const m of plan){assert.ok(moves[m]);assert.ok(moving(state,m));state=turn(state,m);}
      assert.ok(solved(state));
      max=Math.max(max,plan.length);
    }
    console.log(mode, pieces.length, 'painted cubies; eight 120-turn imports/replays; longest plan', max);
  `;
  const result=spawnSync(process.execPath,['--input-type=module','--eval',test,mode],{cwd:new URL('./',import.meta.url),encoding:'utf8'});
  assert.equal(result.status,0,result.stderr||String(result.error));
  process.stdout.write(result.stdout);
}
