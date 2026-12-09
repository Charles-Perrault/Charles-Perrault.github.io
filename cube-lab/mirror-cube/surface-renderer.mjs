import {surfaceCount,thicknessByColor,validSize} from './model.mjs?v=4';

// Geometry is generated from surface slot coordinates and six sticker
// textures in the vertex shader. There are no per-piece JS objects or mesh
// uploads. A home color uniquely identifies the thickness of an outer side.
const vs=`#version 300 es
precision highp float;
precision highp int;
precision highp usampler2DArray;
uniform usampler2DArray labels;
uniform ivec4 turnsA;
uniform ivec2 turnsB;
uniform float thickness[6];
uniform int size,axis,firstLayer,lastLayer;
uniform float angle,zoom,aspect,centerY;
uniform vec3 eye,right,up;
out vec2 uv;
out vec3 tint;
const int verts[6]=int[6](0,1,2,0,2,3);
const vec2 corners[4]=vec2[4](vec2(0.,0.),vec2(1.,0.),vec2(1.,1.),vec2(0.,1.));
ivec3 instanceCell(int index){
  int n=size, inside=n-2, block=n*n;
  if(index<2*block){int side=index/block,i=index%block;return ivec3(side*(n-1),i/n,i%n);}
  index-=2*block;block=inside*n;
  if(index<2*block){int side=index/block,i=index%block;return ivec3(1+i/n,side*(n-1),i%n);}
  index-=2*block;block=inside*inside;int side=index/block,i=index%block;
  return ivec3(1+i/inside,1+i%inside,side*(n-1));
}
int faceIndex(int a,bool high){return a==0?(high?1:4):a==1?(high?0:3):(high?2:5);}
int sticker(int face,ivec3 cell){
  int last=size-1;
  ivec2 rc=face==0?ivec2(cell.z,cell.x):face==1?ivec2(last-cell.y,last-cell.z):
    face==2?ivec2(last-cell.y,cell.x):face==3?ivec2(last-cell.z,cell.x):
    face==4?ivec2(last-cell.y,cell.z):ivec2(last-cell.y,last-cell.x);
  int orientation=face<4?turnsA[face]:turnsB[face-4];
  if(orientation==1)rc=ivec2(last-rc.y,rc.x);
  else if(orientation==2)rc=ivec2(last)-rc;
  else if(orientation==3)rc=ivec2(rc.y,last-rc.x);
  return int(texelFetch(labels,ivec3(rc.y,rc.x,face),0).r);
}
vec3 spin(vec3 v){
  float c=cos(angle),s=sin(angle);
  if(axis==0)return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z);
  if(axis==1)return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);
  return vec3(c*v.x-s*v.y,s*v.x+c*v.y,v.z);
}
void main(){
  ivec3 cell=instanceCell(gl_InstanceID);
  float n=float(size),gap=.027/n;
  vec3 lo=2.*vec3(cell)/n-1.,hi=lo+2./n;
  for(int a=0;a<3;a++){
    if(cell[a]==0)lo[a]=hi[a]-thickness[sticker(faceIndex(a,false),cell)]/n;
    else if(cell[a]==size-1)hi[a]=lo[a]+thickness[sticker(faceIndex(a,true),cell)]/n;
  }
  lo+=gap;hi-=gap;
  int side=gl_VertexID/6,a=side/2,b=(a+1)%3,c=(a+2)%3;
  bool high=side%2==1;
  vec2 k=corners[verts[gl_VertexID%6]];
  if(!high)k=k.yx;
  uv=k;
  vec3 p=lo,normal=vec3(0.);
  p[a]=high?hi[a]:lo[a];p[b]=mix(lo[b],hi[b],k.x);p[c]=mix(lo[c],hi[c],k.y);
  normal[a]=high?1.:-1.;
  bool moving=angle!=0.&&cell[axis]>=firstLayer&&cell[axis]<=lastLayer;
  if(moving){p=spin(p);normal=spin(normal);}
  vec3 look=normalize(eye),d=p-eye;
  float diffuse=max(dot(normal,normalize(vec3(.3,.9,.7))),0.);
  float specular=pow(max(dot(normal,look),0.),2.);
  bool outer=cell[a]==(high?size-1:0);
  float shade=outer?.53+.24*diffuse+.15*specular:.055;
  tint=vec3(.96,.99,1.)*shade;
  float z=-dot(d,look);
  gl_Position=vec4(dot(d,right)*zoom/aspect,dot(d,up)*zoom+centerY*z,1.002002*z-.2002002,z);
}
`;
const fs=`#version 300 es
precision highp float;
in vec2 uv;in vec3 tint;out vec4 outColor;
void main(){
  float edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
  float aa=min(.09,fwidth(edge));
  float cover=smoothstep(0.,max(.01,aa),edge);
  float pixelDensity=fwidth(uv.x)+fwidth(uv.y);
  cover=mix(cover,1.,smoothstep(.25,.82,pixelDensity));
  outColor=vec4(mix(vec3(.022,.026,.033),tint,cover),1.);
}
`;
const norm=v=>{const length=Math.hypot(...v);return v.map(x=>x/length);};
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
const mib=1024**2;
export function memoryBudget(deviceMemory){
  const gib=typeof deviceMemory==='number'&&deviceMemory>0?deviceMemory:2;
  return Math.max(24, Math.min(256, gib*32))*mib;
}
export function sizeIssue(size,{textureLimit,memoryHint}={}){
  if(!validSize(size))return 'Enter a whole number of 2 or greater. The number of stickers must be exactly representable.';
  if(textureLimit&&size>textureLimit)return `This GPU supports at most ${textureLimit.toLocaleString()} texels across a face. Choose a smaller cube on this device.`;
  // Active + replacement state, worker snapshot/copies, solver plans,
  // and texture resources share this tab. Estimate the dominant area cost
  // conservatively and reject before allocating if it exceeds the budget.
  const estimate=6*size*size*80;
  if(estimate>memoryBudget(memoryHint))return `This size needs an estimated ${Math.ceil(estimate/mib).toLocaleString()} MiB for exact state, graphics, and planning. Choose a smaller cube on this device.`;
  if(surfaceCount(size)>2147483647)return 'The GPU cannot address all of these surface cubies in one draw. Choose a smaller size.';
  return '';
}
export function mirrorRenderer(canvas){
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
  if(!gl)throw new Error('WebGL 2 is required for the Mirror Cube.');
  function shader(type,src){
    const result=gl.createShader(type);gl.shaderSource(result,src);gl.compileShader(result);
    if(!gl.getShaderParameter(result,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(result));
    return result;
  }
  const p=gl.createProgram();
  gl.attachShader(p,shader(gl.VERTEX_SHADER,vs));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  const u=Object.fromEntries('labels turnsA turnsB thickness[0] size axis firstLayer lastLayer angle zoom aspect centerY eye right up'.split(' ').map(k=>[k,gl.getUniformLocation(p,k)]));
  gl.useProgram(p);gl.uniform1i(u.labels,0);gl.uniform1fv(u['thickness[0]'],Object.values(thicknessByColor));
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);
  const caps={textureLimit:gl.getParameter(gl.MAX_TEXTURE_SIZE),memoryHint:globalThis.navigator?.deviceMemory};
  let size=0,tex=null,uploadedState=null,revision=-1;
  function reset(next){
    const issue=sizeIssue(next,caps);if(issue)throw new RangeError(issue);
    if(next===size)return;
    const candidate=gl.createTexture();
    if(!candidate)throw new Error('Could not allocate Mirror graphics. Choose a smaller cube or close another tab.');
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,candidate);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.R8UI,next,next,6);
    if(gl.getError()!==gl.NO_ERROR){
      gl.deleteTexture(candidate);gl.bindTexture(gl.TEXTURE_2D_ARRAY,tex);
      throw new Error('The GPU could not allocate this size. Choose a smaller cube or close another tab.');
    }
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    if(tex)gl.deleteTexture(tex);
    tex=candidate;size=next;uploadedState=null;
    gl.uniform1i(u.size,size);
  }
  function draw(state,active,{yaw,pitch,distance}){
    if(gl.isContextLost()||state.size!==size)return;
    const dpr=Math.min(devicePixelRatio||1,2);
    const w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    if(state!==uploadedState||state.revision!==revision){
      gl.bindTexture(gl.TEXTURE_2D_ARRAY,tex);
      // The cube mask describes its latest turn only. If several turns
      // committed since the last upload, refresh every face.
      const dirty = state === uploadedState && state.revision === revision + 1 ? state.dirtyFaces : 63;
      for(let f=0;f<6;f++)if(dirty&(1<<f)){
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,f,size,size,1,gl.RED_INTEGER,gl.UNSIGNED_BYTE,state.faces[f]);
      }
      state.dirtyFaces=0;
      gl.uniform4i(u.turnsA,...state.orientations.subarray(0,4));
      gl.uniform2i(u.turnsB,state.orientations[4],state.orientations[5]);
      uploadedState=state;revision=state.revision;
    }
    const cp=Math.cos(pitch),eye=[distance*Math.sin(yaw)*cp,distance*Math.sin(pitch),distance*Math.cos(yaw)*cp],right=[Math.cos(yaw),0,-Math.sin(yaw)];
    const aspect=w/h, compact=canvas.clientWidth<680;
    gl.uniform3fv(u.eye,eye);gl.uniform3fv(u.right,right);gl.uniform3fv(u.up,cross(norm(eye),right));
    gl.uniform1f(u.aspect,aspect);gl.uniform1f(u.zoom,compact?Math.min(1.8,aspect*2.25):2.4);
    gl.uniform1f(u.centerY,compact?.32:0);
    gl.uniform1i(u.axis,active?.axis??0);gl.uniform1i(u.firstLayer,active?.layer??0);
    gl.uniform1i(u.lastLayer,active?.endLayer??active?.layer??0);
    gl.uniform1f(u.angle,active?active.turns*Math.PI/2*active.progress:0);
    gl.drawArraysInstanced(gl.TRIANGLES,0,36,surfaceCount(size));
  }
  return {reset,draw,caps};
}
