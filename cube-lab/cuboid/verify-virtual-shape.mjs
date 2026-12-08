// Verify a stable-parity virtual solve by permuting the actual padded
// occupancy on each real plane. The renderer's skin and per-piece pose
// caches are unnecessary in this private worker scratch copy.
const axes=[0,1,2];
const signed=(word)=>(word<<13)>>16;
function colorTransport(axis,turn){
  const lut=new Uint32Array(1<<18), a=(axis+1)%3,b=(axis+2)%3;
  const toShift=Uint8Array.from({length:6},(_,n)=>{
    const normal=n>>1,sg=n&1?-1:1;
    if(normal===axis)return n*3;
    if(turn===2)return (n^1)*3;
    const to=normal===a?b:a;
    return (2*to+Number(sg*(normal===a?turn:-turn)<0))*3;
  });
  return function move(paint,id){
    if(!id)return;
    const before=paint[id-1];
    if(!before)return;
    let next=lut[before];
    if(!next){
      for(let n=0;n<6;n++)next|=(before>>(3*n)&7)<<toShift[n];
      lut[before]=next;
    }
    paint[id-1]=next;
  };
}

function kernel(model,axis,turn) {
  const a=(axis+1)%3,b=(axis+2)%3, bias=model.bias, parity=model.parity, scale=model.stride;
  const firstA=-bias+((-bias&1)!==parity[a]?1:0), firstB=-bias+((-bias&1)!==parity[b]?1:0);
  const na=1-firstA,nb=1-firstB, groups=[null,[],[],null,[]];
  const seen=new Uint8Array(na*nb);
  for(let u=0;u<na;u++)for(let v=0;v<nb;v++){
    const at=u*nb+v;
    if(seen[at])continue;
    const cycle=[];
    let x=2*u+firstA,y=2*v+firstB;
    do{
      const i=((x-firstA)>>1)*nb+((y-firstB)>>1);
      if(seen[i])throw new Error('Cuboid lattice turn is not a rotation cycle.');
      seen[i]=1;
      cycle.push({offset:((x+bias)>>1)*scale[a]+((y+bias)>>1)*scale[b],x:x+bias,y:y+bias});
      [x,y]=turn===2?[-x,-y]:[-turn*y,turn*x];
    }while(x!==2*u+firstA||y!==2*v+firstB);
    groups[cycle.length].push(...cycle);
  }
  const [single,pairs,quads]=[1,2,4].map(len=>{
    const group=groups[len];
    return {
      offsets:Int32Array.from(group,s=>s.offset),
      xs:Uint16Array.from(group,s=>s.x),
      ys:Uint16Array.from(group,s=>s.y),
    };
  });
  const transport=colorTransport(axis,turn);
  return (grid,paint,counts,coordinate)=>{
    const base=((coordinate+bias)>>1)*scale[axis], cx=counts[a],cy=counts[b];
    for(const offset of single.offsets)transport(paint,grid[base+offset]);
    const pair=pairs.offsets;
    for(let i=0;i<pair.length;i+=2){
      const x=base+pair[i],y=base+pair[i+1],p=grid[x],q=grid[y];
      if(!(p|q))continue;
      grid[x]=q;grid[y]=p;
      if(!p!==!q){
        const delta=p?-1:1;
        cx[pairs.xs[i]]+=delta;cx[pairs.xs[i+1]]-=delta;
        cy[pairs.ys[i]]+=delta;cy[pairs.ys[i+1]]-=delta;
      }
      transport(paint,p);transport(paint,q);
    }
    const quad=quads.offsets;
    for(let i=0;i<quad.length;i+=4){
      const x=base+quad[i],y=base+quad[i+1],z=base+quad[i+2],w=base+quad[i+3];
      const p=grid[x],q=grid[y],r=grid[z],s=grid[w];
      if(!(p|q|r|s))continue;
      grid[x]=s;grid[y]=p;grid[z]=q;grid[w]=r;
      if(!p||!q||!r||!s){
        let d=Number(Boolean(s))-Number(Boolean(p));
        cx[quads.xs[i]]+=d;cy[quads.ys[i]]+=d;
        d=Number(Boolean(p))-Number(Boolean(q));
        cx[quads.xs[i+1]]+=d;cy[quads.ys[i+1]]+=d;
        d=Number(Boolean(q))-Number(Boolean(r));
        cx[quads.xs[i+2]]+=d;cy[quads.ys[i+2]]+=d;
        d=Number(Boolean(r))-Number(Boolean(s));
        cx[quads.xs[i+3]]+=d;cy[quads.ys[i+3]]+=d;
      }
      transport(paint,p);transport(paint,q);transport(paint,r);transport(paint,s);
    }
  };
}

export function verifyStableShapeTurns(model,words,frame,receive,onProgress=()=>{},normalizeSole=false){
  const {bias,parity,dimensions,homePaint}=model;
  const grid=model.grid.slice(),paint=model.paint.slice(), counts=axes.map(a=>model.counts[a].slice());
  const replay=axes.map(axis=>{
    const a=(axis+1)%3,b=(axis+2)%3;
    return parity[a]===parity[b]?[kernel(model,axis,1),kernel(model,axis,-1)]:
      [kernel(model,axis,2),kernel(model,axis,2)];
  });
  const tick=Math.max(1,Math.round(words.length/100));
  for(let i=0;i<words.length;i++){
    const token=words[i], axis=frame[(token>>1)&3], coord=signed(token), idx=coord+bias;
    const layers=counts[axis], n=token&1;
    if(axis===undefined||Math.abs(coord)>bias||(coord&1)!==parity[axis])
      throw new Error('Virtual Cuboid word used an invalid physical lattice plane.');
    if(!layers[idx])continue;
    let layer=0,levels=0;
    for(let k=0;k<layers.length;k++)if(layers[k]){
      if(k<idx)layer++;levels++;
    }
    const sole=levels===1&&parity[(axis+1)%3]!==parity[(axis+2)%3];
    if(sole&&!normalizeSole)throw new Error('Virtual Cuboid word reached a parity-changing real slice.');
    replay[axis][n](grid,paint,counts,coord);
    const move={axis,layer,direction:n?-1:1};
    receive(move);
    // On a sole slice the physical rule is quarter/quarter. Their
    // intermediate lattice is swapped, then the fixed parity returns,
    // and their composed exact action is this virtual half-turn.
    if(sole)receive(move);
    if(i%tick===0)onProgress(i/words.length);
  }
  let id=0;
  for(let x=0;x<dimensions[0];x++)for(let y=0;y<dimensions[1];y++)for(let z=0;z<dimensions[2];z++,id++){
    if(grid[model.index(2*x-dimensions[0]+1,2*y-dimensions[1]+1,2*z-dimensions[2]+1)]!==id+1||
       paint[id]!==homePaint[id])
      throw new Error('Physical Cuboid replay did not reach exact labeled positions and stickers.');
  }
}
