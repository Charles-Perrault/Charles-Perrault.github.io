import { cross } from '../pyraminx/renderer.mjs';

const vs = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in ivec4 cell;
uniform vec3 eye, look, right, up;
uniform vec2 focal, offset, clipDepth;
uniform int turnAxis, turnLevel;
uniform float angle;
out vec2 uv;
out float shade;
flat out int color;
const int idx[6]=int[6](0,1,2,0,2,3);
const vec2 corners[4]=vec2[4](vec2(0,0),vec2(1,0),vec2(1,1),vec2(0,1));
vec3 spin(vec3 p) {
  int a=(turnAxis+1)%3,b=(turnAxis+2)%3;
  float c=cos(angle),s=sin(angle),u=p[a],v=p[b];
  p[a]=c*u-s*v;p[b]=s*u+c*v;return p;
}
void main() {
  int side=cell.w&7,a=side/2,u=(a+1)%3,v=(a+2)%3;
  float sign=side%2==0?1.:-1.;
  vec2 k=corners[idx[gl_VertexID]];
  if(sign<0.)k=k.yx;
  uv=k;
  vec3 p=vec3(cell.xyz)*.5,n=vec3(0.);
  p[a]+=sign*.5;p[u]+=k.x-.5;p[v]+=k.y-.5;n[a]=sign;
  if(angle!=0.&&cell[turnAxis]==turnLevel){p=spin(p);n=spin(n);}
  vec3 d=p-eye;
  float z=-dot(d,look);
  gl_Position=vec4(vec2(dot(d,right),dot(d,up))*focal+offset*z,clipDepth.x*z-clipDepth.y,z);
  shade=.74+.26*max(0.,dot(look,n));
  color=cell.w>>3;
}`;
const fs = `#version 300 es
precision highp float;
in vec2 uv;
in float shade;
flat in int color;
uniform vec3 colors[7];
out vec4 outColor;
void main() {
  float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
  float pixel=fwidth(uv.x)+fwidth(uv.y);
  float fill=smoothstep(0., max(.022,min(.22,pixel*.7)),edge);
  fill=mix(fill,1.,smoothstep(.3,.8,pixel));
  outColor=vec4(mix(vec3(.047,.066,.087),colors[color]*shade,fill),1.);
}`;

export function shapeRenderer(canvas, palette) {
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
  if(!gl) return null;
  function shader(type,source) {
    const s=gl.createShader(type);
    gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  const program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const uniforms=Object.fromEntries('eye look right up focal offset clipDepth turnAxis turnLevel angle colors[0]'.split(' ')
    .map(name=>[name,gl.getUniformLocation(program,name)]));
  gl.uniform3fv(uniforms['colors[0]'],[32,37,44,...palette.flat()].map(value=>value/255));
  const vao=gl.createVertexArray(),data=gl.createBuffer();
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,data);
  gl.enableVertexAttribArray(0);gl.vertexAttribIPointer(0,4,gl.SHORT,8,0);gl.vertexAttribDivisor(0,1);
  gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);
  let mesh=new Int16Array(0),count=0,active=null,revision=-1,whichTurn='';
  function draw(state,move,angle,{width,height,cx,cy,layout,unit,zoom,yaw,diameter}) {
    if(gl.isContextLost())return false;
    const dpr=Math.min(2,devicePixelRatio||1), w=Math.round(width*dpr), h=Math.round(height*dpr);
    if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
    gl.viewport(0,0,w,h);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const level=angle?state.levels(move.axis)[move.layer]:0;
    const key=angle?move.axis+':'+level:'';
    if(active!==state || revision!==state.revision || key!==whichTurn){
      active=state;revision=state.revision;whichTurn=key;count=0;
      const [x,y,z]=state.positions;
      state.forSurface(move,angle,(id,mask)=>{
        if(count*4+24>mesh.length){
          const next=new Int16Array(Math.max(4096,mesh.length*2));next.set(mesh);mesh=next;
        }
        for(let side=0;side<6;side++) if(mask&(1<<side)){
          const offset=4*count++,color=(state.paint[id]>>(3*side))&7;
          mesh[offset]=x[id];mesh[offset+1]=y[id];mesh[offset+2]=z[id];mesh[offset+3]=side+8*color;
        }
      });
      gl.bufferData(gl.ARRAY_BUFFER,mesh.subarray(0,count*4),gl.DYNAMIC_DRAW);
    }
    const {eye,forward}=layout, distance=Math.hypot(...eye), focal=unit*distance*zoom;
    const right=[Math.cos(yaw),0,-Math.sin(yaw)],up=cross(forward,right);
    const near=Math.max(.001,distance-.56*diameter),far=distance+.56*diameter;
    gl.uniform3fv(uniforms.eye,eye);gl.uniform3fv(uniforms.look,forward);
    gl.uniform3fv(uniforms.right,right);gl.uniform3fv(uniforms.up,up);
    gl.uniform2f(uniforms.focal,2*focal/width,2*focal/height);
    gl.uniform2f(uniforms.offset,2*cx/width-1,1-2*cy/height);
    gl.uniform2f(uniforms.clipDepth,(far+near)/(far-near),2*far*near/(far-near));
    gl.uniform1i(uniforms.turnAxis,move?.axis??0);gl.uniform1i(uniforms.turnLevel,level);
    gl.uniform1f(uniforms.angle,angle);
    gl.drawArraysInstanced(gl.TRIANGLES,0,6,count);
    return true;
  }
  return {draw};
}

// Exact voxel traversal at rest. The first plastic wall occludes deeper
// stickers, even when that wall is unpainted.
export function pickShape(state,layout,x,y) {
  const {eye}=layout,ray=layout.ray(x,y),bounds=state.bounds();
  let near=-Infinity,far=Infinity,axis=0;
  for(let a=0;a<3;a++){
    const [lo,hi]=bounds[a];
    if(Math.abs(ray[a])<1e-10){
      if(eye[a]<lo*.5-.5 || eye[a]>hi*.5+.5)return;
      continue;
    }
    const t1=(lo*.5-.5-eye[a])/ray[a],t2=(hi*.5+.5-eye[a])/ray[a];
    const edge=Math.min(t1,t2);
    if(edge>near){near=edge;axis=a;}
    far=Math.min(far,Math.max(t1,t2));
  }
  if(near>far || far<0)return;
  let t=Math.max(0,near);
  const cell=eye.map((value,a)=>{
    const [lo,hi]=bounds[a], first=lo*.5-.5;
    return Math.max(lo,Math.min(hi,lo+2*Math.floor(value+ray[a]*(t+1e-7)-first)));
  });
  while(t<=far+1e-8 && cell.every((v,a)=>v>=bounds[a][0]&&v<=bounds[a][1])){
    const piece=state.occupant(...cell);
    if(piece>=0) {
      const id=2*axis+Number(ray[axis]>0);
      if((state.paint[piece]>>(3*id))&7)return {id,piece:{position:cell}};
      return;
    }
    const crossings=cell.map((value,a)=>Math.abs(ray[a])<1e-10?Infinity:
      (value*.5+Math.sign(ray[a])*.5-eye[a])/ray[a]);
    const next=Math.min(...crossings);
    for(let a=0;a<3;a++)if(crossings[a]<=next+1e-8){cell[a]+=2*Math.sign(ray[a]);axis=a;}
    t=next;
  }
}
