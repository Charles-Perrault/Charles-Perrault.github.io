// QiYi/Yukang Wu 4-Leaf Clover Cube, not Leslie Le's overlapping-edge
// Trifurcation Cube nor the 2x2x2 hybrid Plus.
import { add, cross, dot, scale, rotate, edges, sides } from '../curvy-copter-plus/puzzle.mjs';
import { cubePoses, applyPose,
  tiles as straightTiles, parts as straightParts, stops, transform, cubeSlots, colorsAtSlots,
  isSolved as straightSolved } from '../helicopter-cube/model.mjs';
export {add, cross, dot, scale, rotate, edges, sides, cubePoses, transform, cubeSlots};

const epsilon = 1e-7;
const cut = Math.SQRT1_2;
export const parts = [...straightParts.map(({kind,moving})=>({kind,moving})),
  ...edges.map((_,edge)=>({kind:'edge',moving:[edge]}))];
export const pieceCount = parts.length;

// In cube coordinates ±1, every cut is a unit sphere centered on its
// edge midpoint, e.g. (1,1,0). These arcs meet the adjacent face center
// and the geometric cube corner, so the triple-overlap solid corner lies
// below the exterior. Intersecting on z=1 yields y=1-sqrt(1-x^2).
const arc = Array.from({length:25},(_,i)=>{
  const t = i/24 * Math.PI/2;
  return [Math.sin(t),1-Math.cos(t)];
});
const leaf = [[0,0], ...arc.slice(1), ...arc.slice(1,-1).reverse().map(([x,y])=>[y,x])];
const wedge = [...arc, ...arc.slice(1).reverse().map(([x,y])=>[x,-y])];

export const tiles = straightTiles.filter(t=>t.kind==='center').map(tile=>{
  const {face,neighbors:[a,b]}=tile;
  return {...tile,polygon:leaf.map(([x,y])=>add(sides[face].axis,add(scale(sides[a].axis,x),scale(sides[b].axis,y))))};
}).concat(edges.flatMap(({faces:[a,b]}, edge)=>[[a,b],[b,a]].map(([face,neighbor])=>{
  const p=sides[face].axis, q=sides[neighbor].axis, tangent=cross(p,q);
  return {kind:'edge',face,neighbors:[neighbor],moving:[edge],part:straightParts.length+edge,
    polygon:wedge.map(([x,y])=>add(p,add(scale(q,x),scale(tangent,y))))};
})));

// Geometry certificate: q = 2p/(1+|p|²) sends every physical spherical
// inequality to q·a ≤ 1/√2 for unit edge axis a. This commutes with every
// rotation. The image of the physical cube [-1,1]^3 is the WHOLE unit
// ball: p with norm ≤1 already cover that ball, and no other p maps
// outside. Thus the solid cut/capture question is exactly the extrema
// of a linear form on (Helicopter halfspaces intersected with the unit
// ball), even after arbitrarily many jumbles. We compare to the shipped
// Helicopter graph rather than assuming a deeper cut leaves it unchanged.
const planesOf = moving => edges.map(({axis},i)=>
  moving.includes(i)?[scale(axis,-1),-cut]:[axis,cut]);
const sub=(a,b)=>add(a,scale(b,-1));

function solid(moving) {
  const planes=planesOf(moving);
  const active = [];
  const vertices = [];
  const within = p=>dot(p,p)<1+epsilon && planes.every(([a,b])=>dot(a,p)<b+epsilon);
  const keep=(base,normals)=>{
    const radius = Math.sqrt(Math.max(0,1-dot(base,base)));
    if(dot(base,base)<=1+epsilon)active.push({base,normals,radius});
  };
  keep([0,0,0],[]);
  for (let i=0;i<planes.length;i++) {
    const [a,d]=planes[i];
    keep(scale(a,d),[a]);
    for(let j=i+1;j<planes.length;j++) {
      const [b,e]=planes[j], ab=dot(a,b), h=1-ab*ab;
      if(h<epsilon)continue;
      const base=add(scale(a,(d-ab*e)/h),scale(b,(e-ab*d)/h));
      const v=sub(b,scale(a,ab));
      keep(base,[a,scale(v,1/Math.hypot(...v))]);
      for(let k=j+1;k<planes.length;k++) {
        const [c,f]=planes[k], determinant=dot(a,cross(b,c));
        if(Math.abs(determinant)<epsilon)continue;
        const p=scale(add(add(scale(cross(b,c),d),scale(cross(c,a),e)),scale(cross(a,b),f)),1/determinant);
        if(within(p))vertices.push(p);
      }
    }
  }
  return {active,vertices,within};
}

