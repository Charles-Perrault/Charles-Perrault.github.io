(function () {
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(window.location.search);

  const RL_LABELS = {
    'neat_ord14_id17623_vs_rlbot_boosthog_seed801.replay.json': {
      label: 'ord:14 Champion id17623 vs BoostHog (2-0)',
      badge: 'ORD:14 ARCHIVED MATCH • ID17623 VS BOOSTHOG',
    },
    'neat_ord14_id17623_vs_rlbot_beast_seed801.replay.json': {
      label: 'ord:14 Champion id17623 vs Beast (0-1)',
      badge: 'ORD:14 ARCHIVED MATCH • ID17623 VS BEAST',
    },
    'neat_ord15_evolved_vs_rlbot_beast_seed901.replay.json': {
      label: 'ord:15 Evolved id23533 vs Beast (1-0)',
      badge: 'ORD:15 ARCHIVED MATCH • EVOLVED VS BEAST',
    },
    'neat_ord16_first_strict_aerial_hit.replay.json': {
      label: 'Train Seed 31004: Actual Strict-Aerial Hit (1 touch)',
      badge: 'TRAIN SEED 31004 • ACTUAL STRICT-AERIAL HIT (1 TOUCH)',
    },
    'neat_ord16_showcase_juggle_id28004.replay.json': {
      label: 'Held-Out Seed 48306: Juggle (Strict Aerial + 2nd Touch)',
      badge: 'HELD-OUT SEED 48306 • JUGGLE (STRICT AERIAL + 2ND TOUCH)',
    },
    'neat_ord16_showcase_aerial_id28004.replay.json': {
      label: 'Seed 48102: Attempted High-Aerial Miss / Recovery (0 touches)',
      badge: 'SEED 48102 • HIGH-AERIAL MISS / RECOVERY (0 TOUCHES)',
    },
    'neat_ord16_first_genuine_controlled_juggle.replay.json': {
      label: 'Train Seed 31103: Controlled Juggle (14 touches)',
      badge: 'TRAIN SEED 31103 • CONTROLLED JUGGLE (14 TOUCHES)',
      lineage: 'PURE RANDOM-INIT NEAT',
    },
    'branch_a_ord30_id641055_vs_id17623_canonical_kickoff_seed432012.replay.json': {
      label: 'ord:30 Branch A id641055 vs id17623 (2-0, Seed 432012)',
      badge: 'ORD:30 BRANCH A • ID641055 VS ID17623 (2-0)',
      lineage: 'WEIGHT-SPACE SEEDED + NEAT (BRANCH A)',
    },
    'branch_b_ord30_sk_id320964_unseen_juggle_carry.replay.json': {
      label: 'ord:30 Branch B id320964 Unseen Juggle Carry (Seed 438310)',
      badge: 'ORD:30 BRANCH B • UNSEEN JUGGLE CARRY',
      lineage: 'SKILL-SEEDED + NEAT (BRANCH B)',
    },
    'branch_a_ord31_id641240_vs_id17623_aerial_lob_transition_seed472126.replay.json': {
      label: 'ord:31 Branch A id641240 vs id17623 (Aerial Lob, Seed 472126)',
      badge: 'ORD:31 BRANCH A • ID641240 VS ID17623',
      lineage: 'WEIGHT-SPACE SEEDED + NEAT (BRANCH A)',
    },
    'branch_b_ord31_sk_id321067_unseen_juggle_carry.replay.json': {
      label: 'ord:31 Branch B id321067 Unseen Juggle Carry',
      badge: 'ORD:31 BRANCH B • UNSEEN JUGGLE CARRY',
      lineage: 'SKILL-SEEDED + NEAT (BRANCH B)',
    },
  };

  const state = {
    tab: ['rl', 'srb2', 'br'].includes(params.get('tab')) ? params.get('tab') : 'rl',
    rlSummary: null, rlReplay: null, rlReplayName: null, rlFrame: 0, rlPlaying: true, rlSpeed: 1, rlCam: 'broadcast', rlAccum: 0, rlGen: 940, rlMaxGen: 940, rlReqId: 0,
    srb2: null, srb2TraceKey: 'best', srb2Idx: 0, srb2Playing: true, srb2Speed: 1, srb2Accum: 0, srb2Gen: 149, srb2MaxGen: 296, srb2BestGen: 149, srb2Unavail: false,
    brSummary: null, brReplays: [], brReplay: null, brIdx: 0, brPlaying: true, brSpeed: 1, brAccum: 0, brGen: 16,
    lastTs: performance.now(),
  };

  function setTab(t) {
    state.tab = t;
    [['tabRL', 'paneRL', 'rl'], ['tabSRB2', 'paneSRB2', 'srb2'], ['tabBR', 'paneBR', 'br']].forEach(([b, p, k]) => {
      $(b).classList.toggle('active', t === k);
      $(b).setAttribute('aria-selected', String(t === k));
      $(p).classList.toggle('hidden', t !== k);
    });
    if (t === 'rl') { drawRLFitness(); drawRLCommon(); }
    if (t === 'srb2') { drawSrb2Hist(); renderSrb2Trace(); }
    if (t === 'br') { drawBrHist(); renderBrFrame(); }
  }
  $('tabRL').onclick = () => setTab('rl');
  $('tabSRB2').onclick = () => setTab('srb2');
  $('tabBR').onclick = () => setTab('br');

  const customRenderers = { rl: null, srb2: null, br: null };
  window.NEATS_SHOWCASE = {
    registerRenderer(key, fn) { if (key in customRenderers) customRenderers[key] = fn; },
    getState: () => state,
  };

  // ================= 1. ROCKET LEAGUE 3D SOLID ARENA =================
  const rlCanvas = $('rlStage');
  let rlCtx = null;
  let rlStage3D = null;
  let rlStage3DInitTried = false;
  const NEAR = 65;

  function makeCam(pos, target, w, h) {
    const fx = target[0] - pos[0], fy = target[1] - pos[1], fz = target[2] - pos[2];
    const fl = Math.hypot(fx, fy, fz) || 1;
    const F = [fx / fl, fy / fl, fz / fl];
    const rx = F[1], ry = -F[0], rl = Math.hypot(rx, ry) || 1;
    const R = [rx / rl, ry / rl, 0];
    const U = [R[1] * F[2], -R[0] * F[2], R[0] * F[1] - R[1] * F[0]];
    return { pos, F, R, U, w, h, fov: Math.min(w, h) * 0.94 };
  }
  function toCam(pt, c) {
    const dx = pt[0] - c.pos[0], dy = pt[1] - c.pos[1], dz = pt[2] - c.pos[2];
    return [dx * c.R[0] + dy * c.R[1], dx * c.U[0] + dy * c.U[1] + dz * c.U[2], dx * c.F[0] + dy * c.F[1] + dz * c.F[2]];
  }
  function proj(v, c) { return [c.w * 0.5 + (v[0] / v[2]) * c.fov, c.h * 0.5 - (v[1] / v[2]) * c.fov, v[2]]; }
  function projPt(pt, c) { const v = toCam(pt, c); return v[2] < NEAR ? null : proj(v, c); }
  function fillPoly(pts, c, fill, stroke, lw = 1) {
    const cp = pts.map((p) => toCam(p, c)), out = [];
    for (let i = 0; i < cp.length; i++) {
      const a = cp[i], b = cp[(i + 1) % cp.length];
      if (a[2] >= NEAR) out.push(a);
      if ((a[2] >= NEAR) !== (b[2] >= NEAR)) {
        const t = (NEAR - a[2]) / (b[2] - a[2]);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]);
      }
    }
    if (out.length < 3) return;
    const p2 = out.map((v) => proj(v, c));
    rlCtx.beginPath(); rlCtx.moveTo(p2[0][0], p2[0][1]);
    for (let i = 1; i < p2.length; i++) rlCtx.lineTo(p2[i][0], p2[i][1]);
    rlCtx.closePath();
    if (fill) { rlCtx.fillStyle = fill; rlCtx.fill(); }
    if (stroke) { rlCtx.strokeStyle = stroke; rlCtx.lineWidth = lw; rlCtx.stroke(); }
  }
  function line3D(a, b, c, col, lw = 1.5) {
    let ca = toCam(a, c), cb = toCam(b, c);
    if (ca[2] < NEAR && cb[2] < NEAR) return;
    if (ca[2] < NEAR) { const t = (NEAR - ca[2]) / (cb[2] - ca[2]); ca = [ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, NEAR]; }
    else if (cb[2] < NEAR) { const t = (NEAR - cb[2]) / (ca[2] - cb[2]); cb = [cb[0] + (ca[0] - cb[0]) * t, cb[1] + (ca[1] - cb[1]) * t, NEAR]; }
    const pa = proj(ca, c), pb = proj(cb, c);
    rlCtx.strokeStyle = col; rlCtx.lineWidth = lw; rlCtx.beginPath(); rlCtx.moveTo(pa[0], pa[1]); rlCtx.lineTo(pb[0], pb[1]); rlCtx.stroke();
  }
  function shade(rgb, f) {
    const k = Math.max(0.3, Math.min(1.2, f));
    return `rgb(${Math.min(255, Math.round(rgb[0] * k))},${Math.min(255, Math.round(rgb[1] * k))},${Math.min(255, Math.round(rgb[2] * k))})`;
  }

  function drawCar(car, teamRgb, accRgb, cam) {
    const p = car.p;
    let fx = car.f[0], fy = car.f[1], fz = car.f[2]; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    let ux = car.u[0], uy = car.u[1], uz = car.u[2]; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    let rx = fy * uz - fz * uy, ry = fz * ux - fx * uz, rz = fx * uy - fy * ux; const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    ux = ry * fz - rz * fy; uy = rz * fx - rx * fz; uz = rx * fy - ry * fx;
    const W3 = (lx, ly, lz) => [p[0] + fx * lx + rx * ly + ux * lz, p[1] + fy * lx + ry * ly + uy * lz, p[2] + fz * lx + rz * ly + uz * lz];
    const alt = Math.max(0, p[2] - 17), sc = 1 + alt * 0.0004;
    fillPoly([
      [p[0] + (fx * 70 + rx * 46) * sc, p[1] + (fy * 70 + ry * 46) * sc, 3],
      [p[0] + (fx * 70 - rx * 46) * sc, p[1] + (fy * 70 - ry * 46) * sc, 3],
      [p[0] + (-fx * 64 - rx * 46) * sc, p[1] + (-fy * 64 - ry * 46) * sc, 3],
      [p[0] + (-fx * 64 + rx * 46) * sc, p[1] + (-fy * 64 + ry * 46) * sc, 3],
    ], cam, `rgba(4,9,18,${Math.max(0.12, 0.42 - alt * 0.0005).toFixed(2)})`, null);

    const Lf = 68, Lb = -62, W = 44, Zb = -10, Zm = 14, Zf = 6, Crf = 16, Crb = -38, Cw = 33, Zt = 34;
    const items = [];
    const q = (a, b, c, d, rgb) => {
      const wa = W3(...a), wb = W3(...b), wc = W3(...c), wd = W3(...d);
      const e1 = [wb[0] - wa[0], wb[1] - wa[1], wb[2] - wa[2]], e2 = [wc[0] - wa[0], wc[1] - wa[1], wc[2] - wa[2]];
      const nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
      const nl = Math.hypot(nx, ny, nz) || 1;
      const sh = 0.58 + 0.48 * Math.abs((-0.35 * nx - 0.25 * ny + 0.9 * nz) / nl);
      const ctr = [(wa[0] + wb[0] + wc[0] + wd[0]) * 0.25, (wa[1] + wb[1] + wc[1] + wd[1]) * 0.25, (wa[2] + wb[2] + wc[2] + wd[2]) * 0.25];
      items.push({ t: 'f', d: toCam(ctr, cam)[2], pts: [wa, wb, wc, wd], fill: shade(rgb, sh) });
    };
    q([Lf, -W * 0.86, Zf], [Lf, W * 0.86, Zf], [Crf + 12, W, Zm], [Crf + 12, -W, Zm], teamRgb);
    q([Crb, -W, Zm], [Crb, W, Zm], [Lb, W * 0.94, Zm + 4], [Lb, -W * 0.94, Zm + 4], teamRgb);
    q([Lf, -W * 0.86, Zb], [Lf, -W * 0.86, Zf], [Crf + 12, -W, Zm], [Lb, -W * 0.94, Zb], teamRgb);
    q([Lf, W * 0.86, Zb], [Lf, W * 0.86, Zf], [Crf + 12, W, Zm], [Lb, W * 0.94, Zb], teamRgb);
    q([Crf, -Cw, Zt], [Crf, Cw, Zt], [Crb, Cw, Zt], [Crb, -Cw, Zt], accRgb);
    q([Crf + 12, -W * 0.9, Zm], [Crf + 12, W * 0.9, Zm], [Crf, Cw, Zt], [Crf, -Cw, Zt], [18, 28, 46]);
    q([Lb - 6, -W * 0.96, Zm + 16], [Lb - 6, W * 0.96, Zm + 16], [Lb + 8, W * 0.96, Zm + 14], [Lb + 8, -W * 0.96, Zm + 14], accRgb);
    [[40, -W - 5, -4], [40, W + 5, -4], [-38, -W - 5, -4], [-38, W + 5, -4]].forEach(([wx, wy, wz]) => {
      const c = toCam(W3(wx, wy, wz), cam);
      if (c[2] >= NEAR) items.push({ t: 'w', d: c[2], p2: proj(c, cam) });
    });
    items.sort((a, b) => b.d - a.d);
    items.forEach((it) => {
      if (it.t === 'f') fillPoly(it.pts, cam, it.fill, 'rgba(10,16,28,0.65)', 0.9);
      else {
        const r = Math.max(2.4, (18 * cam.fov) / it.p2[2]);
        rlCtx.fillStyle = '#0f172a'; rlCtx.beginPath(); rlCtx.arc(it.p2[0], it.p2[1], r, 0, Math.PI * 2); rlCtx.fill();
        rlCtx.fillStyle = '#cbd5e1'; rlCtx.beginPath(); rlCtx.arc(it.p2[0], it.p2[1], r * 0.42, 0, Math.PI * 2); rlCtx.fill();
      }
    });
    if (car.ctrl && car.ctrl[6] && car.boost > 0) {
      line3D(W3(Lb - 4, 0, Zm - 3), W3(Lb - 110, 0, Zm - 3), cam, '#f97316', 6.5);
      line3D(W3(Lb - 4, 0, Zm - 3), W3(Lb - 72, 0, Zm - 3), cam, '#fef08a', 3.2);
    }
  }

  function drawBall(ball, rad, cam) {
    const bp3 = ball.p, sh = projPt([bp3[0], bp3[1], 3], cam);
    if (sh) {
      const r = Math.max(3, (rad * 0.9 * cam.fov) / sh[2]);
      rlCtx.fillStyle = 'rgba(3,7,14,0.42)'; rlCtx.beginPath(); rlCtx.ellipse(sh[0], sh[1], r, r * 0.55, 0, 0, Math.PI * 2); rlCtx.fill();
      rlCtx.strokeStyle = 'rgba(248,250,252,0.5)'; rlCtx.lineWidth = 1.2; rlCtx.stroke();
    }
    const bp = projPt(bp3, cam); if (!bp) return;
    const br = Math.max(5, (rad * cam.fov) / bp[2]);
    const g = rlCtx.createRadialGradient(bp[0] - br * 0.3, bp[1] - br * 0.3, br * 0.1, bp[0], bp[1], br);
    g.addColorStop(0, '#fff'); g.addColorStop(0.6, '#cbd5e1'); g.addColorStop(1, '#334155');
    rlCtx.fillStyle = g; rlCtx.beginPath(); rlCtx.arc(bp[0], bp[1], br, 0, Math.PI * 2); rlCtx.fill();
  }

  function renderRLFrame(dt = 1 / 60) {
    if (state.tab !== 'rl') return;
    const r = state.rlReplay; if (!r || !r.frames || !r.frames.length) return;
    const f = r.frames[state.rlFrame], ar = r.arena;
    $('blueScore').textContent = f.score[0]; $('orangeScore').textContent = f.score[1];
    $('clockText').textContent = `${f.t.toFixed(2)}s`;
    $('rlFrameLabel').textContent = `${state.rlFrame} / ${r.frames.length - 1}`;
    $('rlScrubber').value = state.rlFrame;
    $('ballSpd').textContent = `${Math.round(Math.hypot(...f.ball.v))} uu/s`;
    $('bBoostTxt').textContent = Math.round(f.blue.boost); $('bBoostBar').style.width = `${f.blue.boost}%`;
    $('oBoostTxt').textContent = Math.round(f.orange.boost); $('oBoostBar').style.width = `${f.orange.boost}%`;
    const ban = $('eventBanner');
    if (f.ev && f.ev.startsWith('goal_')) { ban.textContent = f.ev === 'goal_blue' ? 'BLUE GOAL!' : 'ORANGE GOAL!'; ban.classList.add('show'); }
    else ban.classList.remove('show');

    const subAlpha = state.rlPlaying ? Math.min(1, state.rlAccum * 15) : 0;
    if (customRenderers.rl) {
      customRenderers.rl(rlCanvas, { replay: r, frameIdx: state.rlFrame, subAlpha, camMode: state.rlCam, dt });
      return;
    }
    if (!rlStage3DInitTried && typeof window.createRLStage3D === 'function') {
      rlStage3DInitTried = true;
      try { rlStage3D = window.createRLStage3D(rlCanvas); } catch (e) { rlStage3D = null; }
    }
    if (rlStage3D) {
      rlStage3D.render(r, state.rlFrame, subAlpha, state.rlCam, dt);
      return;
    }
    if (!rlCtx) rlCtx = rlCanvas.getContext('2d');
    if (!rlCtx) return;
    const dpr = window.devicePixelRatio || 1, w = rlCanvas.clientWidth, h = rlCanvas.clientHeight;
    if (!w || !h) return;
    if (rlCanvas.width !== Math.round(w * dpr) || rlCanvas.height !== Math.round(h * dpr)) { rlCanvas.width = Math.round(w * dpr); rlCanvas.height = Math.round(h * dpr); }
    rlCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sky = rlCtx.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#091224'); sky.addColorStop(0.5, '#11223e'); sky.addColorStop(1, '#08101e');
    rlCtx.fillStyle = sky; rlCtx.fillRect(0, 0, w, h);
    const ex = ar.extent_x, ey = ar.extent_y, cb = ar.corner_bevel, gw = ar.goal_half_width, gh = ar.goal_height, gd = ar.goal_depth, brad = ar.ball_radius || 91.25;

    const perim = [[ex - cb, -ey], [ex, -ey + cb], [ex, ey - cb], [ex - cb, ey], [-ex + cb, ey], [-ex, ey - cb], [-ex, -ey + cb], [-ex + cb, -ey]];
    if (state.rlCam === 'top') {
      const sc = Math.min((w - 60) / (ex * 2), (h - 70) / ((ey + gd) * 2));
      const tx = (x) => w * 0.5 + x * sc, ty = (y) => h * 0.5 + 14 - y * sc;
      rlCtx.fillStyle = '#1b5e35'; rlCtx.beginPath();
      perim.forEach((p, i) => i ? rlCtx.lineTo(tx(p[0]), ty(p[1])) : rlCtx.moveTo(tx(p[0]), ty(p[1]))); rlCtx.closePath(); rlCtx.fill();
      rlCtx.strokeStyle = '#e2e8f0'; rlCtx.lineWidth = 2; rlCtx.stroke();
      rlCtx.strokeStyle = '#3b82f6'; rlCtx.strokeRect(tx(-gw), ty(-ey), gw * 2 * sc, gd * sc);
      rlCtx.strokeStyle = '#f97316'; rlCtx.strokeRect(tx(-gw), ty(ey + gd), gw * 2 * sc, gd * sc);
      const c2 = (car, col) => { rlCtx.save(); rlCtx.translate(tx(car.p[0]), ty(car.p[1])); rlCtx.rotate(Math.atan2(-car.f[1], car.f[0])); rlCtx.fillStyle = col; rlCtx.fillRect(-62 * sc, -44 * sc, 130 * sc, 88 * sc); rlCtx.restore(); };
      c2(f.blue, '#3b82f6'); c2(f.orange, '#f97316');
      rlCtx.fillStyle = '#fff'; rlCtx.beginPath(); rlCtx.arc(tx(f.ball.p[0]), ty(f.ball.p[1]), Math.max(5, brad * sc), 0, Math.PI * 2); rlCtx.fill();
      return;
    }
    let camPos = [-5250, f.ball.p[1] * 0.34, 2400], camTgt = [f.ball.p[0] * 0.38, f.ball.p[1] * 0.52, 230];
    if (state.rlCam === 'blue') {
      const c = f.blue, dx = f.ball.p[0] - c.p[0], dy = f.ball.p[1] - c.p[1], dl = Math.hypot(dx, dy) || 1;
      camPos = [c.p[0] - (dx / dl) * 640, c.p[1] - (dy / dl) * 640, Math.max(195, c.p[2] + 245)];
      camTgt = [c.p[0] * 0.45 + f.ball.p[0] * 0.55, c.p[1] * 0.45 + f.ball.p[1] * 0.55, Math.max(95, f.ball.p[2] * 0.55 + 80)];
    }
    const cam = makeCam(camPos, camTgt, w, h);
    fillPoly(perim.map((p) => [p[0], p[1], 0]), cam, '#1c5d34', null);
    line3D([-ex, 0, 1.5], [ex, 0, 1.5], cam, 'rgba(248,250,252,0.65)', 2);
    for (let i = 0; i < perim.length; i++) {
      const a = perim[i], b = perim[(i + 1) % perim.length];
      const mx = (a[0] + b[0]) * 0.5, my = (a[1] + b[1]) * 0.5;
      const nearSide = (-(b[1] - a[1]) * (camPos[0] - mx) + (b[0] - a[0]) * (camPos[1] - my)) < 0;
      fillPoly([[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], 420], [a[0], a[1], 420]], cam, nearSide ? 'rgba(30,41,59,0.14)' : 'rgba(30,41,59,0.72)', 'rgba(148,163,184,0.32)', 1);
      line3D([a[0], a[1], 1.5], [b[0], b[1], 1.5], cam, 'rgba(248,250,252,0.52)', 1.6);
    }
    [[-1, '#3b82f6', 'rgba(30,64,175,0.42)'], [1, '#f97316', 'rgba(154,52,18,0.42)']].forEach(([s, col, net]) => {
      const y0 = s * ey, y1 = s * (ey + gd);
      fillPoly([[-gw, y1, 0], [gw, y1, 0], [gw, y1, gh], [-gw, y1, gh]], cam, net, col, 1.2);
      line3D([-gw, y0, 0], [-gw, y0, gh], cam, col, 3.5); line3D([gw, y0, 0], [gw, y0, gh], cam, col, 3.5); line3D([-gw, y0, gh], [gw, y0, gh], cam, col, 3.5);
    });
    (ar.boost_pads || []).forEach((pad, idx) => {
      const p2 = projPt([pad.x, pad.y, 10], cam); if (!p2) return;
      const rad = Math.max(2.2, ((pad.big ? 90 : 45) * cam.fov) / p2[2]);
      rlCtx.fillStyle = (f.pads & (1 << idx)) ? '#facc15' : '#334155';
      rlCtx.beginPath(); rlCtx.arc(p2[0], p2[1], rad, 0, Math.PI * 2); rlCtx.fill();
    });
    if (f.blue.p[2] > 90) line3D([f.blue.p[0], f.blue.p[1], 2], f.blue.p, cam, 'rgba(96,165,250,0.45)', 1.4);
    if (f.ball.p[2] > 180) line3D([f.ball.p[0], f.ball.p[1], 2], f.ball.p, cam, 'rgba(226,232,240,0.35)', 1.2);
    [{ k: 'b', d: toCam(f.blue.p, cam)[2] }, { k: 'o', d: toCam(f.orange.p, cam)[2] }, { k: 'ball', d: toCam(f.ball.p, cam)[2] }]
      .sort((a, b) => b.d - a.d).forEach((e) => {
        if (e.k === 'b') drawCar(f.blue, [37, 99, 235], [96, 165, 250], cam);
        else if (e.k === 'o') drawCar(f.orange, [234, 88, 12], [251, 146, 60], cam);
        else drawBall(f.ball, brad, cam);
      });
  }

  async function loadRLReplay(fn) {
    if (!fn) return;
    const reqId = ++state.rlReqId;
    const res = await fetch('data/rl_replays/' + encodeURIComponent(fn));
    if (!res.ok || reqId !== state.rlReqId) return;
    const data = await res.json();
    if (reqId !== state.rlReqId) return;
    state.rlReplay = data; state.rlReplayName = fn; state.rlFrame = 0; state.rlAccum = 0;
    const ml = RL_LABELS[fn];
    $('rlSourceBadge').textContent = ml ? ml.badge : 'ARCHIVED REPLAY';
    const linEl = $('rlLineageBadge');
    if (linEl) {
      const lin = (ml && ml.lineage) || 'PURE RANDOM-INIT NEAT';
      linEl.textContent = lin;
      linEl.className = lin.startsWith('PURE') ? 'badge b-ckpt' : 'badge b-val';
    }
    $('blueName').textContent = (data.match && data.match.blue_name) || 'BLUE';
    $('orangeName').textContent = (data.match && data.match.orange_name) || 'ORANGE';
    $('metaSeed').textContent = data.match ? data.match.seed : '-';
    if ($('rlReplaySelect').value !== fn) $('rlReplaySelect').value = fn;
    const maxF = Math.max(0, (data.frames ? data.frames.length : 1) - 1);
    $('rlScrubber').max = maxF; $('rlScrubber').value = 0;
    const strip = $('rlEventsStrip'); strip.innerHTML = '';
    (data.events || []).forEach((ev) => {
      const dot = document.createElement('div'); dot.className = 'ev-dot';
      dot.style.left = `${(ev.frame / Math.max(1, maxF)) * 100}%`;
      dot.style.background = ev.type === 'goal_blue' ? '#3b82f6' : ev.type === 'goal_orange' ? '#f97316' : (ev.type === 'strict_aerial_hit' ? '#22d3ee' : ev.type === 'verified_juggle_chain_2' ? '#a855f7' : '#facc15');
      dot.title = `${ev.type} @ ${ev.t}s`; dot.onclick = () => { state.rlFrame = ev.frame; };
      strip.appendChild(dot);
    });
  }

  // ================= ROCKET LEAGUE CHARTS & CONTROLS =================
  function drawRLFitness() {
    const s = state.rlSummary, c = $('rlFitnessChart'); if (!s || !c) return;
    const gens = s.generations || []; if (!gens.length) return;
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const pad = { l: 42, r: 14, t: 22, b: 24 }, pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const minG = gens[0].g, maxG = gens[gens.length - 1].g || 1;
    let minY = Infinity, maxY = -Infinity;
    gens.forEach((r) => [r.bf, r.be, r.mf].forEach((v) => { if (typeof v === 'number') { if (v < minY) minY = v; if (v > maxY) maxY = v; } }));
    const sp = Math.max(1, maxY - minY); minY -= sp * 0.08; maxY += sp * 0.08;
    const xOf = (gv) => pad.l + ((gv - minG) / Math.max(1, maxG - minG)) * pw;
    const yOf = (v) => pad.t + (1 - (v - minY) / (maxY - minY)) * ph;

    (s.curriculum_boundaries || []).forEach((b, i) => {
      const x = xOf(b.generation);
      if (i > 0) { g.strokeStyle = 'rgba(245,158,11,0.5)'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(x, pad.t); g.lineTo(x, h - pad.b); g.stroke(); g.setLineDash([]); }
      g.fillStyle = '#fcd34d'; g.font = '9px system-ui'; g.fillText(b.run_id.replace('neat_', ''), x + 2, pad.t - 6);
    });
    const series = (k, col, lw) => {
      g.strokeStyle = col; g.lineWidth = lw; let prev = null, open = false;
      gens.forEach((r) => {
        if (typeof r[k] !== 'number') return;
        const x = xOf(r.g), y = yOf(r[k]);
        if (!open || r.r !== prev) { if (open) g.stroke(); g.beginPath(); g.moveTo(x, y); open = true; } else g.lineTo(x, y);
        prev = r.r;
      }); if (open) g.stroke();
    };
    series('mf', '#64748b', 1.1); series('bf', '#38bdf8', 1.6); series('be', '#22c55e', 1.3);
    const cx = xOf(state.rlGen); g.strokeStyle = 'rgba(248,250,252,0.75)'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(cx, pad.t); g.lineTo(cx, h - pad.b); g.stroke(); g.setLineDash([]);
  }

  function drawRLCommon() {
    const s = state.rlSummary, c = $('rlCommonChart'); if (!s || !c) return;
    const rows = s.common_eval_series || []; if (!rows.length) return;
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const pad = { l: 40, r: 16, t: 16, b: 24 }, pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const xAt = (i) => pad.l + (rows.length <= 1 ? pw * 0.5 : (i / (rows.length - 1)) * pw);
    const yAt = (v) => pad.t + (1 - Math.max(0, Math.min(1, v))) * ph;
    g.strokeStyle = '#1b2942'; g.font = '10px system-ui'; g.fillStyle = '#94a3b8';
    [0, 0.5, 1].forEach((v) => { const y = yAt(v); g.beginPath(); g.moveTo(pad.l, y); g.lineTo(w - pad.r, y); g.stroke(); g.fillText(`${Math.round(v * 100)}%`, 6, y + 3); });
    g.strokeStyle = '#22c55e'; g.lineWidth = 2; g.beginPath();
    rows.forEach((r, i) => { const x = xAt(i), y = yAt(r.score_rate || 0); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    rows.forEach((r, i) => { g.fillStyle = '#22c55e'; g.beginPath(); g.arc(xAt(i), yAt(r.score_rate || 0), 3, 0, Math.PI * 2); g.fill(); });
  }

  function selectRLGen(gv) {
    const gens = (state.rlSummary && state.rlSummary.generations) || []; if (!gens.length) return;
    const row = gens.find((r) => r.g === gv) || gens[gens.length - 1];
    state.rlGen = row.g; $('rlGenSlider').value = row.g; $('rlGenBadge').textContent = `Gen ${row.g} (${row.r})`;
    $('rlGenInfoGrid').innerHTML = [
      ['Best Fitness', row.bf != null ? row.bf.toFixed(2) : '-'],
      ['Win Rate', row.wr != null ? (row.wr * 100).toFixed(1) + '%' : '-'],
      ['Hidden / Edges', `${row.h ?? '-'} / ${row.e ?? '-'}`],
      ['Artifact', row.ck ? 'Checkpoint' : 'Metrics-Only'],
    ].map(([k, v]) => `<div class="mini-box"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');
    drawRLFitness();
  }

  $('rlPlayBtn').onclick = () => { state.rlPlaying = !state.rlPlaying; $('rlPlayBtn').textContent = state.rlPlaying ? 'Pause' : 'Play'; };
  $('rlPrevBtn').onclick = () => { if (!state.rlReplay) return; state.rlPlaying = false; state.rlAccum = 0; $('rlPlayBtn').textContent = 'Play'; state.rlFrame = (state.rlFrame - 1 + state.rlReplay.frames.length) % state.rlReplay.frames.length; renderRLFrame(0); };
  $('rlNextBtn').onclick = () => { if (!state.rlReplay) return; state.rlPlaying = false; state.rlAccum = 0; $('rlPlayBtn').textContent = 'Play'; state.rlFrame = (state.rlFrame + 1) % state.rlReplay.frames.length; renderRLFrame(0); };
  $('rlScrubber').oninput = (e) => { state.rlFrame = parseInt(e.target.value, 10) || 0; state.rlAccum = 0; renderRLFrame(0); };
  $('rlSpeedSelect').onchange = (e) => { state.rlSpeed = parseFloat(e.target.value) || 1; };
  $('rlReplaySelect').onchange = (e) => loadRLReplay(e.target.value);
  [['camBroadcast', 'broadcast'], ['camBlue', 'blue'], ['camTop', 'top']].forEach(([id, m]) => {
    $(id).onclick = () => { state.rlCam = m; ['camBroadcast', 'camBlue', 'camTop'].forEach((b) => $(b).classList.toggle('active', b === id)); if (!state.rlPlaying) renderRLFrame(0); };
  });
  $('rlGenSlider').oninput = (e) => selectRLGen(parseInt(e.target.value, 10));
  $('rlPrevGenBtn').onclick = () => selectRLGen(Math.max(0, state.rlGen - 5));
  $('rlNextGenBtn').onclick = () => selectRLGen(Math.min(state.rlMaxGen, state.rlGen + 5));

  // ================= 2. SRB2 GREENFLOWER STORED TRACE =================
  function getSrb2Traces() {
    const tr = (state.srb2 && state.srb2.traces) || {}, out = {};
    Object.entries(tr).forEach(([k, v]) => { if (Array.isArray(v) && v.length) out[k] = v; });
    return out;
  }
  function renderSrb2Trace(dt = 1 / 60) {
    if (state.tab !== 'srb2') return;
    const c = $('srb2MapCanvas'), ec = $('srb2ElevCanvas'); if (!c || !ec) return;
    const pts = getSrb2Traces()[state.srb2TraceKey];
    if (customRenderers.srb2 && pts && pts.length && !state.srb2Unavail) {
      const idx = Math.max(0, Math.min(pts.length - 1, state.srb2Idx)), cur = pts[idx];
      $('srb2Scrubber').max = pts.length - 1; $('srb2Scrubber').value = idx;
      $('srb2FrameLabel').textContent = `${idx} / ${pts.length - 1}`;
      $('srb2TelKey').textContent = state.srb2TraceKey;
      $('srb2TelTic').textContent = `${cur.tic} (${(cur.tic / 35).toFixed(2)}s)`;
      $('srb2TelPos').textContent = `${cur.x.toFixed(0)}, ${cur.y.toFixed(0)}, ${cur.z.toFixed(0)}`;
      $('srb2TelProg').textContent = `${Number(cur.progress_pct || 0).toFixed(2)}%`;
      $('srb2TelSp').textContent = `SP ${cur.starpost ?? 0} • ${cur.rings ?? 0} rings`;
      customRenderers.srb2(c, { pts, idx, cur, elevCanvas: ec, state, dt });
      return;
    }
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#0a2548'); sky.addColorStop(0.18, '#14452b'); sky.addColorStop(1, '#091f16');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 14) {
      g.fillStyle = ((x / 14) % 2 === 0) ? 'rgba(180,83,9,0.55)' : 'rgba(120,53,15,0.45)'; g.fillRect(x, 0, 14, 9);
      g.fillStyle = ((x / 14) % 2 === 0) ? 'rgba(34,197,94,0.65)' : 'rgba(22,163,74,0.55)'; g.fillRect(x, 9, 14, 5);
    }
    if (!pts || !pts.length || state.srb2Unavail) return;
    const idx = Math.max(0, Math.min(pts.length - 1, state.srb2Idx)), cur = pts[idx];
    $('srb2Scrubber').max = pts.length - 1; $('srb2Scrubber').value = idx;
    $('srb2FrameLabel').textContent = `${idx} / ${pts.length - 1}`;
    $('srb2TelKey').textContent = state.srb2TraceKey;
    $('srb2TelTic').textContent = `${cur.tic} (${(cur.tic / 35).toFixed(2)}s)`;
    $('srb2TelPos').textContent = `${cur.x.toFixed(0)}, ${cur.y.toFixed(0)}, ${cur.z.toFixed(0)}`;
    $('srb2TelProg').textContent = `${Number(cur.progress_pct || 0).toFixed(2)}%`;
    $('srb2TelSp').textContent = `SP ${cur.starpost ?? 0} • ${cur.rings ?? 0} rings`;

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    pts.forEach((p) => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); });
    const sc = Math.min((w - 90) / Math.max(200, maxX - minX), (h - 80) / Math.max(200, maxY - minY));
    const ox = (w - (maxX - minX) * sc) * 0.5, oy = 40 + (h - 80 - (maxY - minY) * sc) * 0.5;
    const mx = (x) => ox + (x - minX) * sc, my = (y) => h - (oy + (y - minY) * sc) + 14;
    g.strokeStyle = 'rgba(34,197,94,0.22)'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath();
    pts.forEach((p, i) => i ? g.lineTo(mx(p.x), my(p.y)) : g.moveTo(mx(p.x), my(p.y))); g.stroke();
    for (let i = 1; i < pts.length; i++) {
      g.strokeStyle = i <= idx ? '#38bdf8' : 'rgba(148,163,184,0.32)'; g.lineWidth = i <= idx ? 3 : 1.5;
      g.beginPath(); g.moveTo(mx(pts[i - 1].x), my(pts[i - 1].y)); g.lineTo(mx(pts[i].x), my(pts[i].y)); g.stroke();
      if ((pts[i].rings || 0) > (pts[i - 1].rings || 0)) { g.strokeStyle = '#facc15'; g.lineWidth = 2; g.beginPath(); g.arc(mx(pts[i].x), my(pts[i].y), 4.5, 0, Math.PI * 2); g.stroke(); }
      if ((pts[i].starpost || 0) > (pts[i - 1].starpost || 0)) { g.fillStyle = '#ef4444'; g.beginPath(); g.arc(mx(pts[i].x), my(pts[i].y) - 10, 5, 0, Math.PI * 2); g.fill(); }
    }
    g.fillStyle = '#2563eb'; g.strokeStyle = '#93c5fd'; g.lineWidth = 2; g.beginPath(); g.arc(mx(cur.x), my(cur.y), 7, 0, Math.PI * 2); g.fill(); g.stroke();

    const ew = ec.clientWidth, eh = ec.clientHeight; if (!ew || !eh) return;
    ec.width = Math.round(ew * dpr); ec.height = Math.round(eh * dpr);
    const eg = ec.getContext('2d'); eg.setTransform(dpr, 0, 0, dpr, 0, 0); eg.clearRect(0, 0, ew, eh);
    const ex = (i) => 20 + (i / Math.max(1, pts.length - 1)) * (ew - 40);
    const ez = (z) => 12 + (1 - (z - minZ) / Math.max(32, maxZ - minZ)) * (eh - 24);
    eg.strokeStyle = '#22c55e'; eg.lineWidth = 1.6; eg.beginPath(); pts.forEach((p, i) => i ? eg.lineTo(ex(i), ez(p.z)) : eg.moveTo(ex(i), ez(p.z))); eg.stroke();
    eg.strokeStyle = '#facc15'; eg.beginPath(); eg.moveTo(ex(idx), 8); eg.lineTo(ex(idx), eh - 8); eg.stroke();
  }

  function drawSrb2Hist() {
    const hist = (state.srb2 && state.srb2.generation_history) || [], c = $('srb2HistChart'); if (!hist.length || !c) return;
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const pad = { l: 42, r: 14, t: 16, b: 24 }, pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const maxG = hist[hist.length - 1].generation || 1;
    let maxY = 10; hist.forEach((r) => { if (r.best_ever_fitness > maxY) maxY = r.best_ever_fitness; }); maxY *= 1.08;
    const xOf = (gv) => pad.l + (gv / maxG) * pw, yOf = (v) => pad.t + (1 - Math.max(0, v) / maxY) * ph;
    [['mean_fitness', '#64748b', 1.2], ['holdout_mean_fitness', '#f59e0b', 1.6], ['best_ever_fitness', '#22c55e', 1.8]].forEach(([k, col, lw]) => {
      g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); hist.forEach((r, i) => { const x = xOf(r.generation), y = yOf(r[k] || 0); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    });
    const cx = xOf(state.srb2Gen); g.strokeStyle = 'rgba(248,250,252,0.75)'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(cx, pad.t); g.lineTo(cx, h - pad.b); g.stroke(); g.setLineDash([]);
  }

  function selectSrb2Gen(gv) {
    const hist = (state.srb2 && state.srb2.generation_history) || []; if (!hist.length) return;
    const row = hist.find((r) => r.generation === gv) || hist[hist.length - 1];
    state.srb2Gen = row.generation; $('srb2GenSlider').value = row.generation; $('srb2GenBadge').textContent = `Gen ${row.generation}`;
    const tr = getSrb2Traces(), key = (row.generation === state.srb2BestGen && tr.best) ? 'best' : (tr[`gen_${row.generation}`] ? `gen_${row.generation}` : (row.generation === state.srb2MaxGen && tr.latest ? 'latest' : null));
    if (key) { state.srb2TraceKey = key; state.srb2Unavail = false; $('srb2TraceSelect').value = key; $('srb2UnavailOverlay').classList.add('hidden'); $('srb2GenTraceBadge').textContent = `STORED: ${key}`; $('srb2GenTraceBadge').className = 'badge b-ckpt'; }
    else { state.srb2Unavail = true; $('srb2UnavailTitle').textContent = `No Stored Trace for Gen ${row.generation}`; $('srb2UnavailOverlay').classList.remove('hidden'); $('srb2GenTraceBadge').textContent = 'TRACE UNAVAILABLE'; $('srb2GenTraceBadge').className = 'badge b-val'; }
    $('srb2GenGrid').innerHTML = [
      ['Best Fitness', (row.best_fitness ?? 0).toFixed(2)],
      ['Train MAP01', `${(row.champ_train_progress_pct ?? 0).toFixed(2)}% (SP ${row.champ_train_starpost ?? 0})`],
      ['Holdout MAP01', `${(row.holdout_mean_progress_pct ?? 0).toFixed(2)}% (${row.holdout_completions ?? 0} comp)`],
      ['Topology', `${row.champ_hidden_nodes ?? 0} hid / ${row.champ_enabled_conns ?? '-'} edges`],
    ].map(([k, v]) => `<div class="mini-box"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');
    drawSrb2Hist(); renderSrb2Trace();
  }
  $('srb2PlayBtn').onclick = () => { state.srb2Playing = !state.srb2Playing; $('srb2PlayBtn').textContent = state.srb2Playing ? 'Pause' : 'Play'; };
  $('srb2PrevBtn').onclick = () => { const p = getSrb2Traces()[state.srb2TraceKey]; if (!p) return; state.srb2Playing = false; $('srb2PlayBtn').textContent = 'Play'; state.srb2Idx = (state.srb2Idx - 1 + p.length) % p.length; renderSrb2Trace(); };
  $('srb2NextBtn').onclick = () => { const p = getSrb2Traces()[state.srb2TraceKey]; if (!p) return; state.srb2Playing = false; $('srb2PlayBtn').textContent = 'Play'; state.srb2Idx = (state.srb2Idx + 1) % p.length; renderSrb2Trace(); };
  $('srb2Scrubber').oninput = (e) => { state.srb2Idx = parseInt(e.target.value, 10) || 0; renderSrb2Trace(0); };
  if ($('srb2SpeedSelect')) $('srb2SpeedSelect').onchange = (e) => { state.srb2Speed = parseFloat(e.target.value) || 1; };
  $('srb2TraceSelect').onchange = (e) => { state.srb2TraceKey = e.target.value; state.srb2Unavail = false; state.srb2Idx = 0; $('srb2UnavailOverlay').classList.add('hidden'); renderSrb2Trace(); };
  $('srb2JumpBestBtn').onclick = () => selectSrb2Gen(state.srb2BestGen);
  $('srb2GenSlider').oninput = (e) => selectSrb2Gen(parseInt(e.target.value, 10));
  $('srb2PrevGenBtn').onclick = () => selectSrb2Gen(Math.max(0, state.srb2Gen - 1));
  $('srb2NextGenBtn').onclick = () => selectSrb2Gen(Math.min(state.srb2MaxGen, state.srb2Gen + 1));

  // ================= 3. MINI MOTORWAYS (BUDGET ROADS) =================
  const BR_PAL = ['#ef4444', '#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899'];
  function selectBrReplay(id) {
    const rep = state.brReplays.find((r) => r.id === id) || state.brReplays[0];
    if (!rep) return;
    state.brReplay = rep; state.brIdx = 0; state.brAccum = 0;
    $('brCity').textContent = `${rep.cityId || rep.city || '-'} / ${rep.seed ?? '-'}`;
    if ($('brPolicyBadge') && rep.policyBadge) $('brPolicyBadge').textContent = rep.policyBadge;
    if ($('brPolicyDesc') && rep.policyDesc) $('brPolicyDesc').textContent = rep.policyDesc;
    if ($('brReplaySelect').value !== rep.id) $('brReplaySelect').value = rep.id;
    renderBrFrame();
  }
  function renderBrFrame(dt = 1 / 60) {
    if (state.tab !== 'br' || !state.brReplay) return;
    const c = $('brCanvas'), r = state.brReplay, frames = r.frames || []; if (!c || !frames.length) return;
    const f = frames[state.brIdx];
    $('brScrubber').max = frames.length - 1; $('brScrubber').value = state.brIdx;
    $('brFrameLabel').textContent = `${state.brIdx} / ${frames.length - 1}`;
    $('brDay').textContent = `Day ${f.day ?? 1} • Wk ${f.week ?? 1} (t=${f.t})`;
    $('brTrips').textContent = f.trips ?? 0;
    $('brEntities').textContent = `${(f.houses || []).length} / ${(f.destinations || []).length}`;
    $('brRoads').textContent = `${(f.roads || []).length} / ${(f.cars || []).length}`;
    if (customRenderers.br) {
      customRenderers.br(c, { replay: r, frame: f, idx: state.brIdx, state, dt });
      return;
    }
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#0e1726'; g.fillRect(0, 0, w, h);
    const gw = r.width || 36, gh = r.height || 22, cs = Math.min((w - 32) / gw, (h - 32) / gh);
    const ox = (w - gw * cs) * 0.5, oy = (h - gh * cs) * 0.5;
    g.strokeStyle = 'rgba(148,163,184,0.08)'; g.lineWidth = 1;
    for (let x = 0; x <= gw; x++) { g.beginPath(); g.moveTo(ox + x * cs, oy); g.lineTo(ox + x * cs, oy + gh * cs); g.stroke(); }
    for (let y = 0; y <= gh; y++) { g.beginPath(); g.moveTo(ox, oy + y * cs); g.lineTo(ox + gw * cs, oy + y * cs); g.stroke(); }
    (f.roads || []).forEach((rd) => {
      if (rd.length >= 4) {
        g.strokeStyle = rd[4] ? '#38bdf8' : '#64748b'; g.lineWidth = Math.max(3, cs * 0.42); g.lineCap = 'round';
        g.beginPath(); g.moveTo(ox + (rd[0] + 0.5) * cs, oy + (rd[1] + 0.5) * cs); g.lineTo(ox + (rd[2] + 0.5) * cs, oy + (rd[3] + 0.5) * cs); g.stroke();
      } else {
        g.fillStyle = rd[2] ? '#38bdf8' : '#64748b';
        g.fillRect(ox + rd[0] * cs + cs * 0.16, oy + rd[1] * cs + cs * 0.16, cs * 0.68, cs * 0.68);
      }
    });
    (f.houses || []).forEach(([x, y, col]) => {
      g.fillStyle = BR_PAL[col % BR_PAL.length];
      g.fillRect(ox + x * cs + cs * 0.14, oy + y * cs + cs * 0.14, cs * 0.72, cs * 0.72);
      g.strokeStyle = '#0f172a'; g.lineWidth = 1.2; g.strokeRect(ox + x * cs + cs * 0.14, oy + y * cs + cs * 0.14, cs * 0.72, cs * 0.72);
    });
    (f.destinations || []).forEach(([x, y, col, wait]) => {
      g.fillStyle = BR_PAL[col % BR_PAL.length];
      g.beginPath(); g.roundRect(ox + (x - 0.3) * cs, oy + (y - 0.3) * cs, cs * 1.6, cs * 1.3, 4); g.fill();
      g.strokeStyle = '#f8fafc'; g.lineWidth = 1.5; g.stroke();
      if (wait > 0) { g.fillStyle = '#0f172a'; g.font = 'bold 10px system-ui'; g.fillText(String(wait), ox + x * cs + 2, oy + y * cs + cs * 0.65); }
    });
    (f.cars || []).forEach(([x, y, col]) => {
      g.fillStyle = BR_PAL[col % BR_PAL.length]; g.strokeStyle = '#f8fafc'; g.lineWidth = 1;
      g.beginPath(); g.arc(ox + (x + 0.5) * cs, oy + (y + 0.5) * cs, Math.max(2.5, cs * 0.22), 0, Math.PI * 2); g.fill(); g.stroke();
    });
  }

  function drawBrHist() {
    const hist = (state.brSummary && state.brSummary.neat_history) || [], c = $('brHistChart'); if (!hist.length || !c) return;
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const pad = { l: 42, r: 14, t: 16, b: 24 }, pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const maxY = 550, xOf = (i) => pad.l + (i / Math.max(1, hist.length - 1)) * pw, yOf = (v) => pad.t + (1 - Math.min(maxY, v) / maxY) * ph;
    [['popMeanTrips', '#64748b', 1.2], ['popBestTrips', '#38bdf8', 1.6], ['valMeanTrips', '#22c55e', 2.0]].forEach(([k, col, lw]) => {
      g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); hist.forEach((r, i) => { const x = xOf(i), y = yOf(r[k] || 0); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    });
    const ci = hist.findIndex((r) => r.generation === state.brGen);
    if (ci >= 0) { const cx = xOf(ci); g.strokeStyle = 'rgba(248,250,252,0.75)'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(cx, pad.t); g.lineTo(cx, h - pad.b); g.stroke(); g.setLineDash([]); }
  }

  function selectBrGen(gv) {
    const hist = (state.brSummary && state.brSummary.neat_history) || []; if (!hist.length) return;
    const row = hist.find((r) => r.generation === gv) || hist[hist.length - 1];
    state.brGen = row.generation; $('brGenSlider').value = row.generation; $('brGenBadge').textContent = `Gen ${row.generation}`;
    $('brGenGrid').innerHTML = [
      ['Val Mean Trips', row.valMeanTrips ?? '-'], ['Pop Best Trips', row.popBestTrips ?? '-'],
      ['Species', row.speciesCount ?? '-'], ['Topology', `${row.champHiddenNodes ?? 0}H / ${row.champEnabledConns ?? '-'}C`],
    ].map(([k, v]) => `<div class="mini-box"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');
    drawBrHist();
  }
  $('brReplaySelect').onchange = (e) => selectBrReplay(e.target.value);
  $('brPlayBtn').onclick = () => { state.brPlaying = !state.brPlaying; $('brPlayBtn').textContent = state.brPlaying ? 'Pause' : 'Play'; };
  $('brPrevBtn').onclick = () => { if (!state.brReplay) return; state.brPlaying = false; $('brPlayBtn').textContent = 'Play'; state.brIdx = (state.brIdx - 1 + state.brReplay.frames.length) % state.brReplay.frames.length; renderBrFrame(); };
  $('brNextBtn').onclick = () => { if (!state.brReplay) return; state.brPlaying = false; $('brPlayBtn').textContent = 'Play'; state.brIdx = (state.brIdx + 1) % state.brReplay.frames.length; renderBrFrame(); };
  $('brScrubber').oninput = (e) => { state.brIdx = parseInt(e.target.value, 10) || 0; renderBrFrame(0); };
  if ($('brSpeedSelect')) $('brSpeedSelect').onchange = (e) => { state.brSpeed = parseFloat(e.target.value) || 1; };
  $('brGenSlider').oninput = (e) => selectBrGen(parseInt(e.target.value, 10));
  $('brPrevGenBtn').onclick = () => selectBrGen(Math.max(1, state.brGen - 1));
  $('brNextGenBtn').onclick = () => selectBrGen(Math.min(16, state.brGen + 1));

  // ================= ANIMATION LOOP & BOOT =================
  function tick(now) {
    const dt = Math.min(0.1, (now - state.lastTs) / 1000); state.lastTs = now;
    if (state.tab === 'rl') {
      if (state.rlPlaying && state.rlReplay && state.rlReplay.frames.length > 1) {
        state.rlAccum += dt * state.rlSpeed;
        while (state.rlAccum >= 1 / 15) { state.rlAccum -= 1 / 15; state.rlFrame = (state.rlFrame + 1) % state.rlReplay.frames.length; }
      }
      renderRLFrame(state.rlPlaying ? dt * state.rlSpeed : 0);
    } else if (state.tab === 'srb2') {
      const pts = getSrb2Traces()[state.srb2TraceKey];
      if (state.srb2Playing && !state.srb2Unavail && pts && pts.length > 1) {
        state.srb2Accum += dt * state.srb2Speed;
        while (state.srb2Accum >= 1 / 12) { state.srb2Accum -= 1 / 12; state.srb2Idx = (state.srb2Idx + 1) % pts.length; }
      }
      renderSrb2Trace(dt);
    } else if (state.tab === 'br' && state.brReplay) {
      if (state.brPlaying && state.brReplay.frames.length > 1) {
        state.brAccum += dt * state.brSpeed;
        while (state.brAccum >= 1 / 10) { state.brAccum -= 1 / 10; state.brIdx = (state.brIdx + 1) % state.brReplay.frames.length; }
      }
      renderBrFrame(dt);
    }
    requestAnimationFrame(tick);
  }

  async function boot() {
    const [rlS, srb2S, brS, brOrd95] = await Promise.all([
      fetch('data/rl_summary.json').then((r) => r.json()),
      fetch('data/srb2_summary.json').then((r) => r.json()),
      fetch('data/budget_roads_summary.json').then((r) => r.json()),
      fetch('data/br_ord95_replays.json').then((r) => r.json()),
    ]);
    state.rlSummary = rlS; state.srb2 = srb2S; state.brSummary = brS; state.brReplays = brOrd95.entries || [];

    const sel = $('rlReplaySelect');
    sel.innerHTML = (rlS.replays || []).map((fn) => `<option value="${fn}">${(RL_LABELS[fn] && RL_LABELS[fn].label) || fn}</option>`).join('');
    $('rlQuickBtns').innerHTML = (rlS.replays || []).map((fn) => `<button data-rep="${fn}">${(RL_LABELS[fn] && RL_LABELS[fn].label) || fn}</button>`).join('');
    $('rlQuickBtns').querySelectorAll('button').forEach((b) => { b.onclick = () => loadRLReplay(b.dataset.rep); });
    const byOpp = (rlS.ord14_benchmark && rlS.ord14_benchmark.results_by_opponent) || {};
    $('rlOrd14Tbody').innerHTML = Object.entries(byOpp).map(([o, info]) => {
      const c = info.combined_60g || {};
      return `<tr><td><b>${o}</b></td><td>${c.wdl || '-'}</td><td>${c.score_rate != null ? (c.score_rate * 100).toFixed(1) + '%' : '-'}</td><td>${c.goal_diff_per_game != null ? c.goal_diff_per_game.toFixed(2) : '-'}</td></tr>`;
    }).join('');
    const rlGens = rlS.generations || [];
    state.rlMaxGen = rlS.max_generation || (rlGens.length ? rlGens[rlGens.length - 1].g : 940);
    $('rlGenSlider').min = rlGens.length ? rlGens[0].g : 0;
    $('rlGenSlider').max = state.rlMaxGen;
    if ($('rlFitTitle')) $('rlFitTitle').textContent = `Raw Training Fitness & Curriculum Boundaries (Gen ${$('rlGenSlider').min}–${state.rlMaxGen})`;
    if ($('rlBranchesTbody') && rlS.three_branch_summary && rlS.three_branch_summary.branches) {
      $('rlBranchesTbody').innerHTML = rlS.three_branch_summary.branches.map((b) =>
        `<tr><td><b>${b.branch}</b></td><td>id${b.ord30_id} / id${b.ord31_id}</td><td>${b.ord31_topo}</td><td>${b.focus}</td></tr>`
      ).join('');
    }
    selectRLGen(state.rlMaxGen);
    if (rlS.replays && rlS.replays.length) await loadRLReplay(rlS.replays[0]);

    $('srb2StatusBadge').textContent = (srb2S.stage_status || 'WIP').replace(/_/g, ' ').toUpperCase();
    const srb2Hist = srb2S.generation_history || [];
    state.srb2MaxGen = srb2Hist.length ? srb2Hist[srb2Hist.length - 1].generation : 296;
    state.srb2BestGen = 149;
    $('srb2GenSlider').min = srb2Hist.length ? srb2Hist[0].generation : 0;
    $('srb2GenSlider').max = state.srb2MaxGen;
    if ($('srb2HistTitle')) $('srb2HistTitle').textContent = `SRB2 Generation History (Gen ${$('srb2GenSlider').min}–${state.srb2MaxGen})`;
    if ($('srb2ScopeGens')) $('srb2ScopeGens').textContent = `${srb2Hist.length} Cumulative Gens`;
    const tSel = $('srb2TraceSelect'), tr = getSrb2Traces();
    tSel.innerHTML = Object.keys(tr).map((k) => `<option value="${k}">${k} (${tr[k].length} pts)</option>`).join('');
    selectSrb2Gen(state.srb2BestGen);

    $('brReplaySelect').innerHTML = state.brReplays.map((r) => `<option value="${r.id}">${r.label || r.id}</option>`).join('');
    if (state.brReplays.length) selectBrReplay(state.brReplays[0].id);
    const rows = (brS.neat_eval_report && brS.neat_eval_report.perCity) || [];
    $('brEvalTbody').innerHTML = rows.map((r) => `<tr><td><b>${r.cityId ?? r.city ?? '-'}</b></td><td>${r.split || '-'}</td><td style="color:#86efac">${r.neatMean ?? r.neatMeanTrips ?? '-'}</td><td>${r.baseMean ?? r.baselineMeanTrips ?? '-'}</td><td>${r.wins ?? 0}W-${r.losses ?? 0}L</td></tr>`).join('');
    selectBrGen(16);

    setTab(state.tab);
    requestAnimationFrame(tick);
  }
  window.addEventListener('resize', () => { drawRLFitness(); drawRLCommon(); drawSrb2Hist(); drawBrHist(); });
  boot();
})();
