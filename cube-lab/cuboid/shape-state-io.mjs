import { CompactShape, shapeCapacity } from './compact-shape.mjs?v=2';

export const maxShapeFileBytes = 32 * 1024 * 1024;
const format = 'cubelab-cuboid-shape';
const encoding = 'xyz-i16le-paint-u18le';
const transferFormat = 'cubelab-cuboid-pose-transfer-v1';
const axes = [0,1,2];
const permutations = [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
const rotations = permutations.flatMap(p => {
  const handedness = ((p[0]>p[1])+(p[0]>p[2])+(p[1]>p[2]))%2 ? -1 : 1;
  return [-1,1].flatMap(a => [-1,1].map(b => {
    const s = [a,b,handedness*a*b];
    return {p,s,face:Array.from({length:6},(_,f)=>{
      const axis = p.indexOf(f>>1), sign = (f%2 ? -1 : 1)*s[axis];
      return 2*axis + Number(sign<0);
    })};
  }));
});
const rotationsByPaint = new Map();
function possibleRotations(mask) {
  let choices = rotationsByPaint.get(mask);
  if (choices) return choices;
  choices = new Map();
  for (const turn of rotations) {
    let paint = 0;
    for (let f=0;f<6;f++) paint |= ((mask>>(3*f))&7)<<(3*turn.face[f]);
    const bucket = choices.get(paint);
    if (bucket) bucket.push(turn);
    else choices.set(paint,[turn]);
  }
  rotationsByPaint.set(mask,choices);
  return choices;
}

function rehydrate(dimensions, pieceAt) {
  const model = new CompactShape(dimensions);
  const [nx,ny,nz] = dimensions, b = model.bias;
  const [x,y,z] = model.positions, [cx,cy,cz] = model.counts;
  const home = [0,0,0], piece = [0,0,0,0];
  model.grid.fill(0);
  for (const count of model.counts) count.fill(0);
  for (let id=0;id<model.pieceCount;id++) {
    pieceAt(id,piece);
    const [u,v,w,mask] = piece;
    if (!Number.isInteger(u) || !Number.isInteger(v) || !Number.isInteger(w) ||
        Math.abs(u)>b || Math.abs(v)>b || Math.abs(w)>b ||
        !Number.isInteger(mask) || mask<0 || mask>0x3ffff) {
      throw new RangeError(`Invalid pose or sticker colors for piece ${id+1}.`);
    }
    if (id===0) model.parity = [u&1,v&1,w&1];
    else if ((u&1)!==model.parity[0] || (v&1)!==model.parity[1] || (w&1)!==model.parity[2])
      throw new RangeError('Pieces do not share one aligned cuboid slice lattice.');
    const slot = model.index(u,v,w);
    if (model.grid[slot]) throw new RangeError('Two pieces occupy the same cuboid slot.');
    home[0] = 2*Math.floor(id/(ny*nz))-nx+1;
    home[1] = 2*(Math.floor(id/nz)%ny)-ny+1;
    home[2] = 2*(id%nz)-nz+1;
    const candidates = possibleRotations(model.homePaint[id]).get(mask);
    if (!candidates?.some(({p,s})=>s[0]*home[p[0]]===u && s[1]*home[p[1]]===v && s[2]*home[p[2]]===w))
      throw new RangeError(`Piece ${id+1} has an impossible coordinate or sticker orientation for its home identity.`);
    x[id]=u;y[id]=v;z[id]=w;model.paint[id]=mask;
    model.grid[slot]=id+1;
    cx[u+b]++;cy[v+b]++;cz[w+b]++;
    if(!model.isAtHome(id)) model.unsolved++;
  }
  model.layers.fill(undefined);
  model.surfaceDirty = true;
  return model;
}

const noUnknownKeys = (object, allowed) => Object.keys(object).every(key=>allowed.includes(key));
export function readShapeState(text) {
  if (typeof text!=='string' || text.length>maxShapeFileBytes) throw new RangeError('Choose a JSON file up to 32 MiB.');
  let body;
  try { body=JSON.parse(text); } catch { throw new SyntaxError('This file is not valid JSON.'); }
  if (!body || typeof body!=='object' || Array.isArray(body))
    throw new TypeError('This file must contain a cuboid state object.');
  const { dimensions } = body, { pieces: count } = shapeCapacity(dimensions);
  if (body.format!==undefined || body.version!==undefined || body.encoding!==undefined || body.poses!==undefined) {
    if (body.format!==format || body.version!==1 || body.encoding!==encoding ||
        !noUnknownKeys(body,['format','version','encoding','dimensions','poses']) ||
        typeof body.poses!=='string' || body.poses.length!==count*12 ||
        !/^[A-Za-z0-9+/]+$/.test(body.poses))
      throw new TypeError('Unsupported or incomplete Cube Lab cuboid state file.');
    const bytes=atob(body.poses);
    if(bytes.length!==9*count)throw new RangeError('The number of packed poses does not match the dimensions.');
    const signed=(a,b)=>(a|b<<8)<<16>>16;
    return rehydrate(dimensions,(id,out)=>{
      const j=id*9;
      out[0]=signed(bytes.charCodeAt(j),bytes.charCodeAt(j+1));
      out[1]=signed(bytes.charCodeAt(j+2),bytes.charCodeAt(j+3));
      out[2]=signed(bytes.charCodeAt(j+4),bytes.charCodeAt(j+5));
      out[3]=bytes.charCodeAt(j+6)|bytes.charCodeAt(j+7)<<8|bytes.charCodeAt(j+8)<<16;
    });
  }
  if (!noUnknownKeys(body,['dimensions','pieces']) || !Array.isArray(body.pieces) || body.pieces.length!==count)
    throw new TypeError('The pose needs one labeled piece per home position and no move history.');
  return rehydrate(dimensions,(id,out)=>{
    const row=body.pieces[id];
    if (!row || !Array.isArray(row.position) || row.position.length!==3 ||
        !Array.isArray(row.stickers) || row.stickers.length!==6 ||
        !noUnknownKeys(row,['position','stickers']))
      throw new TypeError(`Piece ${id+1} must have three coordinates and six face colors.`);
    for (const axis of axes) out[axis]=row.position[axis];
    let paint=0;
    for (let f=0;f<6;f++) {
      const color=row.stickers[f];
      if(!Number.isInteger(color) || color< -1 || color>5) throw new TypeError(`Invalid sticker color on piece ${id+1}.`);
      paint |= (color+1)<<(3*f);
    }
    out[3]=paint;
  });
}

export async function readShapeFile(file) {
  if (!file || !Number.isSafeInteger(file.size) || file.size<=0 || file.size>maxShapeFileBytes)
    throw new RangeError('Choose a nonempty JSON file up to 32 MiB.');
  return readShapeState(await file.text());
}

export function exportShapeState(model) {
  // Nine bytes per labeled pose: signed doubled X/Y/Z plus the six
  // three-bit sticker colors, in +X,-X,+Y,-Y,+Z,-Z face order.
  const [x,y,z]=model.positions, chunks=[];
  if (model.pieceCount*12+256>maxShapeFileBytes)
    throw new RangeError('This cuboid is too large for a 32 MiB local state file.');
  // Input chunks are divisible by three so concatenated Base64 is canonical.
  const block = new Uint8Array(9*2048);
  for(let i=0;i<model.pieceCount;i+=2048){
    const size=Math.min(2048,model.pieceCount-i);
    for(let q=0;q<size;q++){
      const id=i+q, j=9*q, mask=model.paint[id];
      block[j]=x[id];block[j+1]=x[id]>>8;
      block[j+2]=y[id];block[j+3]=y[id]>>8;
      block[j+4]=z[id];block[j+5]=z[id]>>8;
      block[j+6]=mask;block[j+7]=mask>>8;block[j+8]=mask>>16;
    }
    chunks.push(btoa(String.fromCharCode(...block.subarray(0,9*size))));
  }
  return JSON.stringify({format,version:1,encoding,dimensions:model.dimensions,poses:chunks.join('')});
}

// A local Worker can receive a fresh copy of the pose in typed buffers.
// Neither the file nor this package contains the simulator's playback log.
export function shapeWorkerSnapshot(model) {
  const positions=model.positions.map(axis=>axis.slice()),paint=model.paint.slice();
  return { data:{format:transferFormat,dimensions:model.dimensions.slice(),positions,paint},
    transfer:[...positions.map(axis=>axis.buffer),paint.buffer] };
}

export function isShapeWorkerSnapshot(data) { return data?.format===transferFormat; }

export function restoreShapeWorkerSnapshot(data) {
  if (!isShapeWorkerSnapshot(data) || !noUnknownKeys(data,['format','dimensions','positions','paint']))
    throw new TypeError('Invalid cuboid transfer format.');
  const { dimensions,positions,paint }=data, { pieces:count }=shapeCapacity(dimensions);
  if (!Array.isArray(positions) || positions.length!==3 ||
      !positions.every(axis=>axis instanceof Int16Array && axis.length===count) ||
      !(paint instanceof Uint32Array) || paint.length!==count)
    throw new TypeError('The transfer buffer sizes do not match the cuboid dimensions.');
  const [x,y,z]=positions;
  return rehydrate(dimensions,(id,out)=>{
    out[0]=x[id];out[1]=y[id];out[2]=z[id];out[3]=paint[id];
  });
}

// This path runs only when explicitly opened as a local file-import Worker.
// Solver Workers import the same validator without installing this handler.
if (new URL(import.meta.url).searchParams.has('file-worker')) {
  self.onmessage = async ({data:file}) => {
    try {
      const model=await readShapeFile(file);
      // The old cached face index is now unneeded. The display rebuilds one
      // exact skin from these verified occupancy buffers on its first draw.
      model.skin.clear();
      model.exposed.fill(0);
      const transfer=[model.grid,...model.positions,model.paint,model.homePaint,
        ...model.counts,model.exposed,model.slice].map(array=>array.buffer);
      self.postMessage({status:'ready',model},transfer);
    } catch(error) {
      self.postMessage({status:'invalid',message:error.message});
    }
  };
}
