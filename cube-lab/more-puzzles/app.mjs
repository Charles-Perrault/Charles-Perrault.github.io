import { createSolutionProgress } from '../solution-progress.mjs';
import { solutionPlayback } from '../solution-list.mjs?v=19';
import { countMove, reverseButton } from '../reverse-scramble.mjs?v=5';
import { variants, skewbOrders, canPlanLargerHypercube, hypercube, inTurn, spatialPuzzle } from './model.mjs?v=wandering-1';
import { add, cross, dot, rotate, scale } from '../pyraminx/renderer.mjs';
import { CellTextures } from './cell-textures.mjs';
import { FaceTextures } from './face-textures.mjs';
import { drawHypercube, hyperStickerAt } from './hyper-view.mjs?v=2';
import { createHypercubeAtlas } from './hypercube-atlas.mjs';
import { wanderingTuttminx } from './wandering-tuttminx.mjs?v=corner-pegs-1';

const solveProgress = createSolutionProgress();
const get = id => document.getElementById(id);
const canvas = get('puzzle'), ctx = canvas.getContext('2d');
const faceCanvas = document.createElement('canvas');
faceCanvas.setAttribute('aria-hidden', 'true');
faceCanvas.style.pointerEvents = 'none';
faceCanvas.hidden = true;
canvas.after(faceCanvas);
const controls = document.querySelector('.controls'), nav = document.querySelector('nav');
const size = get('size'), move = get('move'), section = get('section'), stop = get('stop');
const hyperView = get('hyper-view');
const speed = get('speed'), jumbleAngle = get('jumble-angle'), jumble = get('jumble');
const colors = ['#f3f1ea', '#e9c73e', '#d54b49', '#f08e39', '#3da363', '#4486ce', '#9058ce', '#ed85b7'];
const color = index => colors[index] ?? `hsl(${index * 137.508}, 58%, ${index % 2 ? 68 : 47}%)`;
const pixel = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
function rgb(value) {
  pixel.clearRect(0, 0, 1, 1);
  pixel.fillStyle = value;
  pixel.fillRect(0, 0, 1, 1);
  return pixel.getImageData(0, 0, 1, 1).data.slice(0, 3);
}
const cellLabels = ['+X', '−X', '+Y', '−Y', '+Z', '−Z', '+W', '−W'];
let puzzle, kind, order, yaw = 0.69, pitch = 0.49, zoom = 1, drag, project, playback;
let visible = [];
let cellTextures, revision = 0;
let hyperSurfaces = [], tiltX = 0, tiltY = 0, atlas;
const projectedHyper = () => kind === 'hypercube' && hyperView.value === 'projection';
const atlasHyper = () => kind === 'hypercube' && hyperView.value === 'atlas';
let faceTextures, textureView, textureRevision;
let voidTutt = false;
let solverWorker, dayanWorker;
let solveDeadlineTimer, wanderingIncumbent = null;
const solveButton = get('solve');
const hyperBlocks = get('solve-hyper-blocks');
const progress = get('turn-progress');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const animationLimit = 100_000;
const affected = (tile, turn) => puzzle?.affected ? puzzle.affected(tile, turn) : turn.edge === undefined ? inTurn(tile.center, turn) :
  turn.capture ? turn.capture.has(tile.part) : puzzle.prepare ? puzzle.prepare(turn)?.capture.has(tile.part) :
    tile.turns.includes(turn.edge);

function path(polygons) {
  ctx.beginPath();
  for (const points of polygons) {
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
  }
}

