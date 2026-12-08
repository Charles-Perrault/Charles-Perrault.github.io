import test from 'node:test';
import assert from 'node:assert/strict';
import { axes, spin } from './geometry.mjs';
import { angleDelta, stops } from './model.mjs';
import { compose, deltas, exactIdentity, poseKey, poseData, readPose, toFloat } from './exact-poses.mjs';
test('exact detent deltas match Rodrigues and invert without floating-point drift',()=>{
  for(const [axis,starts] of deltas.entries()) for(const [from,targets] of starts.entries()) for(const [to,delta] of targets.entries()){
    const angle=angleDelta(from,to), expected=toFloat(exactIdentity).map(v=>spin(v,axes[axis],angle));
    assert.ok(toFloat(delta).every((v,j)=>v.every((x,i)=>Math.abs(x-expected[j][i])<1e-12)));
    assert.equal(poseKey(compose(deltas[axis][to][from],delta)),poseKey(exactIdentity));
  }
});
test('a large rational pose serializes reversibly and reflects no determinant flips',()=>{
  let pose=exactIdentity;
  const orientations=[];
  for(let i=0;i<210;i++) {
    const axis=i%2, from=i%stops.length, to=(i+1)%stops.length;
    pose=compose(deltas[axis][from][to],pose);orientations.push([axis,from,to]);
  }
  assert.equal(poseKey(readPose(JSON.parse(JSON.stringify(poseData(pose))))),poseKey(pose));
  for(const [axis,from,to] of orientations.reverse())pose=compose(deltas[axis][to][from],pose);
  assert.equal(poseKey(pose),poseKey(exactIdentity));
});
