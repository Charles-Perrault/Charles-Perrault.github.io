// Clean-room Mini Motorways Minimalist Map Geography, Transit & Road Topology Layer (/neats/mm_map_geo.js)
import {
  ORTHOGONAL_DELTAS,
  getTrafficLightSignalState,
  tileKey,
} from './mm_sim_bundle.js';

export const MM_COLOR_SYMBOLS = Object.freeze({
  red: 'circle_dot',
  yellow: 'triangle',
  blue: 'diamond',
  teal: 'cross',
  purple: 'star',
});

function makePalette(spec) {
  return Object.freeze({
    ...spec,
    colors: Object.freeze({
      red: spec.red,
      yellow: spec.yellow,
      blue: spec.blue,
      teal: spec.teal,
      purple: spec.purple,
    }),
    colorSymbols: MM_COLOR_SYMBOLS,
  });
}

export const MM_STAGE_PALETTES = Object.freeze({
  day: makePalette({
    id: 'day',
    name: 'Daylight Parchment',
    isDark: false,
    background: '#ece7da',
    land: '#f4f1e6',
    river: '#9ad4ee',
    coast: '#8ecbe7',
    hill: '#dce9c8',
    road: '#697380',
    roadCasing: '#ffffff',
    motorway: '#505a66',
    rail: '#7c7366',
    pendingDelete: '#c49b89',
    hudText: '#2c323b',
    red: '#e84d5b',
    yellow: '#f4be44',
    blue: '#488cd4',
    teal: '#38b6b0',
    purple: '#8c529e',
    showColorSymbols: false,
  }),
  night: makePalette({
    id: 'night',
    name: 'Midnight Transit',
    isDark: true,
    background: '#252b34',
    land: '#2c323b',
    river: '#466078',
    coast: '#415b73',
    hill: '#1f252f',
    road: '#4f5866',
    roadCasing: '#dce4ee',
    motorway: '#5e6879',
    rail: '#6b7380',
    pendingDelete: '#9f6468',
    hudText: '#eef2f6',
    red: '#ea4b55',
    yellow: '#f8c562',
    blue: '#56a4d8',
    teal: '#48c6c0',
    purple: '#a864ba',
    showColorSymbols: false,
  }),
  deuteranopia: makePalette({
    id: 'deuteranopia',
    name: 'Deuteranopia Safe',
    isDark: false,
    background: '#e7e4dc',
    land: '#f7f5ef',
    river: '#8cbce0',
    coast: '#6ca3cc',
    hill: '#d7d4c8',
    road: '#4b5563',
    roadCasing: '#ffffff',
    motorway: '#1f2937',
    rail: '#5c4b3b',
    pendingDelete: '#c2410c',
    hudText: '#111827',
    red: '#d55e00',
    yellow: '#f0c419',
    blue: '#0072b2',
    teal: '#56b4e9',
    purple: '#cc79a7',
    showColorSymbols: true,
  }),
  high_contrast: makePalette({
    id: 'high_contrast',
    name: 'High Contrast',
    isDark: true,
    background: '#0d1117',
    land: '#161b22',
    river: '#1d4ed8',
    coast: '#1e3a8a',
    hill: '#090d13',
    road: '#64748b',
    roadCasing: '#f8fafc',
    motorway: '#94a3b8',
    rail: '#9ca3af',
    pendingDelete: '#f97316',
    hudText: '#ffffff',
    red: '#ff5555',
    yellow: '#ffd93d',
    blue: '#4dabf7',
    teal: '#38d9a9',
    purple: '#da77f2',
    showColorSymbols: true,
  }),
});