function draw() {
  if (!puzzle) return;
  if (atlasHyper()) {
    atlas ??= createHypercubeAtlas(document.querySelector('main'),4,colors,{turn(wanted,direction){
      if(playback||solverWorker)return false;
      const index=puzzle.moves.findIndex(({a,b,c,layer})=>a===wanted.a&&b===wanted.b&&c===wanted.c&&layer===wanted.layer);
      if(index<0)return false;
      move.value=index;apply(direction);return true;
    }});
    atlas.toggle(true);
    atlas.update(puzzle,revision,!playback&&!solverWorker);
  }else atlas?.toggle(false);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const mobile = w <= 700;
  const categoryNav = document.querySelector('.hypercube-dimensions') ?? nav;
  const top = categoryNav.getBoundingClientRect().bottom + 14;
  const roomWidth = mobile ? w : controls.offsetLeft - 12;
  const roomHeight = Math.max(50, (mobile ? controls.offsetTop : h - 28) - top);
  textureView = null;
  if (atlasHyper()) {faceCanvas.hidden=true;return;}
  if (kind === 'hypercube') {
    faceCanvas.hidden = true;
    if (projectedHyper()) {
      hyperSurfaces = drawHypercube(ctx, puzzle, {
        yaw, pitch: pitch + 0.11, zoom, tiltX, tiltY,
        center: [roomWidth / 2, top + roomHeight / 2], span: Math.min(roomWidth, roomHeight) * 1.04,
      }, playback?.current, playback?.fraction ?? 0, color);
      return;
    }
    const cols = roomWidth >= 500 ? 4 : 2, rows = 8 / cols;
    const side = Math.min(roomWidth / cols - 12, roomHeight / rows - 20);
    if (side <= 0) return;
    const n = puzzle.n, step = side / n, plane = Math.min(n - 1, Math.max(0, (section.valueAsNumber || 1) - 1));
    const x0 = (roomWidth - cols * (side + 12)) / 2 + 6;
    const y0 = top + (roomHeight - rows * (side + 20)) / 2;
    ctx.font = '12px Segoe UI';
    const position = id => {
      const cell = Math.floor(id / n ** 3), row = Math.floor(id / n) % n, col = id % n;
      return [x0 + (cell % cols) * (side + 12) + col * step,
        y0 + Math.floor(cell / cols) * (side + 20) + 16 + row * step];
    };
    const active = playback?.current;
    const t = playback?.fraction ?? 0;
    cellTextures ??= new CellTextures(n, colors.map(rgb));
    const moving = cellTextures.prepare(puzzle, plane, active, revision);
    ctx.imageSmoothingEnabled = false;
    for (let cell = 0; cell < 8; cell++) {
      const x = x0 + (cell % cols) * (side + 12), y = y0 + Math.floor(cell / cols) * (side + 20);
      ctx.fillStyle = '#edf2f3';
      ctx.fillText(cellLabels[cell], x, y + 12);
      ctx.drawImage(cellTextures.cells[cell].canvas, x, y + 16, side, side);
      if (step >= 4) {
        ctx.beginPath();
        for (let i = 1; i <= n; i++) {
          const d = (i - 0.025) * step;
          ctx.moveTo(x + d, y + 16);
          ctx.lineTo(x + d, y + 16 + side);
          ctx.moveTo(x, y + 16 + d);
          ctx.lineTo(x + side, y + 16 + d);
        }
        ctx.strokeStyle = '#111923';
        ctx.lineWidth = step * 0.05;
        ctx.stroke();
      }
    }
    const drawCell = (id, x, y, opacity = 1) => {
      ctx.globalAlpha = opacity;
      ctx.fillStyle = color(puzzle.state[id]);
      ctx.fillRect(x, y, step * 0.95, step * 0.95);
    };
    for (const { id, from, to, fade } of moving) {
      const [x, y] = position(from), [u, v] = position(to);
      drawCell(id, x + t * (u - x), y + t * (v - y), fade === 'in' ? t : fade === 'out' ? 1 - t : 1);
    }
    ctx.globalAlpha = 1;
    return;
  }
  const forward = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)], up = cross(forward, right);
  const lens = Math.min(roomWidth, roomHeight) * 1.5 * zoom;
  const center = [roomWidth / 2, top + roomHeight / 2];
  project = point => {
    const s = lens / (4 - dot(point, forward));
    return [center[0] + dot(point, right) * s, center[1] - dot(point, up) * s];
  };
  const active = playback?.current;
  if (faceTextures) {
    const view = { width: w, height: h, dpr, center, lens, forward, right, up, eye: scale(forward, 4) };
    if (textureRevision !== revision) {
      faceTextures.sync(puzzle.state);
      textureRevision = revision;
    }
    if (faceTextures.draw(view, active, playback?.fraction ?? 0)) {
      textureView = view;
      faceCanvas.hidden = false;
      return;
    }
  }
  faceCanvas.hidden = true;
  textureView = null;
  visible = [];
  const tiles = [], wandering = kind === 'wandering-tuttminx';
  const shellPlanes = [];
  if(wandering) for(const tile of puzzle.stickers) {
    if(!tile.rotor) shellPlanes[tile.face] ??= dot(tile.center,tile.normal);
  }
  for (const [id, tile] of puzzle.stickers.entries()) {
    if (tile.hiddenSticker) continue;
    const angle = active && !puzzle.transformFor && affected(tile, active.turn)
      ? playback.fraction * active.direction * 2 * Math.PI / active.turn.order : 0;
    const transform = puzzle.transformFor ? puzzle.transformFor(tile, active?.turn, (playback?.fraction ?? 0) * (kind === 'wandering-tuttminx' ? active?.direction ?? 1 : 1)) :
      point => angle ? rotate(point, active.turn.normal, angle) : point;
    const outline = tile.polygons ?? [tile.renderPolygon ?? tile.polygon];
    const originalCenter = tile.renderCenter ?? tile.center;
    const normal = transform(tile.normal), center = transform(originalCenter);
    // Cull flat shell faces only. Raised hardware on a rear-facing face can
    // still extend beyond the silhouette, so keep it in the draw list.
    const front = 4 * dot(normal, forward) > (tile.rotor ? shellPlanes[tile.face] : dot(center, normal));
    if (!front && !(wandering && (tile.rotor || tile.peg))) continue;
    const projectPolygons = polygons => polygons.map(polygon => polygon.map(point => project(transform(point))));
    const screen = projectPolygons(outline);
    const sticker = tile.stickerPolygon ? [tile.stickerPolygon] : outline.map(polygon =>
      polygon.map(point => add(scale(point, .96), scale(originalCenter, .04))));
    const eye = scale(forward, 4);
    const ringGeometry = ([low, high], tone) => {
      const base = low.map(transform), top = high.map(transform);
      const facets = [];
      const addFacet = (points, ink, rim = false) => {
        const origin = points[0];
        const n = cross(add(points[1],scale(origin,-1)),add(points[2],scale(origin,-1)));
        if (dot(n,add(eye,scale(origin,-1))) <= 1e-10) return false;
        facets.push({ screen: points.map(project), ink, rim,
          depth: points.reduce((sum,p) => sum + dot(p,forward),0) / points.length });
        return true;
      };
      addFacet(base.slice().reverse(), '#15171d', true);
      const topVisible = addFacet(top, '#252830', true);
      for (let i=0;i<base.length;i++) {
        const j = (i+1)%base.length, a = (i+.5)*2*Math.PI/base.length;
        const ink = Math.round(13+tone*Math.max(0,Math.cos(a+.7)));
        addFacet([base[i],base[j],top[j],top[i]], `rgb(${ink},${ink+2},${ink+6})`);
      }
      return { facets, topVisible };
    };
    let peg;
    if (tile.peg) {
      const cap = ringGeometry(tile.peg.cap,52);
      const shaft = ringGeometry(tile.peg.shaft,27);
      const teeth = tile.peg.teeth.flatMap(tooth => ringGeometry(tooth,19).facets);
      peg = {
        facets: [...teeth,...shaft.facets,...cap.facets],
        label: cap.topVisible ? projectPolygons([tile.peg.label]) : null,
        front: dot(transform(tile.peg.axis),add(eye,scale(transform(tile.peg.base),-1)))>0,
      };
    }
    const drum = tile.drum && ringGeometry(tile.drum,48);
    let pointers;
    if(tile.pointerMesh){
      const {top,bottom,walls}=tile.pointerMesh;
      pointers=[bottom.slice().reverse(),...walls,top].flatMap((poly,i)=>{
        const pts=poly.map(transform);
        const n=i===0 ? scale(normal,-1) : i===walls.length+1 ? normal :
          cross(add(pts[1],scale(pts[0],-1)),add(pts[2],scale(pts[0],-1)));
        if(dot(n,add(eye,scale(pts[0],-1))) <= 1e-10) return [];
        const intensity=Math.max(0,dot(n,[.24,.85,.47])/Math.hypot(...n));
        const tone=i===walls.length+1 ? 36+24*intensity : 16+30*intensity;
        return [{screen:pts.map(project),depth:pts.reduce((z,p)=>z+dot(p,forward),0)/pts.length,ink:Math.round(tone)}];
      }).sort((a,b)=>a.depth-b.depth);
    }
    const markerVisible=tile.pointerMark && 4*dot(normal,forward)>dot(center,normal);
    tiles.push({ id, tile, screen, center, peg, drum, front, pointers, markerVisible, sticker: projectPolygons(sticker),
      depth: dot(tile.rotor ? scale(normal,dot(center,normal)) : center, forward), shade: .22 * (1 - Math.max(0, dot(normal, [.28, .74, .59]))) });
  }
  if (active || puzzle.isJumbled?.() || wandering) tiles.sort((a, b) => a.depth - b.depth);
  const roundStickers=polygons=>{
    ctx.beginPath();
    for(const poly of polygons){
      const toward=(p,q,f=.115)=>[p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f];
      ctx.moveTo(...toward(poly[0],poly.at(-1)));
      for(let i=0;i<poly.length;i++){
        const p=poly[i],prev=poly[(i-1+poly.length)%poly.length],next=poly[(i+1)%poly.length];
        ctx.lineTo(...toward(p,prev));
        ctx.quadraticCurveTo(...p,...toward(p,next));
      }
      ctx.closePath();
    }
  };
  const paintFacets = facets => {
    for (const {screen,ink,rim} of facets.sort((a,b) => a.depth-b.depth)) {
      path([screen]);ctx.fillStyle=ink;ctx.fill();
      ctx.lineWidth=(rim ? .65 : .45)*dpr;
      ctx.strokeStyle=rim ? '#555961' : ink;
      ctx.stroke();
    }
  };
  const drawHardware=({tile,screen,center,sticker,peg,drum,id,front,pointers,markerVisible})=>{
    if(pointers){
      for(const face of pointers){
        const {ink}=face;
        path([face.screen]);ctx.fillStyle=`rgb(${ink},${ink+2},${ink+5})`;ctx.fill();
        // Fill tiny antialias gaps along shared facets, not a view-facing outline.
        ctx.lineWidth=.55*dpr;ctx.strokeStyle=ctx.fillStyle;ctx.stroke();
      }
      visible.push({tile,screen:pointers.map(face=>face.screen),center});
      return;
    }
    if(tile.pointerMark && !markerVisible) return;
    const facets = peg?.facets ?? drum?.facets;
    const hit = facets?.map(facet => facet.screen) ?? screen;
    visible.push({tile,screen:hit,center});
    if(peg){
      paintFacets(facets);
      if(peg.label){path(peg.label);ctx.fillStyle=puzzle.palette[puzzle.state[id]];ctx.fill();}
    }else{
      if(drum) paintFacets(facets);
      if(drum ? drum.topVisible : front || markerVisible){
        if(markerVisible) roundStickers(sticker); else path(sticker);
        ctx.fillStyle=puzzle.palette[puzzle.state[id]];ctx.fill();
      }
    }
  };
  // Paint rear hardware before the opaque front shell. That preserves the
  // parts extending past the rim without letting hardware show through it.
  if(wandering) for(const item of tiles) {
    if(item.peg ? !item.peg.front : !item.front && item.tile.rotor) drawHardware(item);
  }
  for (const { id, tile, screen, sticker, shade, center, front } of tiles) {
    if (!front || wandering && tile.rotor) continue;
    visible.push({ tile, screen, center });
    path(screen);
    ctx.fillStyle = '#14191f';
    ctx.fill();
    if(wandering) roundStickers(sticker); else path(sticker);
    ctx.fillStyle = puzzle.palette?.[puzzle.state[id]] ?? color(puzzle.state[id]);
    ctx.fill();
    ctx.fillStyle = `rgba(4, 10, 20, ${shade})`;
    ctx.fill();
    if(wandering){
      ctx.lineWidth=1.7*dpr;ctx.strokeStyle='#111318';ctx.stroke();
    }
  }
  if(wandering) for(const item of tiles) {
    if(item.peg ? item.peg.front : item.front && item.tile.rotor) drawHardware(item);
  }
}

