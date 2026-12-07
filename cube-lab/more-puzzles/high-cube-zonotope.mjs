import { cross, dot } from '../pyraminx/renderer.mjs';

const goldenAngle = Math.PI * (3 - Math.sqrt(5));
const instanceBudget = 500_000;

export function projectionBasis(dimensions, axis, angle) {
  const basis = Array.from({length: dimensions}, (_, i) => {
    const z = (i + .5) / dimensions, radial = Math.sqrt(1 - z*z);
    return [radial*Math.cos(i*goldenAngle), radial*Math.sin(i*goldenAngle), z];
  });
  const first = basis[0], other = basis[axis], c = Math.cos(angle), s = Math.sin(angle);
  basis[0] = first.map((v, i) => c*v + s*other[i]);
  basis[axis] = other.map((v, i) => c*v - s*first[i]);
  return basis;
}

function vertexAt(mask, basis) {
  const point = [0,0,0];
  for (const [axis, direction] of basis.entries()) {
    const sign = (mask >> axis & 1) ? 1 : -1;
    for (let i = 0; i < 3; i++) point[i] += sign * direction[i];
  }
  return point;
}

// Each pair of projected axes spans two opposite supporting rhombi.
// The signs of the other generators select the supporting vertex.
export function zonotopeEdges(basis, interior = false) {
  const vertices = Array.from({length: 1 << basis.length}, (_, mask) => vertexAt(mask, basis));
  const edges = new Map();
  const add = (a, b) => { if (a > b) [a,b] = [b,a]; edges.set(`${a}/${b}`, [a,b]); };
  if (interior) {
    for (let v=0;v<vertices.length;v++) for (let axis=0;axis<basis.length;axis++) {
      if (!(v & (1 << axis))) add(v,v | 1 << axis);
    }
  } else {
    for (let a=0;a<basis.length;a++) for (let b=a+1;b<basis.length;b++) {
      const normal = cross(basis[a],basis[b]);
      for (const sign of [-1,1]) {
        let corner = 0;
        for (let i=0;i<basis.length;i++) if (i!==a && i!==b && sign*dot(normal,basis[i])>0) corner |= 1<<i;
        const va=corner | 1<<a, vb=corner | 1<<b, opposite=va | 1<<b;
        add(corner,va); add(corner,vb); add(va,opposite); add(vb,opposite);
      }
    }
  }
  return new Float32Array([...edges.values()].flatMap(([a,b]) => [...vertices[a], ...vertices[b]]));
}

export function stickerInstances(area, facets) {
  const stride = Math.max(1, Math.ceil(area * facets / instanceBudget));
  return { stride, perFacet: Math.ceil(area / stride) };
}

const camera = `
uniform vec3 eye, right, up;
uniform vec2 fit;
uniform float zoom, cutoff;
vec4 project(vec3 point, float depth) {
  return vec4(vec2(dot(point,right),dot(point,up))*fit*zoom, .6-depth, 3.6-depth);
}`;

const stickerVertex = `#version 300 es
precision highp float;
precision highp int;
precision highp usampler2D;
${camera}
uniform usampler2D stickers;
uniform vec3 basis[10], colors[20];
uniform uint n, area, pitch, stride, perFacet;
uniform int dimensions, focus;
uniform float explode, scale, size, pixelRatio;
uniform bool points;
flat out vec3 ink;
out vec2 surface;
out float distanceToEye;
const vec2 corners[6]=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(-1,1),vec2(1,-1),vec2(1,1));
void main() {
  uint instance=uint(gl_InstanceID);
  int facet=focus>=0?focus:int(instance/perFacet);
  uint offset=(instance%perFacet)*stride;
  uint sticker=uint(facet)*area+offset;
  int normal=facet/2;
  vec3 point=vec3(0);
  for(int axis=dimensions-1;axis>=0;axis--){
    if(axis==normal){
      if(focus<0) point+=basis[axis]*(facet%2==0?1.:-1.)*(1.+explode);
    }else{
      float layer=(float(offset%n)+.5)*2./float(n)-1.;
      point+=basis[axis]*layer;
      offset/=n;
    }
  }
  point*=scale;
  float depth=dot(point,eye);
  distanceToEye=depth;
  surface=vec2(0.);
  if(depth>cutoff){
    gl_Position=vec4(4,4,4,1);
    gl_PointSize=1.;
    return;
  }
  float light=1.;
  if(!points){
    int face=gl_VertexID/6, axis=face/2;
    float sign=face%2==0?1.:-1.;
    vec3 normal3=vec3(0); normal3[axis]=sign;
    surface=corners[gl_VertexID%6];
    vec3 local=normal3;
    local[(axis+1)%3]=surface.x;
    local[(axis+2)%3]=surface.y;
    point+=size*local;
    light=.62+.38*max(0.,dot(normal3,normalize(eye+.6*up-.3*right)));
  }
  uint color=texelFetch(stickers,ivec2(sticker%pitch,sticker/pitch),0).r;
  ink=colors[color]*light;
  gl_PointSize=clamp(2.1*pixelRatio*zoom/(1.-depth*.20),1.,12.);
  gl_Position=project(point,dot(point,eye));
}`;

