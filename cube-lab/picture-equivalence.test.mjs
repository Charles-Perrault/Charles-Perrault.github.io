import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Cube, parseMoves } from './cube.mjs';
import { PictureState } from './cube-display.mjs';
import { isPictureSolved, pictureFaceGroups } from './picture-equivalence.mjs';
import { finishPicture } from './picture-solver.mjs';
import { solveBlindCentersInPlace } from './solver.mjs';

const interchangeable = [0,1,0,3,0,5];
const distinct = [0,1,2,3,4,5];

test('group exact full rendered crops, not similar or rotated images', () => {
  const tile=2, width=tile*6, data=new Uint8ClampedArray(width*tile*4);
  const colors=[1,11,23,42,1,1];
  for (let y=0; y<tile; y++) for (let x=0; x<width; x++) {
    const i=(y*width+x)*4;
    data.set([colors[Math.floor(x/tile)],19*x%tile,71*y,255],i);
  }
  // Face 5 uses the same image except for one sample on one tile.
  data[(width+tile*5)*4+1]++;
  const image={data,width,height:tile};
  assert.deepEqual(pictureFaceGroups(image),[0,1,2,3,0,5]);
  assert.deepEqual(pictureFaceGroups(data,tile),[0,1,2,3,0,5]);
  assert.throws(() => pictureFaceGroups({...image,width:10}),/six-face square RGBA/);
});

test('a legal same-image cross-face center cycle is solved despite hidden color mismatch', () => {
  const state = new PictureState(4), colors = new Cube(4);
  const selected = [0,2,4];
  const moves = [];
  solveBlindCentersInPlace(colors, ({moves:chunk}) => moves.push(...chunk),
    (face,row,col,slots,layers) => {
      const next = row===1 && col===1 && selected.includes(face)
        ? selected[(selected.indexOf(face)+1)%selected.length] : face;
      return slots.findIndex(([f,r,c])=>f===next&&layers[r]===row&&layers[c]===col);
    });
  assert.ok(moves.length);
  for (const move of moves) {state.apply(move); colors.apply(move);}
  assert.equal(state.isSolved(),false);
  assert.equal(colors.isSolved(),false);
  assert.equal(isPictureSolved(state),false);
  assert.equal(isPictureSolved(state,distinct),false);
  assert.equal(isPictureSolved(state,interchangeable),true);
  const extra=[];
  finishPicture(state,move=>extra.push(move),interchangeable);
  assert.deepEqual(extra,[],'the visual goal requires no strict-color repair');
});

test('same-image lookalikes must still match the corresponding tile and rotation', () => {
  const state = new PictureState(3);
  const [cols,rows,faces,turns]=state.channels;
  faces.setSticker(0,1,1,2);
  assert.equal(isPictureSolved(state,interchangeable),true);
  turns.setSticker(0,1,1,1);
  assert.equal(isPictureSolved(state,interchangeable),false);
  turns.setSticker(0,1,1,0);
  for (const channel of [cols,rows]) {
    channel.setSticker(0,1,1,0);
    assert.equal(isPictureSolved(state,interchangeable),false);
    channel.setSticker(0,1,1,1);
  }
  faces.setSticker(0,1,1,1);
  assert.equal(isPictureSolved(state,interchangeable),false);
});

test('strict finishing still replays successfully for six distinct images', () => {
  const state=new PictureState(3);
  for (const move of parseMoves(Array(5).fill("R U R' U").join(' '),3)) state.apply(move);
  assert.equal(isPictureSolved(state,distinct),false);
  const plan=[];
  const replay = new PictureState(3,{
    faces:state.channels.map(channel=>channel.faces.map(face=>face.slice())),
    orientations:state.channels[0].orientations,
  });
  finishPicture(state,move=>plan.push(move),distinct);
  assert.ok(plan.length);
  for (const move of plan) replay.apply(move);
  assert.equal(isPictureSolved(replay,distinct),true);
});