const cutCache=parts.map(()=>new Map());
const solids=parts.map(({moving})=>solid(moving));
function sideOf(part, local) {
  const key=local.map(x=>Math.round(x*1e8)).join(',');
  const cache=cutCache[part];
  if(cache.has(key))return cache.get(key);
  const {active,vertices,within}=solids[part];
  let low=false,high=false;
  function inspect(p) {
    const x=dot(local,p)-cut;
    if(x < -epsilon)low=true;
    if(x > epsilon)high=true;
  }
  for(const point of vertices)inspect(point);
  for (const {base,normals,radius} of active) {
    if(low&&high)break;
    const v=normals.reduce((p,n)=>sub(p,scale(n,dot(n,p))),local);
    const length=Math.hypot(...v);
    if(length<epsilon) { if(within(base))inspect(base); continue; }
    for(const direction of [-1,1]) {
      const point=add(base,scale(v,direction*radius/length));
      if(within(point))inspect(point);
    }
  }
  const side = low&&high?-1:Number(high);
  cache.set(key,side);
  return side;
}
const basis=[[1,0,0],[0,1,0],[0,0,1]];
const rotorPoses=edges.map(({axis})=>stops.map(angle=>basis.map(p=>rotate(p,axis,angle))));
const posesCache=new WeakMap();
export function piecePoses(state) {
  if(!posesCache.has(state)) posesCache.set(state,[...state.poses,...edges.map((_,i)=>rotorPoses[i][state.rotors[i]])]);
  return posesCache.get(state);
}

const poseCut=new WeakMap();
export function cloverCut(state, edge) {
  if(!edges[edge])return null;
  const axis = edges[edge].axis, captured=[];
  for (const [part,pose] of piecePoses(state).entries()) {
    let byPart=poseCut.get(pose);
    if(!byPart)poseCut.set(pose,byPart=[]);
    const cached=byPart[part]??=new Int8Array(edges.length).fill(-2);
    let side=cached[edge];
    if(side===-2)side=cached[edge]=sideOf(part,pose.map(v=>dot(v,axis)));
    if(side<0)return null;
    if(side)captured.push(part);
  }
  return captured.includes(straightParts.length+edge) &&
    captured.every(i=>i===straightParts.length+edge||i<straightParts.length)?captured:null;
}

export function optionsAt(state, edge) {
  const capture=cloverCut(state,edge);
  if(!capture)return [];
  const from=state.rotors[edge];
  return stops.flatMap((stop,to)=>to===from?[]:[{edge,angle:((stop-stops[from]+3*Math.PI)%(2*Math.PI))-Math.PI,to,
    capture:capture.filter(part=>part<straightParts.length),physicalCapture:capture}]);
}

export function move(state, {edge,angle}) {
  const command=optionsAt(state,edge).find(item=>Math.abs(Math.sin((item.angle-angle)/2))<epsilon);
  if(!command)throw new Error('Blocked Clover Cube turn.');
  return applyPose(state,command);
}

export function isSolved(state) {
  return state.rotors.every(stop=>stop===0)&&straightSolved(colorsAtSlots(state));
}

export function scramble(origin,length,random=Math.random,jumbled=false) {
  let state=origin;
  const word=[];
  for(let i=0;i<length;i++) {
    const options=edges.flatMap((_,edge)=>optionsAt(state,edge)
      .filter(command=>jumbled||Math.abs(Math.cos(command.angle/2))<epsilon));
    const changed=options.filter(command=>command.edge!==word.at(-1)?.edge);
    const choices=changed.length?changed:options;
    if(!choices.length)break;
    const command=choices[Math.floor(random()*choices.length)];
    word.push({edge:command.edge,angle:command.angle});
    state=applyPose(state,command);
  }
  return word;
}

// Small decorative recessed facets, not part of the exterior sticker grid.
// Kept inside the real triple-overlap corner region; the legality test
// deliberately uses the exact whole solid, not the display tessellation.
export const interiorTiles=straightTiles.filter(t=>t.kind==='corner').map(tile=>{
  const {face,neighbors:[a,b]}=tile;
  return {...tile,polygon:[[.985,.985],[.835,.985],[.985,.835]].map(([x,y])=>
    add(scale(sides[face].axis,.985),add(scale(sides[a].axis,x),scale(sides[b].axis,y))))};
});