const timeline = [];
let cursor = 0, signedRate = null;
const invert = entry => ({...entry, direction: -entry.direction,
  turn: entry.turn.angle === undefined ? entry.turn : {...entry.turn, angle: -entry.turn.angle}});
const undoButton = reverseButton(get('instant'), () => startTimeline(-1));
const reverseScramble = {
  clear() { timeline.length = 0; cursor = 0; countMove(0, true); },
  record(entry) { timeline.splice(cursor); timeline.push(entry); cursor++; countMove(); },
  sync(busy) { undoButton.disabled = busy || cursor === 0; },
};
function renderState() {
  reverseScramble.sync(Boolean(playback || solverWorker));
  revision++;
  const jumbled = puzzle.isJumbled?.();
  const solved = puzzle.isSolved?.() ?? puzzle.state.every((value, i) => value === puzzle.home[i]);
  get('status').textContent = jumbled ? 'Jumbled' : solved ? 'Solved' : 'Scrambled';
  updateJumble();
  solveButton.disabled = !solveButton.hidden && (solved && !jumbled);
  hyperBlocks.disabled = solved;
  draw();
}

let alignments = [];
function updateJumble() {
  if (!puzzle.options) return;
  const edge = Number(move.value);
  const selected = jumbleAngle.selectedOptions[0]?.textContent;
  alignments = puzzle.options(edge);
  const degrees = angle => String(Math.round(angle * 1800 / Math.PI) / 10);
  jumbleAngle.replaceChildren(...alignments.map(({ target }, i) => new Option(`${degrees(target)}°`, i)));
  if (!alignments.length) jumbleAngle.add(new Option('Blocked'));
  const preferred = alignments.findIndex(({ target }) => Math.abs(target - Math.acos(1 / Math.sqrt(5))) < 1e-6);
  const saved = [...jumbleAngle.options].find(option => option.textContent === selected);
  if (saved) jumbleAngle.value = saved.value;
  else if (preferred !== -1) jumbleAngle.value = preferred;
  jumbleAngle.disabled = !alignments.length;
  jumble.disabled = !alignments.length;
  get('turn').disabled = !alignments.length;
  get('reverse').disabled = !alignments.length;
}

