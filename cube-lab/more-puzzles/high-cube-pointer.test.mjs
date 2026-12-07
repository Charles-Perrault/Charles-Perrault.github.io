import assert from 'node:assert/strict';
import test from 'node:test';
import { highCube } from './high-cube.mjs';
import { projectedStickerAt, projectedTurn } from './high-cube-pointer.mjs';

const view={yaw:.7,pitch:.5,zoom:1,axis:4,tilt:0,explode:.24,cut:0,focus:-1,interior:false};
const width=420,height=360;
const pick=(cube,options,fallback)=>{
  for(let y=105;y<255;y+=4)for(let x=110;x<310;x+=4){
    const hit=projectedStickerAt(cube,options,width,height,x,y,fallback,2);
    if(hit)return hit;
  }
};
test('visible projected stickers select legal and reversible turns in dimensions 5–10',()=>{
  for(let d=5;d<=10;d++){
    const cube=highCube(2,d);
    for(const fallback of [false,true]){
      // A focused facet only exposes its own physical outer layer.
      for(const focus of [2*d-2,2*d-1]){
        const hit=pick(cube,{...view,focus,axis:d-1},fallback);
        assert.equal(hit.facet,focus);
        assert.equal(hit.layer,focus%2?0:1);
        const command=projectedTurn(cube,hit,20,9);
        const move=cube.moves.find(m=>['a','b','c','layer'].every(k=>m[k]===command[k]));
        assert.ok(move);
        cube.turn(move,command.direction);assert.notDeepEqual(cube.state,cube.home);
        cube.turn(move,-command.direction);assert.deepEqual(cube.state,cube.home);
      }
    }
  }
});
test('empty projected space does not select a turn',()=>{
  const cube=highCube(2,5);
  assert.equal(projectedStickerAt(cube,view,width,height,0,0),undefined);
});
