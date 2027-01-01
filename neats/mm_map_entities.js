// Clean-room Mini Motorways Minimalist Map Entities & Canvas Renderer (/neats/mm_map_entities.js)
import {
  MmCarMotionInterpolator,
  MmAnimationDirector,
  computeCityCameraTarget,
  clampCameraOrigin,
  clampSafeDpr,
  tileKey,
} from './mm_sim_bundle.js';

import {
  MM_STAGE_PALETTES,
  MM_COLOR_SYMBOLS,
  shadeHex,
  mixHex,
  computeBuildingConnections,
  drawGeography,
  drawTransitLines,
  drawRoads,
} from './mm_map_geo.js';

export { MM_STAGE_PALETTES, MM_COLOR_SYMBOLS };

export class MmMinimalistMapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.themeId = 'day';
    this.zoom = 1.0;
    this.panX = 0;
    this.panY = 0;
    this.showRouteOverlay = false;
    this.tileSize = 36;
    this.baseTileSize = 36;
    this.originX = 0;
    this.originY = 0;
    this.cssWidth = 800;
    this.cssHeight = 500;
    this.lastMapKey = '';
    this.snapCameraNext = true;
    this.activeAnimMs = 0;
    this.carMotion = new MmCarMotionInterpolator();
    this.anim = new MmAnimationDirector();
    this.lastRenderedCars = [];
  }

  getPalette() {
    return MM_STAGE_PALETTES[this.themeId] || MM_STAGE_PALETTES.day;
  }

  setTheme(themeId) {
    if (MM_STAGE_PALETTES[themeId]) this.themeId = themeId;
  }

  setZoom(z) {
    this.zoom = Math.max(0.75, Math.min(2.6, Number(z.toFixed(2))));
  }

  panBy(dx, dy) {
    const lx = Math.max(460, this.cssWidth * 0.72);
    const ly = Math.max(340, this.cssHeight * 0.72);
    this.panX = Math.max(-lx, Math.min(lx, this.panX + dx));
    this.panY = Math.max(-ly, Math.min(ly, this.panY + dy));
  }

  resetCamera() {
    this.zoom = 1.0;
    this.panX = 0;
    this.panY = 0;
    this.snapCameraNext = true;
  }

  snapToObservation(obs, roadDirsFn) {
    this.carMotion.snapTo(obs);
    this.anim.snapToObservation(obs, roadDirsFn);
    this.snapCameraNext = true;
  }

  syncObservation(obs, nowMs, roadDirsFn) {
    this.carMotion.syncObservation(obs);
    this.anim.syncObservation(obs, nowMs, roadDirsFn);
  }

  resizeAndFrame(obs, nowMs, isPaused) {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(240, Math.floor(rect.width || this.canvas.clientWidth || 800));
    const h = Math.max(190, Math.floor(rect.height || this.canvas.clientHeight || 450));
    const dpr = clampSafeDpr(window.devicePixelRatio || 1);
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }
    this.cssWidth = w;
    this.cssHeight = h;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const mapKey = `${obs.levelId}:${obs.width}x${obs.height}`;
    const snap = this.snapCameraNext || this.lastMapKey !== mapKey || obs.tick <= 1;
    if (snap) {
      this.lastMapKey = mapKey;
      this.snapCameraNext = false;
    }
    const target = computeCityCameraTarget(obs, { prevMinScale: snap ? 1.48 : undefined });
    const framed = this.anim.updateCameraFraming(target, nowMs, {
      snap,
      isPaused,
      isDragging: false,
    });
    const marginX = w < 640 ? 10 : 22;
    const marginY = h < 500 ? 28 : 38;
    const availW = Math.max(180, w - marginX * 2);
    const availH = Math.max(140, h - marginY * 2);
    this.baseTileSize = Math.max(10, Math.min(availW / obs.width, availH / obs.height));
    const effectiveScale = Math.min(1.48, Math.max(0.96, framed.scale)) * this.zoom;
    this.tileSize = Math.max(9, this.baseTileSize * effectiveScale);
    const clamped = clampCameraOrigin(
      w,
      h,
      obs.width,
      obs.height,
      this.tileSize,
      framed.cx,
      framed.cy,
      this.panX,
      this.panY,
      this.zoom <= 1.05 && Math.abs(this.panX) < 2 && Math.abs(this.panY) < 2,
    );
    this.originX = clamped.originX;
    this.originY = clamped.originY;
  }

  drawDestinations(ctx, obs, ts, theme, bldConn, routeAvailByDest) {
    const dark = theme.isDark;
    const limit = Math.max(1, obs.overcrowdingLimitTicks || 80);
    const stationKindByKey = new Map();
    for (const line of obs.transitLines || []) {
      for (const st of line.stationStops || []) {
        stationKindByKey.set(tileKey(st.pos), line.kind);
      }
    }

    for (const d of obs.destinations) {
      const col = theme.colors[d.color] || '#38bdf8';
      const darkCol = shadeHex(col, -48);
      const lightCol = mixHex(col, '#ffffff', 0.8);
      const conn = bldConn.get(d.id) || { x: 1, y: 0 };
      const cx = (d.pos.x + 0.5) * ts;
      const cy = (d.pos.y + 0.5) * ts;
      const isFailed = Boolean(obs.gameOver && obs.failedDestinationId === d.id);

      ctx.save();
      ctx.strokeStyle = theme.roadCasing;
      ctx.lineWidth = ts * 0.44;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + conn.x * ts * 0.55, cy + conn.y * ts * 0.55);
      ctx.stroke();
      ctx.strokeStyle = theme.road;
      ctx.lineWidth = ts * 0.32;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + conn.x * ts * 0.55, cy + conn.y * ts * 0.55);
      ctx.stroke();

      const lotW = ts * 1.44;
      const lotH = ts * 1.24;
      const lotX = cx - lotW * 0.5;
      const lotY = cy - lotH * 0.5;
      const lotR = ts * 0.2;

      ctx.fillStyle = dark ? 'rgba(5, 8, 14, 0.44)' : 'rgba(35, 42, 52, 0.17)';
      ctx.beginPath();
      ctx.roundRect(lotX + ts * 0.08, lotY + ts * 0.1, lotW, lotH, lotR);
      ctx.fill();

      ctx.fillStyle = dark ? '#343c49' : '#e6e1d3';
      ctx.strokeStyle = isFailed ? '#ef4444' : mixHex(col, dark ? '#64748b' : '#ffffff', 0.65);
      ctx.lineWidth = Math.max(1.5, ts * (isFailed ? 0.08 : 0.045));
      ctx.beginPath();
      ctx.roundRect(lotX, lotY, lotW, lotH, lotR);
      ctx.fill();
      ctx.stroke();

      const bx = cx - conn.x * ts * 0.2;
      const by = cy - conn.y * ts * 0.15;
      const pinCenterX = cx + conn.x * ts * 0.32;
      const pinCenterY = cy + conn.y * ts * 0.26;

      ctx.fillStyle = dark ? 'rgba(15, 20, 28, 0.45)' : 'rgba(98, 108, 122, 0.2)';
      ctx.beginPath();
      ctx.roundRect(pinCenterX - ts * 0.3, pinCenterY - ts * 0.26, ts * 0.6, ts * 0.52, ts * 0.08);
      ctx.fill();

      ctx.strokeStyle = dark ? 'rgba(226, 232, 240, 0.22)' : 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = Math.max(1, ts * 0.025);
      for (let s = -1; s <= 1; s++) {
        ctx.beginPath();
        ctx.moveTo(pinCenterX + s * ts * 0.14, pinCenterY - ts * 0.22);
        ctx.lineTo(pinCenterX + s * ts * 0.14, pinCenterY - ts * 0.07);
        ctx.stroke();
      }

      if (d.shape === 'circle') {
        const r = ts * 0.4;
        ctx.fillStyle = darkCol;
        ctx.beginPath();
        ctx.arc(bx + ts * 0.04, by + ts * 0.07, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.5, ts * 0.05);
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = lightCol;
        ctx.beginPath();
        ctx.arc(bx - r * 0.14, by - r * 0.14, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const bw = ts * 0.76;
        const bh = ts * 0.68;
        const rr = ts * 0.14;
        ctx.fillStyle = darkCol;
        ctx.beginPath();
        ctx.roundRect(bx - bw * 0.5 + ts * 0.04, by - bh * 0.5 + ts * 0.07, bw, bh, rr);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.5, ts * 0.048);
        ctx.beginPath();
        ctx.roundRect(bx - bw * 0.5, by - bh * 0.5, bw, bh, rr);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = lightCol;
        ctx.beginPath();
        ctx.roundRect(bx - bw * 0.28, by - bh * 0.26, bw * 0.56, bh * 0.22, ts * 0.04);
        ctx.fill();
      }

      if (theme.showColorSymbols) {
        this.drawColorSymbol(ctx, theme.colorSymbols[d.color], bx, by, ts * 0.13, '#ffffff');
      }

      const totalPins = (d.pendingPins || 0) + (d.assignedPins || 0);
      const shownPins = Math.min(9, totalPins);
      const pinR = Math.max(2.3, ts * 0.088);
      const spacing = ts * 0.2;
      for (let p = 0; p < shownPins; p++) {
        const pc = p % 3;
        const pr = Math.floor(p / 3);
        const px = pinCenterX + (pc - 1) * spacing;
        const py = pinCenterY + (pr - 0.8) * spacing;
        const isPending = p < (d.pendingPins || 0);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.arc(px + 0.8, py + 1.4, pinR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isPending ? col : lightCol;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(0.9, ts * 0.025);
        ctx.beginPath();
        ctx.arc(px, py, pinR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      let hubKind = null;
      for (let dy = -1; dy <= 1 && !hubKind; dy++) {
        for (let dx = -1; dx <= 1 && !hubKind; dx++) {
          hubKind = stationKindByKey.get(`${d.pos.x + dx},${d.pos.y + dy}`) || null;
        }
      }
      if (hubKind && ts >= 20) {
        const tag = hubKind === 'rail' ? 'RAIL' : 'FERRY';
        ctx.fillStyle = hubKind === 'rail' ? '#334155' : '#0369a1';
        ctx.beginPath();
        ctx.roundRect(lotX + ts * 0.08, lotY + lotH - ts * 0.26, ts * 0.56, ts * 0.2, ts * 0.05);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.max(7, Math.round(ts * 0.13))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, lotX + ts * 0.36, lotY + lotH - ts * 0.16);
      }

      const connected = routeAvailByDest ? routeAvailByDest.get(d.id) !== false : true;
      if (!connected && ts >= 16) {
        const wx = lotX + lotW - ts * 0.1;
        const wy = lotY + ts * 0.08;
        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(wx, wy, Math.max(4.5, ts * 0.14), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.font = `900 ${Math.max(8, Math.round(ts * 0.18))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', wx, wy + 0.5);
      }

      if ((d.overcrowdingTicks || 0) > 0 || isFailed) {
        const ratio = isFailed ? 1 : Math.min(1, d.overcrowdingTicks / limit);
        const pulse = 1 + (ratio > 0.55 ? Math.sin(this.activeAnimMs * 0.011) * 0.05 : 0);
        const ringR = ts * 0.88 * pulse;
        ctx.strokeStyle = ratio > 0.72 ? 'rgba(239, 68, 68, 0.35)' : 'rgba(245, 158, 11, 0.28)';
        ctx.lineWidth = Math.max(2.5, ts * 0.11);
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = ratio > 0.72 ? '#ef4444' : '#f59e0b';
        ctx.lineWidth = Math.max(2.8, ts * 0.12);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + ratio * Math.PI * 2);
        ctx.stroke();

        const badgeX = lotX + ts * 0.1;
        const badgeY = lotY + ts * 0.08;
        const br = Math.max(5.5, ts * 0.19);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(badgeX, badgeY, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = ratio > 0.72 ? '#ef4444' : '#d97706';
        ctx.beginPath();
        ctx.moveTo(badgeX, badgeY);
        ctx.arc(badgeX, badgeY, br * 0.82, -Math.PI * 0.5, -Math.PI * 0.5 + ratio * Math.PI * 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawHouses(ctx, houses, ts, theme, bldConn) {
    const dark = theme.isDark;
    for (const h of houses) {
      const col = theme.colors[h.color] || '#38bdf8';
      const darkCol = shadeHex(col, -40);
      const conn = bldConn.get(h.id) || { x: 1, y: 0 };
      const cx = (h.pos.x + 0.5) * ts;
      const cy = (h.pos.y + 0.5) * ts;
      const angle = Math.atan2(conn.y, conn.x);

      ctx.save();
      ctx.strokeStyle = theme.roadCasing;
      ctx.lineWidth = ts * 0.34;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + conn.x * ts * 0.52, cy + conn.y * ts * 0.52);
      ctx.stroke();
      ctx.strokeStyle = theme.road;
      ctx.lineWidth = ts * 0.23;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + conn.x * ts * 0.52, cy + conn.y * ts * 0.52);
      ctx.stroke();

      const hw = ts * 0.54;
      const hh = ts * 0.44;
      ctx.fillStyle = dark ? 'rgba(6, 10, 16, 0.46)' : 'rgba(35, 42, 52, 0.19)';
      ctx.save();
      ctx.translate(cx + ts * 0.06, cy + ts * 0.08);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.roundRect(-hw * 0.56, -hh * 0.5, hw, hh, ts * 0.09);
      ctx.fill();
      ctx.restore();

      ctx.translate(cx, cy);
      ctx.rotate(angle);
      const rx = -hw * 0.56;
      const ry = -hh * 0.5;
      ctx.fillStyle = col;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, ts * 0.04);
      ctx.beginPath();
      ctx.roundRect(rx, ry, hw, hh, ts * 0.09);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = darkCol;
      ctx.beginPath();
      ctx.roundRect(rx, 0, hw, hh * 0.5, [0, 0, ts * 0.08, ts * 0.08]);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = Math.max(0.9, ts * 0.024);
      ctx.beginPath();
      ctx.moveTo(rx + ts * 0.05, 0);
      ctx.lineTo(rx + hw - ts * 0.05, 0);
      ctx.stroke();

      for (let c = 0; c < Math.min(2, h.availableCars ?? 0); c++) {
        const carX = hw * 0.34;
        const carY = (c === 0 ? -1 : 1) * ts * 0.11;
        ctx.fillStyle = col;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(0.8, ts * 0.022);
        ctx.beginPath();
        ctx.roundRect(carX - ts * 0.09, carY - ts * 0.055, ts * 0.18, ts * 0.11, ts * 0.035);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      if (theme.showColorSymbols) {
        this.drawColorSymbol(ctx, theme.colorSymbols[h.color], cx, cy, ts * 0.1, '#ffffff');
      }
    }
  }

  getMotorwayArc(from, to, ts) {
    const fx = (from.x + 0.5) * ts;
    const fy = (from.y + 0.5) * ts;
    const tx = (to.x + 0.5) * ts;
    const ty = (to.y + 0.5) * ts;
    const ctrlX = (fx + tx) * 0.5;
    const ctrlY = (fy + ty) * 0.5 - Math.max(ts * 0.85, Math.hypot(tx - fx, ty - fy) * 0.16);
    return { fx, fy, tx, ty, ctrlX, ctrlY };
  }

  drawMotorways(ctx, motorways, ts, theme) {
    if (!motorways || motorways.length === 0) return;
    const dark = theme.isDark;
    for (const mw of motorways) {
      const { fx: ax, fy: ay, tx: bx, ty: by, ctrlX, ctrlY } = this.getMotorwayArc(mw.from, mw.to, ts);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = dark ? 'rgba(0, 0, 0, 0.48)' : 'rgba(20, 28, 38, 0.22)';
      ctx.lineWidth = ts * 0.54;
      ctx.beginPath();
      ctx.moveTo(ax, ay + ts * 0.14);
      ctx.quadraticCurveTo(ctrlX, ctrlY + ts * 0.2, bx, by + ts * 0.14);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = ts * 0.5;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(ctrlX, ctrlY, bx, by);
      ctx.stroke();

      ctx.strokeStyle = theme.motorway;
      ctx.lineWidth = ts * 0.37;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(ctrlX, ctrlY, bx, by);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = Math.max(1.2, ts * 0.045);
      ctx.setLineDash([ts * 0.18, ts * 0.16]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(ctrlX, ctrlY, bx, by);
      ctx.stroke();
      ctx.setLineDash([]);

      const sx = 0.25 * ax + 0.5 * ctrlX + 0.25 * bx;
      const sy = 0.25 * ay + 0.5 * ctrlY + 0.25 * by;
      const sr = Math.max(7.5, ts * 0.27);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(1.3, ts * 0.045);
      ctx.beginPath();
      ctx.roundRect(sx - sr, sy - sr * 0.78, sr * 2, sr * 1.56, sr * 0.38);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = `900 ${Math.max(8, Math.round(ts * 0.24))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(mw.number || String(mw.id || '').replace(/\D+/g, '') || '1'), sx, sy + 0.5);
      ctx.restore();
    }
  }

  drawActiveTransits(ctx, transits, ts) {
    if (!transits || transits.length === 0) return;
    for (const tr of transits) {
      const occ = tr.occupiedTiles || [];
      if (occ.length === 0) continue;
      for (let i = 0; i < occ.length; i++) {
        const cur = occ[i];
        const next = occ[Math.min(occ.length - 1, i + 1)];
        const prev = occ[Math.max(0, i - 1)];
        const px = (cur.x + 0.5) * ts;
        const py = (cur.y + 0.5) * ts;
        const ang = Math.atan2(next.y - prev.y, next.x - prev.x);
        const isHead = cur.x === tr.headPos?.x && cur.y === tr.headPos?.y;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        if (tr.kind === 'rail') {
          ctx.fillStyle = isHead ? '#f8fafc' : '#cbd5e1';
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = Math.max(1.1, ts * 0.035);
          ctx.beginPath();
          ctx.roundRect(-ts * 0.38, -ts * 0.13, ts * 0.76, ts * 0.26, ts * 0.07);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#0284c7';
          ctx.lineWidth = Math.max(1.2, ts * 0.04);
          ctx.beginPath();
          ctx.moveTo(ts * 0.34, 0);
          ctx.lineTo(-ts * 0.26, -ts * 0.16);
          ctx.lineTo(-ts * 0.26, ts * 0.16);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  computeCarPoses(obs, ts, subTickAlpha, carTraceAvailable, isDiagonalFn) {
    if (!carTraceAvailable) {
      this.lastRenderedCars = [];
      return [];
    }
    const poses = this.carMotion.samplePoses(obs, subTickAlpha, ts, {
      isDiagonalRoad: isDiagonalFn,
      getMotorwayArc: (from, to, tileSize) => this.getMotorwayArc(from, to, tileSize),
      laneOffsetFrac: 0.072,
    });
    this.lastRenderedCars = poses;
    return poses;
  }

  drawPoseList(ctx, poses, ts, theme) {
    const carLen = Math.max(6.2, ts * 0.31);
    const carWid = Math.max(4.0, ts * 0.195);
    for (const pose of poses) {
      const col = theme.colors[pose.color] || '#38bdf8';
      ctx.save();
      if (pose.fadeAlpha !== undefined) ctx.globalAlpha = pose.fadeAlpha;
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.angle);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.roundRect(-carLen * 0.5 + 0.8, -carWid * 0.5 + 1.4, carLen, carWid, carWid * 0.44);
      ctx.fill();

      ctx.fillStyle = col;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(0.85, ts * 0.025);
      ctx.beginPath();
      ctx.roundRect(-carLen * 0.5, -carWid * 0.5, carLen, carWid, carWid * 0.44);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
      ctx.beginPath();
      ctx.roundRect(-carLen * 0.08, -carWid * 0.33, carLen * 0.32, carWid * 0.66, carWid * 0.2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawRouteAvailabilityOverlay(ctx, obs, ts, theme, routeSummary) {
    if (!this.showRouteOverlay || !routeSummary) return;
    ctx.save();
    for (const pair of routeSummary.sampleLinks || []) {
      const col = theme.colors[pair.color] || '#38bdf8';
      const ax = (pair.from.x + 0.5) * ts;
      const ay = (pair.from.y + 0.5) * ts;
      const bx = (pair.to.x + 0.5) * ts;
      const by = (pair.to.y + 0.5) * ts;
      ctx.strokeStyle = pair.connected ? col : '#ef4444';
      ctx.globalAlpha = pair.connected ? 0.45 : 0.78;
      ctx.lineWidth = Math.max(1.5, ts * 0.055);
      ctx.setLineDash(pair.connected ? [ts * 0.16, ts * 0.14] : [ts * 0.08, ts * 0.1]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawColorSymbol(ctx, symbol, cx, cy, r, strokeCol) {
    ctx.save();
    ctx.strokeStyle = strokeCol;
    ctx.fillStyle = strokeCol;
    ctx.lineWidth = Math.max(1.2, r * 0.3);
    ctx.beginPath();
    if (symbol === 'circle_dot') {
      ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    } else if (symbol === 'triangle') {
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r * 0.9, cy + r * 0.75);
      ctx.lineTo(cx - r * 0.9, cy + r * 0.75);
      ctx.closePath();
      ctx.stroke();
    } else if (symbol === 'diamond') {
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
      ctx.stroke();
    } else if (symbol === 'star') {
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3;
        ctx.moveTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r);
        ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.stroke();
    } else {
      ctx.moveTo(cx - r, cy);
      ctx.lineTo(cx + r, cy);
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx, cy + r);
      ctx.stroke();
    }
    ctx.restore();
  }

  render(framePkg, nowMs = performance.now(), subTickAlpha = 0, isPaused = false) {
    this.activeAnimMs = nowMs;
    const obs = framePkg.obs;
    const theme = this.getPalette();
    this.resizeAndFrame(obs, nowMs, isPaused);
    const ctx = this.ctx;
    const ts = this.tileSize;

    ctx.fillStyle = theme.land;
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    const tileMap = new Map();
    for (const t of obs.tiles) tileMap.set(tileKey(t.pos), t);
    const bldConn = computeBuildingConnections(obs, tileMap, framePkg.isDiagonalFn);
    const allPoses = this.computeCarPoses(obs, ts, subTickAlpha, framePkg.carTraceAvailable, framePkg.isDiagonalFn);
    const groundPoses = allPoses.filter((p) => !p.onMotorway);
    const motorwayPoses = allPoses.filter((p) => p.onMotorway);

    ctx.save();
    ctx.translate(this.originX, this.originY);
    drawGeography(ctx, obs.tiles, tileMap, obs.width, obs.height, ts, theme, this.cssWidth, this.cssHeight);
    drawTransitLines(ctx, obs.transitLines, ts, theme);
    drawRoads(ctx, obs, tileMap, ts, theme, bldConn, framePkg.isDiagonalFn, framePkg.roadDirsFn);
    this.drawRouteAvailabilityOverlay(ctx, obs, ts, theme, framePkg.routeSummary);
    this.drawDestinations(ctx, obs, ts, theme, bldConn, framePkg.routeSummary?.destConnectedMap);
    this.drawHouses(ctx, obs.houses, ts, theme, bldConn);
    this.drawActiveTransits(ctx, obs.activeTransits, ts);
    this.drawPoseList(ctx, groundPoses, ts, theme);
    this.drawMotorways(ctx, obs.motorways, ts, theme);
    this.drawPoseList(ctx, motorwayPoses, ts, theme);
    ctx.restore();
  }
}