const stickerFragment = `#version 300 es
precision highp float;
uniform bool points;
flat in vec3 ink;
in vec2 surface;
in float distanceToEye;
out vec4 pixel;
void main() {
  vec3 fog=vec3(.055,.082,.115);
  float haze=clamp(.20-distanceToEye*.19,.02,.39);
  float bevel=points?0.:smoothstep(.76,.98,max(abs(surface.x),abs(surface.y)));
  pixel=vec4(mix(ink,fog,haze)*(1.-.27*bevel),1.);
}`;

const edgeVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 vertex;
${camera}
uniform float scale;
out float depth;
void main() {
  vec3 point=vertex*scale;
  depth=dot(point,eye);
  gl_Position=project(point,depth);
}`;

const edgeFragment = `#version 300 es
precision highp float;
uniform float cutoff, lineOpacity;
in float depth;
out vec4 pixel;
void main() {
  if(depth>cutoff)discard;
  pixel=vec4(.62,.80,.93,lineOpacity*clamp(.64+depth*.36,.22,1.));
}`;

function makeProgram(gl, vertex, fragment) {
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

export function createZonotopeView(canvas, palette) {
  const gl=canvas.getContext('webgl2', {alpha:true, antialias:true});
  if (!gl) return null;
  const sprites=makeProgram(gl,stickerVertex,stickerFragment), lines=makeProgram(gl,edgeVertex,edgeFragment);
  const uniforms=(program,names)=>Object.fromEntries(names.split(' ').map(name=>[name,gl.getUniformLocation(program,name)]));
  const common='eye right up fit zoom cutoff scale';
  const s=uniforms(sprites,`${common} stickers basis[0] colors[0] n area pitch stride perFacet dimensions focus explode size pixelRatio points`);
  const l=uniforms(lines,`${common} lineOpacity`);
  gl.useProgram(sprites);
  gl.uniform3fv(s['colors[0]'],new Float32Array(palette.flatMap(color=>
    [1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255))));
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  const limit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const lineBuffer=gl.createBuffer(), lineVao=gl.createVertexArray();
  gl.bindVertexArray(lineVao);
  gl.bindBuffer(gl.ARRAY_BUFFER,lineBuffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
  gl.bindVertexArray(null);
  let source, revision, textureWidth, tail, basis, edgeCount, sceneKey, sceneScale;

  return function draw(cube, version, {yaw,pitch,zoom,axis,tilt,explode,cut,focus,interior}) {
    const {n,dimensions,state}=cube, facets=focus<0?2*dimensions:1, area=n**(dimensions-1);
    if (state.length>limit**2) return null;
    if (source!==cube) {
      textureWidth=Math.min(limit,state.length);
      tail=new Uint8Array(textureWidth);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R8UI,textureWidth,Math.ceil(state.length/textureWidth),0,gl.RED_INTEGER,gl.UNSIGNED_BYTE,null);
      if (gl.getError()!==gl.NO_ERROR) return null;
    }
    if (source!==cube || version!==revision) {
      const rows=Math.floor(state.length/textureWidth), end=rows*textureWidth;
      if (rows) gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,textureWidth,rows,gl.RED_INTEGER,gl.UNSIGNED_BYTE,state.subarray(0,end));
      if (end<state.length) {
        tail.set(state.subarray(end));
        gl.texSubImage2D(gl.TEXTURE_2D,0,0,rows,textureWidth,1,gl.RED_INTEGER,gl.UNSIGNED_BYTE,tail);
      }
      source=cube;
      revision=version;
    }
    const key=[dimensions,axis,tilt,focus,interior].join('/');
    if (key!==sceneKey) {
      basis=projectionBasis(dimensions,axis,tilt);
      const outline=focus<0?basis:basis.filter((_,i)=>i!==(focus>>1));
      const edges=zonotopeEdges(outline,interior);
      let longest=0;
      for(let i=0;i<edges.length;i+=3)longest=Math.max(longest,Math.hypot(edges[i],edges[i+1],edges[i+2]));
      sceneScale=1/longest;
      edgeCount=edges.length/3;
      gl.bindBuffer(gl.ARRAY_BUFFER,lineBuffer);
      gl.bufferData(gl.ARRAY_BUFFER,edges,gl.DYNAMIC_DRAW);
      sceneKey=key;
    }
    const dpr=Math.min(devicePixelRatio||1,2);
    const width=Math.max(1,Math.round(canvas.clientWidth*dpr)), height=Math.max(1,Math.round(canvas.clientHeight*dpr));
    if(canvas.width!==width || canvas.height!==height){canvas.width=width;canvas.height=height;}
    gl.viewport(0,0,width,height);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const eye=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
    const right=[Math.cos(yaw),0,-Math.sin(yaw)], up=cross(eye,right);
    const extent=Math.min(width,height), fit=[2.8*extent/width,2.8*extent/height];
    const bind=uniform=>{
      gl.uniform3fv(uniform.eye,eye);gl.uniform3fv(uniform.right,right);gl.uniform3fv(uniform.up,up);
      gl.uniform2fv(uniform.fit,fit);gl.uniform1f(uniform.zoom,zoom);
      gl.uniform1f(uniform.cutoff,cut===0?10:1-2*cut);gl.uniform1f(uniform.scale,sceneScale);
    };
    const {stride,perFacet}=stickerInstances(area,facets), count=perFacet*facets, points=count>30_000;
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(sprites);bind(s);
    gl.uniform3fv(s['basis[0]'],new Float32Array(basis.flat()));
    gl.uniform1ui(s.n,n);gl.uniform1ui(s.area,area);gl.uniform1ui(s.pitch,textureWidth);
    gl.uniform1ui(s.stride,stride);gl.uniform1ui(s.perFacet,perFacet);
    gl.uniform1i(s.dimensions,dimensions);gl.uniform1i(s.focus,focus);
    gl.uniform1f(s.explode,explode);gl.uniform1f(s.size,Math.min(.07,.34/Math.cbrt(count)));
    gl.uniform1f(s.pixelRatio,dpr);gl.uniform1i(s.points,points);
    gl.drawArraysInstanced(points?gl.POINTS:gl.TRIANGLES,0,points?1:36,count);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(lines);bind(l);
    gl.uniform1f(l.lineOpacity,interior?.17:.48);
    gl.bindVertexArray(lineVao);
    gl.drawArrays(gl.LINES,0,edgeCount);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    return count;
  };
}

export function drawZonotopeFallback(canvas, cube, colors, options) {
  const {yaw,pitch,zoom,axis,tilt,explode,cut,focus,interior}=options;
  const {n,dimensions,state}=cube, area=n**(dimensions-1), facets=focus<0?2*dimensions:1;
  const basis=projectionBasis(dimensions,axis,tilt);
  const edges=zonotopeEdges(focus<0?basis:basis.filter((_,i)=>i!==(focus>>1)),interior);
  const width=canvas.clientWidth, height=canvas.clientHeight, dpr=Math.min(devicePixelRatio||1,2);
  canvas.width=Math.max(1,Math.round(width*dpr)); canvas.height=Math.max(1,Math.round(height*dpr));
  const ctx=canvas.getContext('2d');
  ctx.scale(dpr,dpr);
  const eye=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const right=[Math.cos(yaw),0,-Math.sin(yaw)], up=cross(eye,right);
  let extent=0;
  for(let i=0;i<edges.length;i+=3)extent=Math.max(extent,Math.hypot(edges[i],edges[i+1],edges[i+2]));
  const cutoff=cut===0?Infinity:1-2*cut;
  const project=p=>{
    const depth=dot(p,eye)/extent, factor=1.4*Math.min(width,height)*zoom/(3.6-depth)/extent;
    return [width/2+factor*dot(p,right),height/2-factor*dot(p,up),depth];
  };
  const stride=Math.max(1,Math.ceil(area*facets/18_000)), points=[];
  for(let f=0;f<facets;f++)for(let offset=0;offset<area;offset+=stride){
    const facet=focus<0?f:focus, p=[0,0,0];
    let digits=offset;
    for(let i=dimensions-1;i>=0;i--){
      const fixed=i===(facet>>1);
      const layer=fixed?(focus<0?(facet%2?-1:1)*(1+explode):0):2*(digits%n+.5)/n-1;
      if(!fixed)digits=Math.floor(digits/n);
      for(let j=0;j<3;j++)p[j]+=layer*basis[i][j];
    }
    const projected=project(p);
    if(projected[2]<=cutoff) points.push([...projected,state[facet*area+offset]]);
  }
  const size=Math.max(2,Math.min(10,Math.min(width,height)/Math.cbrt(area*facets)*.22))*zoom;
  for(const [x,y,z,color] of points.sort((a,b)=>a[2]-b[2])){
    ctx.fillStyle=colors[color];ctx.globalAlpha=Math.min(1,.78+.2*z);
    ctx.fillRect(x-size/2,y-size/2,size,size);
  }
  ctx.strokeStyle='#9eccec';ctx.globalAlpha=interior?.17:.48;
  ctx.beginPath();
  for(let i=0;i<edges.length;i+=6){
    const a=project(edges.subarray(i,i+3)), b=project(edges.subarray(i+3,i+6));
    if(a[2]<=cutoff&&b[2]<=cutoff){ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);}
  }
  ctx.stroke();
  return facets*Math.ceil(area/stride);
}