function configureFaceTextures(next) {
  try {
    faceTextures ??= new FaceTextures(faceCanvas);
    const palette = next.palette ?? Array.from({ length: 32 }, (_, i) => color(i));
    faceTextures.setPuzzle(next, palette.map(rgb), affected);
    textureRevision = undefined;
  } catch {
    faceTextures = null;
  }
}

function setTuttCenters(next) {
  const centers = new Map();
  for (const tile of next.stickers) {
    const distance = Math.hypot(...add(tile.center, scale(tile.normal, -dot(tile.center, tile.normal))));
    const previous = centers.get(tile.face);
    if (!previous || distance < previous.distance) centers.set(tile.face, { tile, distance });
  }
  for (const { tile } of centers.values()) tile.hiddenSticker = voidTutt;
}

const skewbVariant = get('skewb-variant');
skewbVariant.replaceChildren(...Array.from(skewbOrders, ([layers, label]) => new Option(label, layers)));
skewbVariant.onchange = () => resize('skewb', Number(skewbVariant.value));

function resize(id, layers) {
  if (!Object.hasOwn(variants, id) || !Number.isSafeInteger(layers) || layers < (id === 'redi' ? 3 : 2)) return;
  try {
    const wandering = id === 'wandering-tuttminx';
    const next = wandering ? wanderingTuttminx() : id === 'hypercube' ? hypercube(layers) : spatialPuzzle(id, layers);
    if (id === 'tuttminx' && voidTutt) setTuttCenters(next);
    if (wandering) { faceTextures = null; textureView = null; if (kind !== id) { yaw = .11; pitch = .48; } }
    else if (next.stickers) configureFaceTextures(next);
    puzzle = next;
    reverseScramble.clear();
    cellTextures = null;
    kind = id;
    order = layers;
    const current = nav.querySelector(`[data-variant="${id}"]`);
    nav.querySelector('[aria-current]')?.removeAttribute('aria-current');
    current?.setAttribute('aria-current', 'page');
    if (current && current.offsetLeft + current.offsetWidth > nav.clientWidth) nav.scrollLeft = current.offsetLeft;
    size.min = id === 'redi' ? 3 : 2;
    size.value = layers;
    get('resize').hidden = id === 'skewb' || wandering;
    get('wandering-hint').hidden = !wandering;
    get('skewb-control').hidden = id !== 'skewb';
    if (id === 'skewb') skewbVariant.value = layers;
    section.max = layers;
    section.value = Math.ceil(layers / 2);
    get('hyper-view-control').hidden = id !== 'hypercube';
    get('hyper-hint').hidden = id !== 'hypercube';
    get('section-control').hidden = id !== 'hypercube' || hyperView.value !== 'slices';
    get('jumble-controls').hidden = !puzzle.options;
    solveButton.hidden = !(
      id === 'skewb' ||
      id === 'redi' ||
      id === 'wandering-tuttminx' ||
      id === 'tuttminx' && layers <= 5 ||
      id === 'hypercube' && (layers <= 3 || canPlanLargerHypercube(layers)) ||
      id === 'dodecacopter' && layers === 3
    );
    hyperBlocks.hidden = id !== 'hypercube';
    canvas.setAttribute('aria-label', id === 'hypercube' ? '4D cube. Drag a sticker to turn, the background to orbit, or Shift-drag to rotate the 4D view.' :
      'Twisty puzzle. Drag a sticker to turn or drag the background to orbit. Scroll to zoom.');
    move.replaceChildren(...puzzle.moves.map(({ name }, i) => new Option(name, i)));
    const title = id === 'skewb' ? skewbOrders.get(layers)
      : id === 'tuttminx' && voidTutt ? 'Void Tuttminx' : variants[id][0];
    get('name').textContent = title;
    document.title = `${title} · Cube Playground`;
    history.replaceState(null, '', `?puzzle=${id}&layers=${layers}`);
    renderState();
  } catch (error) {
    get('status').textContent = error.message;
  }
}

