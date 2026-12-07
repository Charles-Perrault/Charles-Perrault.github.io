import assert from 'node:assert/strict';
import {test} from 'node:test';
import {hypercube} from './model.mjs';
import {highCube, stickerIndex} from './high-cube.mjs';
import {facetAxes, facetRanges, facetStickerIndex, facetTurn, tesseractEdges} from './hypercube-atlas.mjs';

test('4D outline has exactly 16 vertices, 32 edges, and four edges at each vertex',()=>{
  for(const tilt of [0,.2,.8]){
    const incidence=new Map();
    for(const {from,to} of tesseractEdges(tilt)){
      for(const vertex of [from,to])incidence.set(String(vertex),(incidence.get(String(vertex))??0)+1);
    }
    assert.equal(incidence.size,16);
    assert.equal(tesseractEdges(tilt).length,32);
    assert.ok([...incidence.values()].every(degree=>degree===4));
  }
});

test('boundary sampling stays ordered for arbitrary large side lengths and full resolution for small grids',()=>{
  for(const n of [2,3,4,7,64,99,100,10379]){
    const ranges=facetRanges(n,64);
    assert.equal(ranges.length,Math.min(n,64));
    assert.equal(ranges[0].start,0);
    assert.equal(ranges.at(-1).end,1);
    assert.ok(ranges.every(({start,end,index},i)=>index>=0&&index<n&&
      (i===0||(index>ranges[i-1].index&&start===ranges[i-1].end))&&start<end));
    if(n<=64)assert.deepEqual(ranges.map(({index})=>index),Array.from({length:n},(_,i)=>i));
  }
});

test('every facet reads real sticker colors and uses a legal non-overlapping plane and slice',()=>{
  for(const [d,n] of [[4,4],[4,35],[5,4],[6,3],[7,2],[8,2],[9,2],[10,2]]){
    const cube=d===4?hypercube(n):highCube(n,d), point=Array(d).fill(1);
    for(let facet=0;facet<2*d;facet++){
      const axes=facetAxes(d,facet), c=facet>>1;
      assert.equal(axes.length,d-1);
      assert.ok(!axes.includes(c));
      const coordinates=point.map((_,axis)=>(facet+axis)%n);
      assert.equal(facetStickerIndex(n,d,facet,coordinates),stickerIndex(n,d,facet,coordinates));
      const sticker=facetStickerIndex(n,d,facet,coordinates);
      assert.equal(cube.state[sticker],facet);
      const wanted=facetTurn(n,d,facet);
      const move=cube.moves.find(({a,b,c,layer})=>a===wanted.a&&b===wanted.b&&c===wanted.c&&layer===wanted.layer);
      assert.ok(move);
      // Reuse actual turn permutations, not synthetic reassignment of colors.
      cube.turn(move,1);
      cube.turn(move,-1);
      assert.ok(cube.state.every((value,id)=>value===cube.home[id]));
      if(d===4&&n>20)break; // Only one expensive large-cube turn is needed.
    }
  }
});
