import { add, cross, dot, rotate, scale } from '../pyraminx/renderer.mjs';
import { inTurn, spatialPuzzle } from './model.mjs?v=10';
import solids from './solids.mjs';

const tau = Math.PI * 2;
const sub = (a,b) => add(a,scale(b,-1));
const unit = a => scale(a,1/Math.hypot(...a));
const mod = (x,n) => ((x % n) + n) % n;
const equal = (a,b) => Math.hypot(...sub(a,b)) < 1e-7;
const paint = ['#f4f3ee','#ed344c','#ffd52f','#ff7727','#1aba65','#218ee8','#8647d9','#f850a5'];
const palette = Array.from({length:32},(_,i) => paint[i] ?? `hsl(${i*137.508}, 58%, ${i%2?68:47}%)`);

export function wanderingTuttminx() {
  const shell = spatialPuzzle('tuttminx',2), faces = solids.tuttminx;
  const gearTeeth = faces.map(([, ,vertices]) => 2*vertices.length);
  const neighbors = faces.map(([, ,a],i) => faces.flatMap(([, ,b],j) =>
    i !== j && a.filter(v => b.some(w => equal(v,w))).length === 2 ? [j] : []));
  const gearPhases = new Uint8Array(32);
  // Photo witnesses: P +2 self / -2 H; H +4 self / -4 H / -6 P.
  // Manual control uses one marked sector. Half-sector detents and any extra
  // mechanical locks at odd tooth phases are outside this preview.
  const moves = shell.moves.map((move,face) => ({...move,face,
    name: `${gearTeeth[face] === 10 ? 'Pentagon' : 'Hexagon'} ${face+1} · shell`}));
  const manual = moves.map(({face,normal}) => ({face,normal,gear:true,order:gearTeeth[face]/2,
    name:`Face ${face+1} · center gear`}));
  const stickers = shell.stickers.slice(), home = [...shell.home];
  const push = (polygon,center,normal,face,color) => {
    stickers.push({polygon,center,normal,face,rotor:true});
    home.push(color);
  };
  // One assembly per P-H-H vertex. The pentagon sticker is only the
  // color/motion carrier; it is not the base of the radial peg.
  const radius = Math.max(...faces.flatMap(([, ,points]) => points.map(p=>Math.hypot(...p))));
  const disc = (c,axis,u,r,n=16) => {
    const v=cross(axis,u);
    return Array.from({length:n},(_,j)=>add(c,scale(add(scale(u,Math.cos(j*tau/n)),scale(v,Math.sin(j*tau/n))),r)));
  };
  faces.forEach(([normal, ,verts],face) => {
    if (verts.length!==5) return;
    const onFace=stickers.filter(t=>t.face===face);
    for (const raw of verts) {
      const base=scale(raw,1/radius), axis=unit(base);
      const corner=onFace.reduce((a,b) => Math.hypot(...sub(a.center,base)) < Math.hypot(...sub(b.center,base)) ? a:b);
      const incident=faces.filter(([, ,ps]) => ps.some(p=>equal(p,raw)));
      const u=unit(sub(normal,scale(axis,dot(normal,axis))));
      const above=h=>add(base,scale(axis,h));
      const capDisc=(h,r)=>disc(above(h),axis,u,r);
      const teeth=incident.map(([faceAxis,height]) => {
        const faceCenter=scale(faceAxis,height/radius);
        const anchor=add(add(scale(base,.82),scale(faceCenter,.18)),scale(faceAxis,.004));
        const side=unit(sub(faceCenter,base));
        return [disc(anchor,faceAxis,side,.009,10),
          disc(add(anchor,scale(faceAxis,.049)),faceAxis,side,.008,10)];
      });
      corner.peg={
        axis, base, shaft:[capDisc(0,.019),capDisc(.104,.019)],
        cap:[capDisc(.104,.043),capDisc(.132,.041)], label:capDisc(.133,.034), teeth,
      };
    }
  });
  const centers = new Map();
  for (const tile of shell.stickers) {
    const offset = Math.hypot(...sub(tile.center,scale(tile.normal,dot(tile.center,tile.normal))));
    if (!centers.has(tile.face) || offset < centers.get(tile.face).offset) centers.set(tile.face,{tile,offset});
  }
  for (const [face,{tile}] of centers) {
    const { normal, polygon } = tile, n = gearTeeth[face];
    const c = scale(normal,dot(tile.center,normal)+.019);
    // On the real puzzle, the colored teeth point toward the neighboring
    // faces when solved, and the round center has the color of its own face.
    const v0 = faces[face][2];
    const u = unit(sub(scale(add(v0[0],v0[1]),.5),scale(normal,faces[face][1])));
    const v = cross(normal,u);
    const r = 1.04*Math.min(...polygon.map((p,i) => {
      const q = polygon[(i+1)%polygon.length];
      return Math.hypot(...cross(sub(q,p),sub(tile.center,p)))/Math.hypot(...sub(q,p));
    }));
    const point = (theta,t) => add(c,scale(add(scale(u,Math.cos(theta)),scale(v,Math.sin(theta))),r*t));
    // Molded spokes: deep vertical walls below a narrower, rounded bevel.
    // Keep them in local gear space so all surfaces follow the same phase.
    const profile = [[-.5,.43],[-.24,.49],[-.16,.86],[-.09,.98],[.09,.98],[.16,.86],[.24,.49],[.37,.44]];
    const hexagon = n === 12;
    // The six colored hexagon teeth taper to a point. Their alternating
    // black teeth and the pentagon teeth have round paddle tips.
    const triangle = [[-.5,.43],[-.36,.53],[-.34,.64],[-.055,.99],[.055,.99],[.34,.64],[.36,.53],[.42,.44]];
    const outline = (size,height) => Array.from({length:n},(_,j) => {
      const tooth = hexagon && j % 2 === 0 ? triangle : profile;
      return tooth.map(([offset,t]) => add(point((j+offset)*tau/n,t*size),scale(normal,height)));
    }).flat();
    const spokeHeight = .050, bevelHeight = .010;
    const bottom=outline(1,-.012), shoulder=outline(1,spokeHeight-bevelHeight), top=outline(.97,spokeHeight);
    const walls=[bottom,shoulder].flatMap((lower,strip) =>
      lower.map((p,i) => {
        const upper=strip ? top:shoulder, j=(i+1)%lower.length;
        return [p,lower[j],upper[j],upper[i]];
      }));
    push(top,c,normal,face,34);
    stickers.at(-1).pointerMesh={top,bottom,walls};
    for (let j=0;j<n;j+=2) {
      const a = tau*j/n, d = tau/n;
      const mark=(k,t)=>add(point(a+k*d,t),scale(normal,spokeHeight+.0005));
      const marker = hexagon ? [mark(-.255,.62),mark(0,.928),mark(.255,.62)]
        : [mark(-.12,.61),mark(-.14,.70),mark(-.13,.83),mark(-.085,.91),
          mark(.085,.91),mark(.13,.83),mark(.14,.70),mark(.12,.61)];
      const radial = add(scale(u,Math.cos(a)),scale(v,Math.sin(a)));
      const neighbor = neighbors[face].reduce((best,i) =>
        dot(faces[i][0],radial)>dot(faces[best][0],radial) ? i : best);
      push(marker,mark(0,hexagon?.725:.72),normal,face,neighbor);
      stickers.at(-1).pointerMark=true;
    }
    // Hexagonal drums are taller, but the pentagonal pin also clears the spokes.
    const drumRadius=hexagon?.38:.22, rise=hexagon?.112:.075;
    const circle=(factor,height)=>Array.from({length:20},(_,i)=>
      add(point(tau*i/20,drumRadius*factor),scale(normal,height)));
    const drum=[circle(1,0),circle(1,rise)];
    push(circle(.83,rise+.001),add(c,scale(normal,rise)),normal,face,face);
    stickers.at(-1).drum=drum;
  }

  const encodedHome = Uint8Array.from(home), state = encodedHome.slice();
  function gearDelta(turned, target) {
    if (turned.gear) return turned.face === target ? 2 : 0;
    if (turned.face === target) return gearTeeth[target]/turned.order;
    if (!neighbors[turned.face].includes(target)) return 0;
    return turned.order === 5 ? -2 : gearTeeth[target] === 10 ? -6 : -4;
  }
  return {
    stickers, state, home:encodedHome, moves:[...moves,...manual], gearPhases, gearTeeth, neighbors,
    palette:[...palette,'#101014','#101014','#101014'],
    affected(tile,turn) { return tile.rotor ? turn.gear && tile.face===turn.face : !turn.gear && inTurn(tile.center,turn); },
    transformFor(tile,turn,t) {
      if (tile.rotor) {
        const angle = (gearPhases[tile.face] + (turn ? t*gearDelta(turn,tile.face) : 0))*tau/gearTeeth[tile.face];
        return p => angle ? rotate(p,tile.normal,angle) : p;
      }
      if (!turn || turn.gear || !inTurn(tile.center,turn)) return p => p;
      return p => rotate(p,turn.normal,t*tau/turn.order);
    },
    turn(turn,direction) {
      if (!turn.gear) {
        shell.turn(shell.moves[turn.face],direction);
        state.set(shell.state);
      }
      for (let i=0;i<gearPhases.length;i++) gearPhases[i]=mod(gearPhases[i]+direction*gearDelta(turn,i),gearTeeth[i]);
    },
    snapshot() { return { shell:shell.state.slice(), gear:gearPhases.slice() }; },
    restore(saved) { shell.state.set(saved.shell); state.set(saved.shell); gearPhases.set(saved.gear); },
    reset() { shell.state.set(shell.home); state.set(encodedHome); gearPhases.fill(0); },
    isSolved() { return gearPhases.every(x=>x===0) && shell.state.every((c,i)=>c===shell.home[i]); },
  };
}
