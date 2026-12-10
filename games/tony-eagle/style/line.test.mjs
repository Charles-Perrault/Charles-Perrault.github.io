import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
async function coach(){const file=new URL('./line.mjs',import.meta.url);assert.ok(fs.existsSync(file),'No strict line detector');return import(file);}
const seg=(sign,y)=>({steer:sign*.72,yawDelta:sign*.043,distance:.22,slope:.3,type:0,speed:8,y});
test('roll-off is not a ledge jump; an intentional landed ollie is',async()=>{
  const {ledgeJump}=await coach();
  const landing={air:22,distance:6,rise:.9,drop:1.24,takeoffType:1,takeoffId:3,landingId:5,speed:8};
  assert.equal(ledgeJump({...landing,ollie:false}),false);
  assert.equal(ledgeJump({...landing,ollie:true}),true);
  assert.equal(ledgeJump({...landing,ollie:true,drop:.2}),false);
  assert.equal(ledgeJump({...landing,ollie:true,takeoffType:0}),false);
});
test('counts a descending S-line, not turns in one direction, tiny steering noise, or flat ground',async()=>{
  const {carveSample}=await coach();
  for(const [signs,alter,expected] of [
    [[1,1,1], x=>x,0],[[1,-1,1],x=>({...x,yawDelta:x.yawDelta/20}),0],
    [[1,-1,1],x=>({...x,slope:0}),0],[[1,-1,1],x=>({...x,y:3}),0],
    [[1,-1,1],x=>x,1]
  ]){
    const memo={};let y=3,hits=0;
    for(const d of signs)for(let i=0;i<15;i++){y-=.03;if(carveSample(memo,alter(seg(d,y))))hits++;}
    assert.equal(hits,expected);
  }
});
test('repeated flat tricks decay rapidly without discounting the first ledge trick',async()=>{
  const {trickPayout}=await coach(), repeats=new Map();
  assert.equal(trickPayout(repeats,'flat','Corkscrew'),1);
  assert.equal(trickPayout(repeats,'flat','Corkscrew'),.22);
  assert.ok(trickPayout(repeats,'flat','Corkscrew')<.05);
  assert.equal(trickPayout(repeats,'ledge','Corkscrew'),1);
  assert.equal(trickPayout(repeats,'flat','Frontside 180'),1);
});