const inputs = [...controls.querySelectorAll('button, input, select')].filter(element => element !== stop && element !== speed);
function finish(message) {
  clearTimeout(solveDeadlineTimer);
  solveDeadlineTimer = null;
  wanderingIncumbent = null;
  solveProgress.hide();
  if (solverWorker && solverWorker === dayanWorker) dayanWorker = null;
  solverWorker?.terminate();
  solverWorker = null;
  playback = null;
  for (const input of inputs) input.disabled = false;
  stop.disabled = true;
  progress.hidden = true;
  renderState();
  if (message) get('status').textContent = message;
}

function resolve(entry, randomize = false) {
  if (!puzzle.prepare) return entry;
  const prepared = puzzle.prepare(entry.turn, entry.direction);
  if (prepared) return { ...entry, turn: prepared };
  if (!randomize) return null;
  const available = puzzle.moves.flatMap(turn => puzzle.prepare(turn, entry.direction) ?? []);
  return available.length ? { ...entry, turn: available[Math.floor(Math.random() * available.length)] } : null;
}

let rate = speed.valueAsNumber;
const countFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
speed.oninput = () => {
  const next = speed.valueAsNumber;
  const output = get('speed-rate');
  if (speed.validity.valid && next > 0 && Number.isFinite(next)) {
    rate = next;
    const formatted = next < 0.01 || next >= 1e7 ? next.toExponential(2) : countFormat.format(next);
    output.textContent = `${formatted} ${next === 1 ? 'turn' : 'turns'}/sec`;
  } else output.textContent = 'Enter a positive speed';
};

const solutionList = solutionPlayback(move =>
  `${move.turn.name ?? 'Turn'}${move.direction < 0 ? "′" : ''}`);