export function hexToRgb(hex) {
  const clean = String(hex || '#808080').replace('#', '');
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return [128, 128, 128];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function shadeHex(hex, delta) {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v + delta)));
  return '#' + [clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

export function mixHex(a, b, weightB) {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const w = Math.max(0, Math.min(1, weightB));
  const mix = (x, y) => Math.round(x * (1 - w) + y * w);
  return '#' + [mix(ar, br), mix(ag, bg), mix(ab, bb)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

export function computeBuildingConnections(obs, tileMap, isDiagonalFn) {
  const out = new Map();
  const cardMap = { N: { x: 0, y: -1 }, E: { x: 1, y: 0 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 } };
  const pick = (pos, explicitDir) => {
    if (explicitDir && cardMap[explicitDir]) return cardMap[explicitDir];
    for (const d of ORTHOGONAL_DELTAS) {
      const nt = tileMap.get(tileKey({ x: pos.x + d.x, y: pos.y + d.y }));
      if (nt && nt.hasRoad) return d;
    }
    const dirsDiag = [{ x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 }];
    for (const d of dirsDiag) {
      const np = { x: pos.x + d.x, y: pos.y + d.y };
      const nt = tileMap.get(tileKey(np));
      if (nt && nt.hasRoad && (!isDiagonalFn || isDiagonalFn(pos, np))) return d;
    }
    const dx = obs.width * 0.5 - pos.x;
    const dy = obs.height * 0.5 - pos.y;
    if (Math.abs(dx) >= Math.abs(dy)) return { x: dx >= 0 ? 1 : -1, y: 0 };
    return { x: 0, y: dy >= 0 ? 1 : -1 };
  };
  for (const h of obs.houses) out.set(h.id, pick(h.pos, h.drivewayDir));
  for (const d of obs.destinations) out.set(d.id, pick(d.pos, d.drivewayDir));
  return out;
}

export function drawGeography(ctx, tiles, tileMap, w, h, ts, theme, cssWidth, cssHeight) {
  const dark = theme.isDark;
  const bleedTiles = Math.ceil(Math.max(cssWidth, cssHeight) / Math.max(9, ts)) + 2;
  const terrainAt = (gx, gy) => {
    const cx = Math.max(0, Math.min(w - 1, gx));
    const cy = Math.max(0, Math.min(h - 1, gy));
    return tileMap.get(`${cx},${cy}`)?.terrain ?? 'land';
  };
  const isWater = (ter) => ter === 'river' || ter === 'coast';
  const hillOuter = theme.hill;
  const hillInner = dark ? shadeHex(theme.hill, -10) : shadeHex(theme.hill, -15);
  const treeColor = dark ? shadeHex(theme.hill, 15) : shadeHex(theme.hill, -28);

  const strokeSmoothTerrain = (matchFn, color, widthFrac) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = ts * widthFrac;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const dirs8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
    ctx.beginPath();
    for (let gy = -2; gy <= h + 1; gy++) {
      for (let gx = -2; gx <= w + 1; gx++) {
        if (!matchFn(terrainAt(gx, gy))) continue;
        const cx = (gx + 0.5) * ts;
        const cy = (gy + 0.5) * ts;
        const nbrs = [];
        for (const [dx, dy] of dirs8) {
          if (matchFn(terrainAt(gx + dx, gy + dy))) nbrs.push([dx, dy]);
        }
        if (nbrs.length === 0) {
          ctx.moveTo(cx + 0.01, cy);
          ctx.lineTo(cx, cy);
        } else if (nbrs.length === 1) {
          const [dx, dy] = nbrs[0];
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + dx * ts * 0.5, cy + dy * ts * 0.5);
        } else {
          for (let i = 0; i < nbrs.length; i++) {
            for (let j = i + 1; j < nbrs.length; j++) {
              const [ax, ay] = nbrs[i];
              const [bx, by] = nbrs[j];
              ctx.moveTo(cx + ax * ts * 0.5, cy + ay * ts * 0.5);
              ctx.quadraticCurveTo(cx, cy, cx + bx * ts * 0.5, cy + by * ts * 0.5);
            }
          }
        }
      }
    }
    ctx.stroke();
    ctx.beginPath();
    const pocketR = ts * widthFrac * 0.44;
    for (let gy = -2; gy <= h; gy++) {
      for (let gx = -2; gx <= w; gx++) {
        const c = (matchFn(terrainAt(gx, gy)) ? 1 : 0) +
          (matchFn(terrainAt(gx + 1, gy)) ? 1 : 0) +
          (matchFn(terrainAt(gx, gy + 1)) ? 1 : 0) +
          (matchFn(terrainAt(gx + 1, gy + 1)) ? 1 : 0);
        if (c >= 3) {
          const vx = (gx + 1) * ts;
          const vy = (gy + 1) * ts;
          ctx.moveTo(vx + pocketR, vy);
          ctx.arc(vx, vy, pocketR, 0, Math.PI * 2);
        }
      }
    }
    ctx.fill();
    ctx.restore();
  };

  const drawEdgeBleeds = (matchFn, color, padFrac = 0.56) => {
    ctx.save();
    ctx.fillStyle = color;
    const r = ts * 0.62;
    const pad = ts * padFrac;
    ctx.beginPath();
    for (let gx = -1; gx <= w; gx++) {
      if (matchFn(terrainAt(gx, 0))) ctx.roundRect(gx * ts - pad * 0.35, -bleedTiles * ts, ts + pad * 0.7, bleedTiles * ts + pad, r);
      if (matchFn(terrainAt(gx, h - 1))) ctx.roundRect(gx * ts - pad * 0.35, (h - 1) * ts + ts - pad, ts + pad * 0.7, bleedTiles * ts + pad, r);
    }
    for (let gy = -1; gy <= h; gy++) {
      if (matchFn(terrainAt(0, gy))) ctx.roundRect(-bleedTiles * ts, gy * ts - pad * 0.35, bleedTiles * ts + pad, ts + pad * 0.7, r);
      if (matchFn(terrainAt(w - 1, gy))) ctx.roundRect((w - 1) * ts + ts - pad, gy * ts - pad * 0.35, bleedTiles * ts + pad, ts + pad * 0.7, r);
    }
    ctx.fill();
    ctx.restore();
  };

  drawEdgeBleeds((ter) => ter === 'hill', hillOuter, 0.58);
  strokeSmoothTerrain((ter) => ter === 'hill', hillOuter, 1.18);
  strokeSmoothTerrain((ter) => ter === 'hill', hillInner, 0.74);

  const treeShadow = dark ? 'rgba(8, 12, 20, 0.28)' : 'rgba(42, 52, 38, 0.15)';
  for (const t of tiles) {
    if (t.terrain !== 'hill') continue;
    const seed = (t.pos.x * 73856093) ^ (t.pos.y * 19349663);
    for (let i = 0; i < 2; i++) {
      const h1 = Math.abs((seed >> (i * 5)) % 100) / 100;
      const h2 = Math.abs((seed >> (i * 5 + 3)) % 100) / 100;
      const tx = (t.pos.x + 0.22 + h1 * 0.56) * ts;
      const ty = (t.pos.y + 0.22 + h2 * 0.56) * ts;
      const r = Math.max(2.2, ts * (0.095 + h1 * 0.045));
      ctx.fillStyle = treeShadow;
      ctx.beginPath();
      ctx.ellipse(tx + ts * 0.08, ty + ts * 0.11, r * 1.18, r * 0.95, 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = treeColor;
      ctx.beginPath();
      ctx.arc(tx, ty, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const shoreRim = mixHex(theme.land, theme.river, dark ? 0.46 : 0.42);
  drawEdgeBleeds(isWater, shoreRim, 0.64);
  strokeSmoothTerrain(isWater, shoreRim, 1.24);
  drawEdgeBleeds(isWater, theme.river, 0.54);
  strokeSmoothTerrain(isWater, theme.river, 1.06);
  strokeSmoothTerrain((ter) => ter === 'coast', theme.coast, 0.96);
}

export function drawTransitLines(ctx, lines, ts, theme) {
  if (!lines || lines.length === 0) return;
  const dark = theme.isDark;
  for (const line of lines) {
    if (!line.path || line.path.length < 2) continue;
    ctx.save();
    if (line.kind === 'rail') {
      ctx.strokeStyle = dark ? 'rgba(15, 19, 26, 0.52)' : 'rgba(92, 84, 72, 0.24)';
      ctx.lineWidth = ts * 0.34;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      line.path.forEach((p, idx) => {
        const px = (p.x + 0.5) * ts;
        const py = (p.y + 0.5) * ts;
        if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
      for (let i = 0; i < line.path.length - 1; i++) {
        const a = line.path[i];
        const b = line.path[i + 1];
        const ax = (a.x + 0.5) * ts;
        const ay = (a.y + 0.5) * ts;
        const bx = (b.x + 0.5) * ts;
        const by = (b.y + 0.5) * ts;
        const ang = Math.atan2(by - ay, bx - ax);
        const nx = -Math.sin(ang);
        const ny = Math.cos(ang);
        ctx.strokeStyle = dark ? '#4b5563' : '#8c8273';
        ctx.lineWidth = Math.max(1.2, ts * 0.055);
        for (let s = 1; s <= 3; s++) {
          const u = s / 4;
          const mx = ax + (bx - ax) * u;
          const my = ay + (by - ay) * u;
          ctx.beginPath();
          ctx.moveTo(mx - nx * ts * 0.14, my - ny * ts * 0.14);
          ctx.lineTo(mx + nx * ts * 0.14, my + ny * ts * 0.14);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = theme.rail;
      ctx.lineWidth = Math.max(1.8, ts * 0.11);
      ctx.beginPath();
      line.path.forEach((p, idx) => {
        const px = (p.x + 0.5) * ts;
        const py = (p.y + 0.5) * ts;
        if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
    } else {
      ctx.strokeStyle = dark ? 'rgba(186, 230, 253, 0.36)' : 'rgba(255, 255, 255, 0.62)';
      ctx.lineWidth = Math.max(1.5, ts * 0.08);
      ctx.setLineDash([ts * 0.22, ts * 0.2]);
      ctx.beginPath();
      line.path.forEach((p, idx) => {
        const px = (p.x + 0.5) * ts;
        const py = (p.y + 0.5) * ts;
        if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const stop of line.stationStops || []) {
      const sx = (stop.pos.x + 0.5) * ts;
      const sy = (stop.pos.y + 0.5) * ts;
      ctx.fillStyle = line.kind === 'rail' ? (dark ? '#cbd5e1' : '#475569') : '#0284c7';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, ts * 0.045);
      ctx.beginPath();
      ctx.roundRect(sx - ts * 0.18, sy - ts * 0.18, ts * 0.36, ts * 0.36, ts * 0.08);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function traceTileRoadCurve(ctx, cx, cy, ts, dirs) {
  const half = ts * 0.53;
  if (dirs.length === 0) {
    ctx.moveTo(cx + 0.01, cy);
    ctx.lineTo(cx, cy);
    return;
  }
  if (dirs.length === 1) {
    const d = dirs[0];
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + d.x * half, cy + d.y * half);
    return;
  }
  if (dirs.length === 2) {
    const [a, b] = dirs;
    const ax = cx + a.x * half;
    const ay = cy + a.y * half;
    const bx = cx + b.x * half;
    const by = cy + b.y * half;
    ctx.moveTo(ax, ay);
    if (a.x === -b.x && a.y === -b.y) {
      ctx.lineTo(bx, by);
    } else {
      ctx.quadraticCurveTo(cx, cy, bx, by);
    }
    return;
  }
  for (const d of dirs) {
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + d.x * half, cy + d.y * half);
  }
  for (let i = 0; i < dirs.length; i++) {
    for (let j = i + 1; j < dirs.length; j++) {
      const a = dirs[i];
      const b = dirs[j];
      if (a.x === -b.x && a.y === -b.y) continue;
      const ax = cx + a.x * ts * 0.28;
      const ay = cy + a.y * ts * 0.28;
      const bx = cx + b.x * ts * 0.28;
      const by = cy + b.y * ts * 0.28;
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(cx, cy, bx, by);
    }
  }
}

export function drawRoads(ctx, obs, tileMap, ts, theme, bldConn, isDiagonalFn, roadDirsFn) {
  const dark = theme.isDark;
  const tiles = obs.tiles;
  const activeNeighbors = (t) => {
    const res = [];
    const checkLink = (d) => {
      const np = { x: t.pos.x + d.x, y: t.pos.y + d.y };
      const nt = tileMap.get(tileKey(np));
      if (!nt) return;
      if (nt.hasRoad) {
        if (Math.abs(d.x) === 1 && Math.abs(d.y) === 1) {
          if (isDiagonalFn && isDiagonalFn(t.pos, np)) res.push(d);
        } else {
          res.push(d);
        }
      } else if (nt.buildingId !== null) {
        const bDir = bldConn.get(nt.buildingId);
        if (bDir && np.x + bDir.x === t.pos.x && np.y + bDir.y === t.pos.y) res.push(d);
      }
    };
    for (const d of ORTHOGONAL_DELTAS) checkLink(d);
    if (roadDirsFn) {
      for (const d of roadDirsFn(t.pos)) {
        if (Math.abs(d.x) === 1 && Math.abs(d.y) === 1) checkLink(d);
      }
    } else {
      for (const d of [{ x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 }]) {
        checkLink(d);
      }
    }
    return res;
  };

  const roadDirsByKey = new Map();
  for (const t of tiles) {
    if (t.hasRoad) roadDirsByKey.set(tileKey(t.pos), activeNeighbors(t));
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = dark ? 'rgba(6, 10, 16, 0.34)' : 'rgba(42, 48, 56, 0.14)';
  ctx.lineWidth = ts * 0.5;
  ctx.beginPath();
  for (const t of tiles) {
    if (!t.hasRoad || t.pendingDelete || t.hasBridge || t.hasTunnel) continue;
    traceTileRoadCurve(ctx, (t.pos.x + 0.545) * ts, (t.pos.y + 0.56) * ts, ts, roadDirsByKey.get(tileKey(t.pos)) || []);
  }
  ctx.stroke();

  ctx.strokeStyle = theme.roadCasing;
  ctx.lineWidth = ts * 0.5;
  ctx.beginPath();
  for (const t of tiles) {
    if (!t.hasRoad || t.pendingDelete || t.hasTunnel) continue;
    traceTileRoadCurve(ctx, (t.pos.x + 0.5) * ts, (t.pos.y + 0.5) * ts, ts, roadDirsByKey.get(tileKey(t.pos)) || []);
  }
  ctx.stroke();

  ctx.strokeStyle = theme.road;
  ctx.lineWidth = ts * 0.38;
  ctx.beginPath();
  for (const t of tiles) {
    if (!t.hasRoad || t.pendingDelete || t.hasTunnel) continue;
    traceTileRoadCurve(ctx, (t.pos.x + 0.5) * ts, (t.pos.y + 0.5) * ts, ts, roadDirsByKey.get(tileKey(t.pos)) || []);
  }
  ctx.stroke();
  ctx.restore();

  for (const t of tiles) {
    if (!t.hasRoad) continue;
    const cx = (t.pos.x + 0.5) * ts;
    const cy = (t.pos.y + 0.5) * ts;
    const dirs = roadDirsByKey.get(tileKey(t.pos)) || [];

    if (t.pendingDelete) {
      ctx.save();
      ctx.globalAlpha = 0.48;
      ctx.strokeStyle = theme.pendingDelete;
      ctx.lineWidth = ts * 0.34;
      ctx.lineCap = 'round';
      ctx.setLineDash([ts * 0.14, ts * 0.12]);
      ctx.beginPath();
      traceTileRoadCurve(ctx, cx, cy, ts, dirs);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (t.hasBridge) {
      ctx.save();
      ctx.strokeStyle = dark ? 'rgba(10, 15, 24, 0.52)' : 'rgba(30, 58, 82, 0.24)';
      ctx.lineWidth = ts * 0.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      traceTileRoadCurve(ctx, cx, cy + ts * 0.08, ts, dirs);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = ts * 0.54;
      ctx.beginPath();
      traceTileRoadCurve(ctx, cx, cy, ts, dirs);
      ctx.stroke();
      ctx.strokeStyle = mixHex(theme.road, '#ffffff', 0.22);
      ctx.lineWidth = ts * 0.36;
      ctx.beginPath();
      traceTileRoadCurve(ctx, cx, cy, ts, dirs);
      ctx.stroke();
      ctx.restore();
    }

    if (t.hasTunnel) {
      ctx.save();
      ctx.strokeStyle = dark ? 'rgba(226, 232, 240, 0.38)' : 'rgba(51, 65, 85, 0.35)';
      ctx.lineWidth = ts * 0.3;
      ctx.lineCap = 'round';
      ctx.setLineDash([ts * 0.14, ts * 0.14]);
      ctx.beginPath();
      traceTileRoadCurve(ctx, cx, cy, ts, dirs);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const d of dirs) {
        const nt = tileMap.get(tileKey({ x: t.pos.x + d.x, y: t.pos.y + d.y }));
        if (nt && !nt.hasTunnel) {
          const px = cx + d.x * ts * 0.44;
          const py = cy + d.y * ts * 0.44;
          ctx.fillStyle = dark ? '#cbd5e1' : '#334155';
          ctx.beginPath();
          ctx.arc(px, py, ts * 0.19, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(px, py, ts * 0.11, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    if (t.congestion > 0.45 && !t.hasTunnel) {
      ctx.save();
      ctx.strokeStyle = t.congestion > 0.8 ? 'rgba(239, 68, 68, 0.36)' : 'rgba(245, 158, 11, 0.26)';
      ctx.lineWidth = ts * 0.28;
      ctx.lineCap = 'round';
      ctx.beginPath();
      traceTileRoadCurve(ctx, cx, cy, ts, dirs);
      ctx.stroke();
      ctx.restore();
    }

    if (t.hasRoundabout) {
      ctx.save();
      ctx.fillStyle = theme.roadCasing;
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.road;
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.roadCasing;
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = dark ? '#2d4a3e' : '#a7d49b';
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (t.hasTrafficLight) {
      const sig = getTrafficLightSignalState(obs.tick, t.pos);
      const ewGreen = sig.greenAxis === 'EW';
      const rLamp = Math.max(1.8, ts * 0.058);
      const off = ts * 0.16;
      ctx.save();
      ctx.fillStyle = '#1e242d';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, ts * 0.025);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3.5, ts * 0.13), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const lamp = (lx, ly, col) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(lx, ly, rLamp, 0, Math.PI * 2);
        ctx.fill();
      };
      const gCol = sig.isTransitioning ? '#fbbf24' : '#22c55e';
      lamp(cx - off, cy, ewGreen ? gCol : '#ef4444');
      lamp(cx + off, cy, ewGreen ? gCol : '#ef4444');
      lamp(cx, cy - off, !ewGreen ? gCol : '#ef4444');
      lamp(cx, cy + off, !ewGreen ? gCol : '#ef4444');
      ctx.restore();
    }
  }
}