let solutionMoves = null, solutionStart = 0;
function startTimeline(direction) {
  if (playback || solverWorker || (direction < 0 ? !cursor : cursor >= timeline.length)) return;
  runPlayback([], false, undefined, direction);
}
window.addEventListener('playback-rate', event => {
  signedRate = event.detail;
  if (playback) playback.undo = false;
  if (!playback && signedRate) startTimeline(Math.sign(signedRate));
});
function play(sequence, randomize = false, completion, solution = false) {
  if (playback || !sequence.length) return;
  timeline.splice(cursor);
  solutionList.clear();
  solutionMoves = solution ? sequence : null;
  solutionStart = cursor;
  if (solutionMoves) {
    solveProgress.play(0, sequence.length);
    solutionList.show(solutionMoves, 0);
  }
  runPlayback(sequence, randomize, completion, 1);
}
function runPlayback(sequence, randomize, completion, initialDirection) {
  const run = { current: null, fraction: 0, previous: null, elapsed: 0, pending: sequence.slice(), direction: initialDirection, undo: initialDirection < 0 };
  playback = run;
  for (const input of inputs) input.disabled = true;
  stop.disabled = false;
  progress.hidden = false;
  function prepare(direction) {
    if (direction < 0) return cursor ? invert(timeline[cursor - 1]) : null;
    if (cursor < timeline.length) return timeline[cursor];
    if (!run.pending.length) return null;
    return resolve(run.pending[0], randomize);
  }
  function frame(now) {
    if (playback !== run) return;
    const selectedRate = signedRate === null ? rate : signedRate;
    const direction = run.undo ? -1 : Math.sign(selectedRate);
    if (!direction) { run.previous = now; requestAnimationFrame(frame); return; }
    if (direction !== run.direction) { run.direction = direction; run.current = null; run.elapsed = 0; }
    if (direction < 0 && !cursor && run.pending.length) {
      run.previous = now;
      run.fraction = 0;
      progress.value = 0;
      get('status').textContent = 'At beginning';
      draw();
      requestAnimationFrame(frame);
      return;
    }
    run.current ??= prepare(direction);
    if (!run.current) { finish(completion); return; }
    const magnitude = run.undo ? (Math.abs(selectedRate) || rate) : Math.abs(selectedRate);
    const duration = 1000 / magnitude;
    run.elapsed += Math.min(100, now - (run.previous ?? now));
    run.previous = now;
    const deadline = performance.now() + 6;
    while (run.elapsed >= duration && run.current) {
      try {
        puzzle.turn(run.current.turn, run.current.direction);
        if (direction < 0) cursor--;
        else if (cursor < timeline.length) cursor++;
        else { timeline.push(run.current); cursor++; run.pending.shift(); }
        countMove();
        revision++;
        if (solutionMoves) solutionList.show(solutionMoves, Math.max(0, cursor - solutionStart), { ended: cursor - solutionStart === solutionMoves.length });
      } catch (error) { finish(error.message); return; }
      run.elapsed -= duration;
      run.current = prepare(direction);
      if (!run.current) {
        if (direction < 0 && run.pending.length) { requestAnimationFrame(frame); return; }
        finish(completion); return;
      }
      if (performance.now() >= deadline) { run.elapsed = Math.min(run.elapsed, duration); break; }
    }
    const t = reducedMotion.matches || magnitude > animationLimit ? 0 : Math.min(1, run.elapsed / duration);
    run.fraction = t * t * (3 - 2 * t);
    progress.max = timeline.length + run.pending.length;
    progress.value = cursor;
    if (solutionMoves) solveProgress.play(cursor - solutionStart, solutionMoves.length);
    get('status').textContent = `Move ${cursor}/${progress.max}`;
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function apply(direction) {
  play([{ turn: puzzle.moves[Number(move.value)], direction }]);
}

get('resize').onsubmit = event => { event.preventDefault(); resize(kind, size.valueAsNumber); };
section.oninput = draw;
hyperView.onchange = () => {
  get('section-control').hidden = hyperView.value !== 'slices';
  draw();
};
get('turn').onclick = event => apply(event.shiftKey ? -1 : 1);
get('reverse').onclick = () => apply(-1);
move.onchange = updateJumble;
jumble.onclick = () => {
  const turn = alignments[Number(jumbleAngle.value)];
  if (turn) play([{ turn, direction: 1 }]);
};
get('reset').onclick = () => {
  reverseScramble.clear();
  if (puzzle.reset) puzzle.reset();
  else puzzle.state.set(puzzle.home);
  renderState();
};
const scramble = (length = kind === 'wandering-tuttminx' ? 160 : 20 * order) => Array.from({ length }, () => ({
  turn: puzzle.moves[Math.floor(Math.random() * puzzle.moves.length)], direction: Math.random() < 0.5 ? 1 : -1,
}));
get('scramble').onclick = () => play(scramble(Number(get('scramble').dataset.length) || undefined), true);
stop.onclick = () => finish();
get('instant').onclick = () => {
  try {
    const previousState = puzzle.snapshot?.() ?? puzzle.state.slice(), applied = [];
    try {
      for (const entry of scramble()) {
        const next = resolve(entry, true);
        if (!next) break;
        puzzle.turn(next.turn, next.direction);
        applied.push(next);
      }
    } catch (error) {
      if (puzzle.restore) puzzle.restore(previousState); else puzzle.state.set(previousState);
      throw error;
    }
    for (const entry of applied) reverseScramble.record(entry);
    renderState();
  } catch (error) {
    get('status').textContent = error.message;
  }
};

function startSolve(button, method) {
  if (playback || solverWorker || button.hidden || button.disabled) return;
  const solveStarted = Date.now(), hardDeadline = solveStarted + 9650;
  wanderingIncumbent = null;
  const createWorker = () => new Worker(new URL('./solve-worker.mjs?v=15', import.meta.url), { type: 'module' });
  const worker = kind === 'skewb' && order > 2 ? (dayanWorker ??= createWorker()) : createWorker();
  solverWorker = worker;
  if (atlasHyper()) atlas?.update(puzzle,revision,false);
  for (const input of inputs) input.disabled = true;
  stop.disabled = false;
  get('status').textContent = 'Planning solution…';
  solveProgress.plan();
  progress.setAttribute('aria-label', 'Planning progress');
  progress.removeAttribute('value');
  progress.hidden = false;
  const verifyComplete = moves => {
    if (!Array.isArray(moves)) return false;
    const check = wanderingTuttminx();
    check.restore(puzzle.snapshot());
    for (const { index, direction } of moves) {
      if (!check.moves[index] || (direction !== 1 && direction !== -1)) return false;
      check.turn(check.moves[index], direction);
    }
    return check.isSolved();
  };
  worker.onmessage = ({ data }) => {
    if (solverWorker !== worker) return;
    if (kind === 'wandering-tuttminx' && data.incumbent) {
      if ((!wanderingIncumbent || data.incumbent.length < wanderingIncumbent.length) && verifyComplete(data.incumbent)) {
        wanderingIncumbent = data.incumbent;
      }
      return;
    }
    if (data.status) {
      solveProgress.plan(data.fraction, data.status);
      get('status').textContent = `Planning · ${data.status}`;
      if (Number.isFinite(data.fraction)) {
        progress.max = 1;
        progress.value = data.fraction;
      }
      return;
    }
    const completion = data.remaining > 0 ? `Search stopped · ${data.remaining} stickers remaining` : undefined;
    if (data.error || (!data.moves?.length && !data.complete)) {
      const saved = wanderingIncumbent;
      finish(data.error ?? completion);
      if (kind === 'wandering-tuttminx' && saved) {
        play(saved.map(({ index, direction }) => ({ turn: puzzle.moves[index], direction })), false, 'Showing the best verified solution found before the deadline.', true);
      }
      return;
    }
    if (worker === dayanWorker) solverWorker = null;
    if (kind === 'wandering-tuttminx') {
      clearTimeout(solveDeadlineTimer);
      solveDeadlineTimer = null;
      if (!data.moves.length) { finish('Already solved.'); return; }
      const saved = wanderingIncumbent;
      const candidate = saved && saved.length < data.moves.length ? saved : data.moves;
      if (!verifyComplete(candidate)) { finish('No replay-verified solution within the 10-second budget.'); return; }
      play(candidate.map(({ index, direction }) => ({ turn: puzzle.moves[index], direction })), false, undefined, true);
      return;
    }
    play(data.moves.map(({ index, direction, angle }) => ({ turn: angle === undefined ? puzzle.moves[index] : { ...puzzle.moves[index], angle }, direction })), false, completion, true);
  };
  worker.onerror = () => { if (solverWorker === worker) finish('Could not start the solver.'); };
  worker.postMessage({
    kind, layers: order, method, state: puzzle.state,
    shape: kind === 'wandering-tuttminx' ? puzzle.snapshot() : puzzle.isJumbled?.() ? puzzle.snapshot() : undefined,
    deadline: kind === 'wandering-tuttminx' ? solveStarted + 9400 : undefined,
    deviceMemory: navigator.deviceMemory,
  });
  if (kind === 'wandering-tuttminx') {
    solveDeadlineTimer = setTimeout(() => {
      if (solverWorker !== worker) return;
      const saved = wanderingIncumbent;
      finish(saved ? 'Showing the best verified solution found before the 10-second deadline.' : 'No replay-verified solution within the 10-second budget.');
      if (saved) play(saved.map(({ index, direction }) => ({ turn: puzzle.moves[index], direction })), false, undefined, true);
    }, Math.max(0, hardDeadline - Date.now()));
  }
}
solveButton.onclick = () => startSolve(solveButton);
hyperBlocks.onclick = () => startSolve(hyperBlocks, 'blocks');

const eventPoint = event => {
  const bounds = canvas.getBoundingClientRect();
  return [event.clientX - bounds.left, event.clientY - bounds.top];
};
function stickerAt([x, y]) {
  if (textureView) return faceTextures.pick([x, y], textureView);
  return visible.findLast(({ screen }) => screen.some(polygon => {
    let inside = false;
    polygon.forEach(([a, b], i) => {
      const [c, d] = polygon[(i + 1) % polygon.length];
      if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) inside = !inside;
    });
    return inside;
  }));
}

canvas.onpointerdown = event => {
  if (drag || !event.isPrimary || (event.button !== 0 && event.button !== 2) || kind === 'hypercube' && !projectedHyper()) return;
  canvas.setPointerCapture(event.pointerId);
  const point = eventPoint(event);
  const canTurn = !playback && !solverWorker && event.button === 0;
  const hyperHit = canTurn && projectedHyper() && !event.shiftKey ? hyperStickerAt(hyperSurfaces, ...point) : null;
  drag = { id: event.pointerId, point, travel: 0, hyperHit, hit: canTurn && kind !== 'hypercube' ? stickerAt(point) : null };
};
canvas.onpointermove = event => {
  if (drag?.id !== event.pointerId || drag.hit || drag.hyperHit) return;
  const point = eventPoint(event);
  const dx = (point[0] - drag.point[0]) * 0.01, dy = (point[1] - drag.point[1]) * 0.01;
  drag.travel += Math.hypot(dx, dy);
  if (projectedHyper() && event.shiftKey) {
    tiltX += dx;
    tiltY += dy;
  } else {
    yaw += dx;
    pitch = Math.max(-1.55, Math.min(1.55, pitch + dy));
  }
  drag.point = point;
  draw();
};
canvas.onpointerup = event => {
  if (drag?.id !== event.pointerId) return;
  const gesture = drag;
  drag = null;
  if (playback || solverWorker) return;
  if (projectedHyper()) {
    const end = eventPoint(event);
    const sticker = gesture.hyperHit ?? (gesture.travel < 0.04 ? hyperStickerAt(hyperSurfaces, ...end) : null);
    if (!sticker) return;
    const dx=end[0]-gesture.point[0], dy=end[1]-gesture.point[1];
    const swiped = !!gesture.hyperHit && Math.hypot(dx,dy) >= 8;
    const c = sticker.cell >> 1;
    const layer = sticker.indices4[c];
    const rotationPlane = sticker.axes.filter((_, i) => i !== (sticker.side >> 1));
    const id = puzzle.moves.findIndex(({ a, b, c: axis, layer: slice }) =>
      a === rotationPlane[0] && b === rotationPlane[1] && axis === c && slice === layer);
    if (id >= 0) {
      move.value = id;
      const forward = swiped ? (Math.abs(dx)>=Math.abs(dy) ? dx : -dy) > 0 : !(event.shiftKey || event.button===2);
      apply(forward ? 1 : -1);
    }
    return;
  }
  if (!gesture.hit) return;
  const [x, y] = eventPoint(event), [a, b] = gesture.point;
  const dx = x - a, dy = y - b, length = Math.hypot(dx, dy);
  if (length < 8) {
    if (kind === 'wandering-tuttminx') return;
    const id = puzzle.moves.findIndex(turn => affected(gesture.hit.tile, turn));
    if (id >= 0) { move.value = id; apply(event.shiftKey ? -1 : 1); }
    return;
  }
  const { center, tile } = gesture.hit, [cx, cy] = project(center);
  if (kind === 'wandering-tuttminx' && tile.rotor) {
    const id = puzzle.moves.findIndex(turn => turn.gear && turn.face === tile.face);
    const [ox, oy] = project(scale(tile.normal,dot(tile.center,tile.normal)));
    const [ax,ay] = [a-ox,b-oy];
    if (id < 0) return;
    move.value = id;
    const [tx,ty] = project(rotate(center,tile.normal,.2));
    const alignment = (tx-cx)*dx + (ty-cy)*dy;
    apply(Math.hypot(ax,ay)>7 && Math.hypot(tx-cx,ty-cy)>.2 ? (alignment<0?-1:1) : (dx-dy>=0?1:-1));
    return;
  }
  let score = 0.35;
  let best;
  for (const [id, turn] of puzzle.moves.entries()) {
    if (!affected(tile, turn)) continue;
    const [tx, ty] = project(rotate(center, turn.normal, 0.015));
    const vx = tx - cx, vy = ty - cy, distance = Math.hypot(vx, vy);
    if (distance < 0.01) continue;
    const alignment = (vx * dx + vy * dy) / (distance * length);
    if (Math.abs(alignment) <= score + 0.001) continue;
    score = Math.abs(alignment);
    best = { id, direction: Math.sign(alignment) };
  }
  if (best) {
    move.value = best.id;
    apply(best.direction);
  }
};
canvas.oncontextmenu = event => event.preventDefault();
canvas.onpointercancel = canvas.onlostpointercapture = event => { if (drag?.id === event.pointerId) drag = null; };
canvas.addEventListener('wheel', event => {
  if (kind === 'hypercube' && !projectedHyper()) return;
  event.preventDefault();
  zoom = Math.max(0.45, Math.min(24, zoom * Math.exp(-event.deltaY * 0.001)));
  draw();
}, { passive: false });
new ResizeObserver(draw).observe(canvas);
window.addEventListener('keydown', event => {
  if (kind !== 'tuttminx' || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
      event.key.toLowerCase() !== 'v' || event.target.closest?.('input, textarea, select, [contenteditable]')) return;
  voidTutt = !voidTutt;
  setTuttCenters(puzzle);
  configureFaceTextures(puzzle);
  get('name').textContent = voidTutt ? 'Void Tuttminx' : 'Tuttminx';
  draw();
});

const params = new URLSearchParams(location.search);
const id = Object.hasOwn(variants, params.get('puzzle')) ? params.get('puzzle') : 'skewb';
const layers = Number(params.get('layers'));
const supported = id === 'wandering-tuttminx' ? layers === 2 : id === 'skewb' ? skewbOrders.has(layers) : Number.isSafeInteger(layers) && layers >= (id === 'redi' ? 3 : 2);
resize(id, supported ? layers : variants[id][1]);
