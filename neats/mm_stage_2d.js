// Isolated Mini Motorways /neats/ Stage Controller & Showcase Adapter (/neats/mm_stage_2d.js)
import { MmMinimalistMapRenderer, MM_STAGE_PALETTES } from './mm_map_entities.js';
import { MmDeterministicReplayPlayer, buildRawSnapshotFramePackage, RAW_CITY_TO_LEVEL_ID } from './mm_replay_player.js';

const TICKS_PER_SEC_1X = 4.0; // 4.0 Hz 1x showcase rate (0.5x = 2.0 Hz empirical Classic clock)

function renderNeatGenomeSvg(svg, genome) {
  if (!svg || !genome || !Array.isArray(genome.nodes)) return;
  const W = 380;
  const H = 132;
  const activeIds = new Set([genome.outputNodeId, genome.biasNodeId]);
  for (const c of genome.connections || []) {
    activeIds.add(c.inNode);
    activeIds.add(c.outNode);
  }
  const nodes = genome.nodes.filter((n) => activeIds.has(n.id));
  const inputs = nodes.filter((n) => n.kind === 'input' || n.kind === 'bias');
  const hiddens = nodes.filter((n) => n.kind === 'hidden');
  const pos = new Map();
  inputs.forEach((n, idx) => {
    pos.set(n.id, { x: 22, y: 10 + ((H - 20) * idx) / Math.max(1, inputs.length - 1) });
  });
  hiddens.forEach((n, idx) => {
    const depth = typeof n.depth === 'number' ? Math.max(0.1, Math.min(0.9, n.depth)) : 0.5;
    pos.set(n.id, { x: 78 + depth * (W - 156), y: 18 + ((H - 36) * (idx + 0.5)) / Math.max(1, hiddens.length) });
  });
  pos.set(genome.outputNodeId, { x: W - 24, y: H * 0.5 });

  const lines = [];
  for (const c of genome.connections || []) {
    const p1 = pos.get(c.inNode);
    const p2 = pos.get(c.outNode);
    if (!p1 || !p2) continue;
    const stroke = !c.enabled ? '#475569' : c.weight >= 0 ? '#34d399' : '#f87171';
    const sw = !c.enabled ? 0.8 : Math.max(0.9, Math.min(3.0, Math.abs(c.weight) * 1.05));
    const dash = c.enabled ? '' : ' stroke-dasharray="3,3"';
    const op = c.enabled ? 0.78 : 0.3;
    lines.push(`<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" stroke="${stroke}" stroke-width="${sw.toFixed(2)}" stroke-opacity="${op}"${dash} />`);
  }
  const circles = [];
  for (const n of nodes) {
    const p = pos.get(n.id);
    if (!p) continue;
    const fill = n.kind === 'output' ? '#34d399' : n.kind === 'hidden' ? '#fbbf24' : n.kind === 'bias' ? '#a78bfa' : '#38bdf8';
    const r = n.kind === 'output' ? 6 : n.kind === 'hidden' ? 4.8 : 2.8;
    circles.push(`<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" fill="${fill}" stroke="#0f172a" stroke-width="0.9" />`);
  }
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = lines.join('') + circles.join('');
}

async function initMiniMotorwaysStage() {
  const pane = document.getElementById('paneBR');
  const brCanvas = document.getElementById('brCanvas');
  const replaySelect = document.getElementById('brReplaySelect');
  const playBtn = document.getElementById('brPlayBtn');
  const prevBtn = document.getElementById('brPrevBtn');
  const nextBtn = document.getElementById('brNextBtn');
  const scrubber = document.getElementById('brScrubber');
  const frameLabel = document.getElementById('brFrameLabel');
  if (!pane || !brCanvas || !replaySelect || !scrubber) return;

  const [verifiedResp, rawResp, summaryResp] = await Promise.all([
    fetch('data/mm_verified_replays.json?v=1'),
    fetch('data/br_ord95_replays.json?v=4'),
    fetch('data/budget_roads_summary.json?v=4'),
  ]);
  const verifiedArchive = await verifiedResp.json();
  const rawArchive = await rawResp.json();
  const brSummary = await summaryResp.json();

  const waitStart = performance.now();
  while (performance.now() - waitStart < 2500) {
    const evalTbody = document.getElementById('brEvalTbody');
    if (evalTbody && evalTbody.children.length > 0) break;
    await new Promise((r) => setTimeout(r, 25));
  }

  const verifiedEntries = verifiedArchive.entries || [];
  const verifiedById = new Map(verifiedEntries.map((e) => [e.id, e]));
  const rawEntries = (rawArchive.entries || rawArchive.replays || []).map((e) => ({
    ...e,
    mapId: e.mapId || RAW_CITY_TO_LEVEL_ID[e.cityId] || 'lisbon_tagus',
    cityName: e.cityName || e.cityId || 'Lisbon',
    orderTag: e.orderTag || (e.id.startsWith('ord135') ? 'ord:135' : e.id.startsWith('ord125') ? 'ord:125' : e.id.startsWith('ord121') ? 'ord:121' : e.id.startsWith('ord115') ? 'ord:115' : 'ord:95'),
  }));
  const rawById = new Map(rawEntries.map((e) => [e.id, e]));

  const viewport = brCanvas.parentElement;
  viewport.style.background = '';
  viewport.classList.add('mm-viewport', 'mm-day');
  brCanvas.style.display = 'none';
  let canvas = document.getElementById('mmStageCanvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'mmStageCanvas';
    viewport.insertBefore(canvas, viewport.firstChild);
  }

  if (window.NEATS_SHOWCASE && typeof window.NEATS_SHOWCASE.getState === 'function') {
    const hs = window.NEATS_SHOWCASE.getState();
    if (hs) {
      hs.brPlaying = false;
      hs.brReplay = null;
    }
  }
  playBtn.onclick = null;
  prevBtn.onclick = null;
  nextBtn.onclick = null;
  scrubber.oninput = null;
  replaySelect.onchange = null;

  const heroStage = pane.querySelector('.hero-stage');
  const stageBar = heroStage.querySelector('.panel-head') || heroStage.firstElementChild;
  const toolbar = document.createElement('div');
  toolbar.id = 'mmToolbar';
  toolbar.className = 'mm-toolbar';
  toolbar.innerHTML = `
    <div class="mm-toolbar-group">
      <label>Archive
        <select id="mmNamespaceSelect" aria-label="Replay Archive Namespace">
          <option value="classic">Classic Verified (${verifiedEntries.filter((e) => e.namespace === 'classic').length})</option>
          <option value="research_stress">Archived Stress — Non-Classic (${verifiedEntries.filter((e) => e.namespace === 'research_stress').length})</option>
          <option value="raw_snapshot">QA-NEAT-13 Raw Frame Snapshots (${rawEntries.length})</option>
        </select>
      </label>
      <label>Map <select id="mmMapSelect" aria-label="City Map Filter"></select></label>
      <label>Lineage <select id="mmOrderSelect" aria-label="Order or Generation Filter"></select></label>
    </div>
    <div class="mm-toolbar-group">
      <button id="mmThemeDayBtn" type="button" class="mm-btn-pill active" title="Warm Daylight Parchment">Daylight</button>
      <button id="mmThemeNightBtn" type="button" class="mm-btn-pill" title="Midnight Transit Dark Mode">Dark</button>
      <button id="mmThemeCbBtn" type="button" class="mm-btn-pill" title="Deuteranopia Colorblind Symbols">Colorblind</button>
      <button id="mmRouteBtn" type="button" class="mm-btn-pill" title="Toggle O-D Route Availability Links">Routes</button>
      <button id="mmZoomOutBtn" type="button" class="mm-btn-pill" title="Zoom Out">−</button>
      <button id="mmZoomInBtn" type="button" class="mm-btn-pill" title="Zoom In">+</button>
      <button id="mmResetCamBtn" type="button" class="mm-btn-pill" title="Reset Auto-Framing Camera">Fit</button>
    </div>
  `;
  stageBar.insertAdjacentElement('afterend', toolbar);

  const hudTl = document.createElement('div');
  hudTl.className = 'mm-hud-tl';
  hudTl.innerHTML = `
    <div id="mmModeChip" class="mm-mode-chip">CLASSIC • PURE INVENTORY</div>
    <div id="mmUpgradeToast" class="mm-upgrade-toast"></div>
  `;
  viewport.appendChild(hudTl);

  const hudTr = document.createElement('div');
  hudTr.className = 'mm-hud-tr';
  hudTr.innerHTML = `
    <svg id="mmClockSvg" class="mm-clock-svg" viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" stroke-opacity="0.25" stroke-width="2.2" />
      <path id="mmClockArc" d="" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round" />
      <line id="mmClockHand" x1="18" y1="18" x2="18" y2="7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
      <circle cx="18" cy="18" r="2.1" fill="currentColor" />
    </svg>
    <div class="mm-clock-meta">
      <span id="mmClockDay" class="mm-clock-day">WK 1 • MON D1</span>
      <span id="mmClockScore" class="mm-clock-score">0</span>
    </div>
  `;
  viewport.appendChild(hudTr);

  const invDock = document.createElement('div');
  invDock.id = 'mmInvDock';
  invDock.className = 'mm-inv-dock';
  viewport.appendChild(invDock);

  const honestyBanner = document.createElement('div');
  honestyBanner.id = 'mmHonestyBanner';
  honestyBanner.className = 'mm-honesty-banner hidden';
  viewport.appendChild(honestyBanner);

  const telemetryCol = heroStage.querySelector('.telemetry');
  const routeCard = document.createElement('div');
  routeCard.id = 'mmRouteAvailCard';
  routeCard.className = 't-card';
  routeCard.innerHTML = `<h4>Route Availability &amp; Fleet</h4><div id="mmRouteList" class="mm-route-list"></div>`;
  const upgradesCard = document.createElement('div');
  upgradesCard.id = 'mmUpgradesCard';
  upgradesCard.className = 't-card';
  upgradesCard.innerHTML = `<h4>Weekly Upgrades (Click to Seek)</h4><div id="mmUpgList" class="mm-upg-list"></div>`;
  telemetryCol.appendChild(routeCard);
  telemetryCol.appendChild(upgradesCard);

  const footer = heroStage.querySelector('.replay-footer');
  const transportBtns = footer.querySelector('.timeline-row') || footer;
  let speedSelect = document.getElementById('brSpeedSelect');
  if (!speedSelect) {
    speedSelect = document.createElement('select');
    speedSelect.id = 'brSpeedSelect';
    speedSelect.setAttribute('aria-label', 'Playback Speed');
    transportBtns.appendChild(speedSelect);
  }
  speedSelect.onchange = null;
  speedSelect.innerHTML = `
    <option value="0.5">0.5x</option>
    <option value="1">1x</option>
    <option value="2" selected>2x</option>
    <option value="4">4x</option>
    <option value="8">8x</option>
  `;

  let eventsStrip = document.getElementById('brEventsStrip');
  if (!eventsStrip) {
    eventsStrip = document.createElement('div');
    eventsStrip.id = 'brEventsStrip';
    eventsStrip.className = 'events-strip';
    eventsStrip.style.cssText = 'position:relative;height:12px;width:100%;margin-bottom:8px;background:#080e1a;border:1px solid #1e293b;border-radius:6px;overflow:hidden;cursor:pointer;';
    footer.insertBefore(eventsStrip, footer.firstChild);
  }

  const genSlider = document.getElementById('brGenSlider');
  if (genSlider) {
    const genPanel = genSlider.closest('.panel');
    const genBody = genPanel?.querySelector('.panel-body') || genPanel;
    if (genBody && !document.getElementById('mmNeatDagWrap')) {
      const dagWrap = document.createElement('div');
      dagWrap.id = 'mmNeatDagWrap';
      dagWrap.className = 'mm-neat-dag-wrap';
      dagWrap.innerHTML = `
        <div class="mm-neat-dag-head">
          <strong id="mmNeatDagTitle" style="color:#e2e8f0;">Gen 16 Stored Champion Genome DAG</strong>
          <span class="badge b-metrics">Metrics &amp; Genome Stored Only — Separate from Hybrid Replays Above (0 Invented Motion)</span>
        </div>
        <svg id="mmNeatDagSvg" class="mm-neat-dag-svg"></svg>
      `;
      genBody.appendChild(dagWrap);
    }
  }

  const ledger = verifiedArchive.fidelityCarbonsLedger || {};
  const manifests = verifiedArchive.referencedSealedManifests || {};
  const sepPanel = document.createElement('section');
  sepPanel.id = 'mmFidelitySeparationPanel';
  sepPanel.className = 'panel';
  sepPanel.innerHTML = `
    <div class="panel-head">
      <div class="panel-title">Clean-Room Mechanics &amp; Fidelity Separation Ledger</div>
      <span class="badge b-ckpt">CLASSIC ≠ STRESS ≠ BUDGET ≠ FIDELITY V2</span>
    </div>
    <div class="mm-fidelity-grid">
      <div class="mm-fid-card">
        <h4><span>Classic vs. Stress &amp; Budget</span><span class="badge b-ckpt">Separated</span></h4>
        <div>Classic replays run pure road/upgrade inventory, 1-indexed Mon–Sun weeks, and overcrowding gauges. Archived Research Stress runs (blocked upgrades / 1.35–1.5x pins) and Budget Stakes / Cash Mode treasury mechanics are strictly isolated and never mixed into Classic totals.</div>
      </div>
      <div class="mm-fid-card">
        <h4><span>Fidelity Carbon A</span><span class="badge b-metrics">Geometry</span></h4>
        <div>${ledger.carbonA?.scope || '8-way continuous Classic road strokes, collinear shore-to-shore bridges/tunnels, anti-X-crossing lock.'}</div>
      </div>
      <div class="mm-fid-card">
        <h4><span>Fidelity Carbon B (v1.3)</span><span class="badge b-metrics">${(manifests.workstreamB_v1_3_0_sha256 || '').slice(0, 12)}…</span></h4>
        <div>${ledger.carbonB?.scope || 'Separate classic_fidelity_v2.0.0 namespace; never compared as identical to v1.'}</div>
      </div>
      <div class="mm-fid-card">
        <h4><span>Carbon C &amp; ord:143 Rio</span><span class="badge b-metrics">${(manifests.ord143_rio_benchmark_sha256 || '').slice(0, 12)}…</span></h4>
        <div>Carbon C offline screen-CV verified (Steam App 1127500 untouched, live score null). ord:143 Rio 5-seed Classic audit sealed &amp; replayable above.</div>
      </div>
    </div>
  `;
  pane.appendChild(sepPanel);

  const renderer = new MmMinimalistMapRenderer(canvas);
  const state = {
    namespace: 'classic',
    mapFilter: 'all',
    orderFilter: 'all',
    activeId: 'ord135_v28_lisbon_146101',
    player: null,
    rawFrameIdx: 0,
    playing: false,
    speed: Number(speedSelect.value) || 2,
    accMs: 0,
    subAlpha: 0,
    lastRafMs: 0,
  };

  const nsSelect = document.getElementById('mmNamespaceSelect');
  const mapSelect = document.getElementById('mmMapSelect');
  const orderSelect = document.getElementById('mmOrderSelect');

  function getNamespaceList() {
    if (state.namespace === 'raw_snapshot') return rawEntries;
    return verifiedEntries.filter((e) => e.namespace === state.namespace);
  }

  function rebuildFilterDropdowns(preserveActive = true) {
    const baseList = getNamespaceList();
    const maps = Array.from(new Set(baseList.map((e) => e.mapId)));
    if (!maps.includes(state.mapFilter)) state.mapFilter = 'all';
    mapSelect.innerHTML = `<option value="all">All Maps (${maps.length})</option>` +
      maps.map((m) => {
        const sample = baseList.find((e) => e.mapId === m);
        const cnt = baseList.filter((e) => e.mapId === m).length;
        const name = sample?.cityName || m;
        return `<option value="${m}">${name} (${cnt})</option>`;
      }).join('');
    mapSelect.value = state.mapFilter;

    const mapFiltered = state.mapFilter === 'all' ? baseList : baseList.filter((e) => e.mapId === state.mapFilter);
    const orders = Array.from(new Set(mapFiltered.map((e) => e.orderTag || 'ord:95')));
    if (!orders.includes(state.orderFilter)) state.orderFilter = 'all';
    orderSelect.innerHTML = `<option value="all">All Lineages (${orders.length})</option>` +
      orders.map((o) => `<option value="${o}">${o}</option>`).join('');
    orderSelect.value = state.orderFilter;

    const finalFiltered = state.orderFilter === 'all'
      ? mapFiltered
      : mapFiltered.filter((e) => (e.orderTag || 'ord:95') === state.orderFilter);

    replaySelect.innerHTML = finalFiltered.map((e) => `<option value="${e.id}">${e.label}</option>`).join('');
    if (!preserveActive || !finalFiltered.some((e) => e.id === state.activeId)) {
      state.activeId = finalFiltered[0]?.id || baseList[0]?.id;
    }
    replaySelect.value = state.activeId;
  }

  function populateEventsAndUpgrades(entry) {
    const evs = entry?.events || [];
    const maxT = Math.max(1, entry?.ticksSurvived || 1);
    eventsStrip.innerHTML = evs.map((ev) => {
      const pct = Math.max(0.5, Math.min(99.2, (ev.tick / maxT) * 100));
      const col = ev.kind === 'gameover' ? '#ef4444'
        : ev.kind === 'weekly_upgrade' ? '#facc15'
        : ev.kind === 'motorway' ? '#38bdf8'
        : ev.kind === 'circle_upgrade' ? '#c084fc' : '#34d399';
      return `<span data-tick="${ev.tick}" title="${ev.label} (tick ${ev.tick})" style="position:absolute;left:${pct.toFixed(2)}%;top:1px;bottom:1px;width:3px;border-radius:2px;background:${col};"></span>`;
    }).join('');

    const upgList = document.getElementById('mmUpgList');
    const upgs = evs.filter((e) => e.kind === 'weekly_upgrade' || e.kind === 'motorway' || e.kind === 'roundabout' || e.kind === 'gameover');
    if (upgs.length === 0) {
      upgList.innerHTML = `<div class="muted" style="font-size:11px;">Raw snapshot mode (weekly card picks stored in Verified Replay mode).</div>`;
    } else {
      upgList.innerHTML = upgs.map((u) => `<button type="button" class="mm-upg-btn" data-tick="${u.tick}"><strong>t=${u.tick}</strong> • ${u.label}</button>`).join('');
    }
  }

  function updateClockAndHud(pkg, entry) {
    const obs = pkg.obs;
    const day1 = obs.dayIndex + 1;
    const weekFrac = ((day1 - 1) + (obs.tick % 20) / 20) / 7;
    const ang = -Math.PI * 0.5 + weekFrac * Math.PI * 2;
    const hx = 18 + Math.cos(ang) * 10.5;
    const hy = 18 + Math.sin(ang) * 10.5;
    const hand = document.getElementById('mmClockHand');
    if (hand) { hand.setAttribute('x2', hx.toFixed(2)); hand.setAttribute('y2', hy.toFixed(2)); }
    document.getElementById('mmClockDay').textContent = `WK ${obs.week} • ${obs.dayName.toUpperCase()} D${day1}`;
    document.getElementById('mmClockScore').textContent = obs.score.toLocaleString();

    const modeChip = document.getElementById('mmModeChip');
    const isStress = entry?.namespace === 'research_stress';
    modeChip.classList.toggle('is-stress', isStress);
    if (state.namespace === 'raw_snapshot') {
      modeChip.textContent = `RAW SNAPSHOT • ${entry?.cityName || obs.levelId} • HASH ${pkg.stateHash}`;
    } else if (isStress) {
      modeChip.textContent = `ARCHIVED STRESS (NON-CLASSIC) • HASH ${pkg.stateHash}`;
    } else {
      modeChip.textContent = `CLASSIC • ${entry?.cityName || obs.levelId} • HASH ${pkg.stateHash} ✓`;
    }

    const toast = document.getElementById('mmUpgradeToast');
    const recentUpg = (entry?.events || []).find((ev) => ev.kind === 'weekly_upgrade' && obs.tick >= ev.tick && obs.tick <= ev.tick + 22);
    if (recentUpg) {
      toast.textContent = `☀ ${recentUpg.label}`;
      toast.classList.add('visible');
    } else {
      toast.classList.remove('visible');
    }

    const inv = obs.inventory || {};
    const rawMode = state.namespace === 'raw_snapshot';
    const dockItems = [
      ['RD', 'Roads', rawMode ? '—' : inv.roadTiles],
      ['BR', 'Bridges', rawMode ? '—' : inv.bridges],
      ['TN', 'Tunnels', rawMode ? '—' : inv.tunnels],
      ['MW', 'Motorways', inv.motorways ?? 0],
      ['RB', 'Roundabouts', rawMode ? '—' : inv.roundabouts],
      ['TL', 'Lights', rawMode ? '—' : inv.trafficLights],
    ];
    invDock.innerHTML = dockItems.map(([abbr, title, val]) => `
      <div class="mm-dock-item ${val === 0 ? 'zero' : ''}" title="${title}: ${val}">
        <span class="mm-dock-icon">${abbr}</span>
        <span class="mm-dock-badge">${val}</span>
      </div>
    `).join('');

    if (pkg.honestyNotice) {
      honestyBanner.textContent = pkg.honestyNotice;
      honestyBanner.classList.remove('hidden');
    } else {
      honestyBanner.classList.add('hidden');
    }

    const cityEl = document.getElementById('brCity');
    if (cityEl) cityEl.textContent = `${entry?.cityName || entry?.cityId || obs.levelId} / ${entry?.seed ?? '-'}`;
    const roadCount = obs.tiles.filter((t) => t.hasRoad && !t.pendingDelete).length;
    const brCount = obs.tiles.filter((t) => t.hasBridge && !t.pendingDelete).length;
    const tnCount = obs.tiles.filter((t) => t.hasTunnel && !t.pendingDelete).length;
    document.getElementById('brDay').textContent = `Wk ${obs.week} • ${obs.dayName} (Day ${day1}/7)`;
    document.getElementById('brTrips').textContent = `${obs.score.toLocaleString()} / ${(entry?.score ?? obs.score).toLocaleString()} final`;
    document.getElementById('brEntities').textContent = pkg.carTraceAvailable
      ? `${obs.houses.length} Houses • ${obs.destinations.length} Dests • ${obs.cars.length} Cars`
      : `${obs.houses.length} Houses • ${obs.destinations.length} Dests • 0 Rendered (No Trace)`;
    document.getElementById('brRoads').textContent = `${roadCount} Tiles • ${obs.motorways.length} Mwy • ${brCount} Brg • ${tnCount} Tun`;

    const badgeEl = document.getElementById('brPolicyBadge');
    const descEl = document.getElementById('brPolicyDesc');
    if (badgeEl && entry?.policyBadge) badgeEl.textContent = entry.policyBadge;
    if (descEl && entry?.policyDesc) descEl.textContent = entry.policyDesc;

    const pal = renderer.getPalette();
    const routeList = document.getElementById('mmRouteList');
    routeList.innerHTML = (pkg.routeSummary?.byColor || []).map((row) => {
      const ok = row.connectedDests === row.destinations;
      const stText = ok ? `${row.connectedDests}/${row.destinations} OK` : `${row.connectedDests}/${row.destinations} SEVERED`;
      const stCol = ok ? '#34d399' : '#f59e0b';
      return `<div class="mm-route-row">
        <span class="mm-swatch" style="background:${pal.colors[row.color]};"></span>
        <span>${row.houses}H→${row.destinations}D • ${row.parkedCars}P/${row.activeCars}A</span>
        <strong style="color:${stCol};">${stText}</strong>
      </div>`;
    }).join('');
  }

  function loadSelectedReplay(id) {
    state.activeId = id;
    state.accMs = 0;
    state.subAlpha = 0;
    if (state.namespace === 'raw_snapshot') {
      const raw = rawById.get(id) || rawEntries[0];
      state.player = null;
      state.rawFrameIdx = 0;
      scrubber.max = String(Math.max(0, (raw.frames?.length || 1) - 1));
      scrubber.value = '0';
      populateEventsAndUpgrades(null);
      const pkg = buildRawSnapshotFramePackage(raw, 0);
      renderer.snapToObservation(pkg.obs, pkg.roadDirsFn);
      renderNow(performance.now(), true);
    } else {
      const entry = verifiedById.get(id) || verifiedEntries[0];
      state.player = new MmDeterministicReplayPlayer(entry);
      scrubber.max = String(entry.ticksSurvived);
      scrubber.value = '0';
      populateEventsAndUpgrades(entry);
      const pkg = state.player.buildFramePackage();
      renderer.snapToObservation(pkg.obs, pkg.roadDirsFn);
      renderNow(performance.now(), true);
    }
  }

  function renderNow(nowMs = performance.now(), isSnap = false) {
    if (state.namespace === 'raw_snapshot') {
      const raw = rawById.get(state.activeId) || rawEntries[0];
      const pkg = buildRawSnapshotFramePackage(raw, state.rawFrameIdx);
      if (isSnap) renderer.snapToObservation(pkg.obs, null);
      renderer.render(pkg, nowMs, 0, true);
      scrubber.value = String(state.rawFrameIdx);
      frameLabel.textContent = `Snapshot ${state.rawFrameIdx + 1}/${raw.frames.length} (tick ${pkg.obs.tick})`;
      updateClockAndHud(pkg, raw);
      return;
    }
    if (!state.player) return;
    const entry = state.player.entry;
    const pkg = state.player.buildFramePackage();
    if (!isSnap) renderer.syncObservation(pkg.obs, nowMs, pkg.roadDirsFn);
    renderer.render(pkg, nowMs, state.subAlpha, !state.playing);
    scrubber.value = String(pkg.obs.tick);
    frameLabel.textContent = `Tick ${pkg.obs.tick}/${entry.ticksSurvived} • Wk ${pkg.obs.week} ${pkg.obs.dayName} (D${pkg.obs.dayIndex + 1})`;
    updateClockAndHud(pkg, entry);
  }

  function setPlaying(next) {
    const wantPlay = Boolean(next);
    const nowMs = performance.now();
    if (wantPlay && !state.playing && state.namespace !== 'raw_snapshot' && state.player) {
      if (renderer.carMotion.prevTick === renderer.carMotion.currTick && state.player.sim.tick < state.player.maxTick) {
        if (state.player.stepOneTick()) {
          const pkg = state.player.buildFramePackage();
          renderer.syncObservation(pkg.obs, nowMs, pkg.roadDirsFn);
          state.accMs = 0;
          state.subAlpha = 0;
        }
      }
    }
    state.playing = wantPlay;
    playBtn.textContent = state.playing ? 'Pause' : 'Play';
    state.lastRafMs = nowMs;
    renderNow(nowMs, false);
  }

  playBtn.addEventListener('click', (e) => {
    e.stopImmediatePropagation();
    if (!state.playing && state.player && state.player.sim.tick >= state.player.maxTick) {
      state.player.seekToTick(0);
      renderer.snapToObservation(state.player.buildFramePackage().obs, (p) => state.player.sim.roadDirections(p));
    }
    state.userToggled = true;
    setPlaying(!state.playing);
  }, { capture: true });

  prevBtn.addEventListener('click', (e) => {
    e.stopImmediatePropagation();
    state.userToggled = true;
    setPlaying(false);
    if (state.namespace === 'raw_snapshot') {
      state.rawFrameIdx = Math.max(0, state.rawFrameIdx - 1);
    } else if (state.player) {
      state.accMs = 0;
      state.subAlpha = 0;
      state.player.seekToTick(state.player.sim.tick - 5);
      renderer.snapToObservation(state.player.buildFramePackage().obs, (p) => state.player.sim.roadDirections(p));
    }
    renderNow(performance.now(), true);
  }, { capture: true });

  nextBtn.addEventListener('click', (e) => {
    e.stopImmediatePropagation();
    state.userToggled = true;
    setPlaying(false);
    state.accMs = 0;
    state.subAlpha = 0;
    if (state.namespace === 'raw_snapshot') {
      const raw = rawById.get(state.activeId) || rawEntries[0];
      state.rawFrameIdx = Math.min((raw.frames?.length || 1) - 1, state.rawFrameIdx + 1);
    } else if (state.player) {
      state.player.seekToTick(state.player.sim.tick + 5);
      renderer.snapToObservation(state.player.buildFramePackage().obs, (p) => state.player.sim.roadDirections(p));
    }
    renderNow(performance.now(), true);
  }, { capture: true });

  scrubber.addEventListener('input', (e) => {
    e.stopImmediatePropagation();
    state.userToggled = true;
    setPlaying(false);
    state.accMs = 0;
    state.subAlpha = 0;
    const val = Number(scrubber.value) || 0;
    if (state.namespace === 'raw_snapshot') {
      state.rawFrameIdx = val;
    } else if (state.player) {
      state.player.seekToTick(val);
      renderer.snapToObservation(state.player.buildFramePackage().obs, (p) => state.player.sim.roadDirections(p));
    }
    renderNow(performance.now(), true);
  }, { capture: true });

  replaySelect.addEventListener('change', (e) => {
    e.stopImmediatePropagation();
    setPlaying(false);
    loadSelectedReplay(replaySelect.value);
  }, { capture: true });

  speedSelect.addEventListener('change', (e) => {
    e.stopImmediatePropagation();
    state.speed = Number(speedSelect.value) || 1;
  }, { capture: true });

  nsSelect.addEventListener('change', () => {
    setPlaying(false);
    state.namespace = nsSelect.value;
    rebuildFilterDropdowns(false);
    loadSelectedReplay(state.activeId);
  });
  mapSelect.addEventListener('change', () => {
    setPlaying(false);
    state.mapFilter = mapSelect.value;
    rebuildFilterDropdowns(false);
    loadSelectedReplay(state.activeId);
  });
  orderSelect.addEventListener('change', () => {
    setPlaying(false);
    state.orderFilter = orderSelect.value;
    rebuildFilterDropdowns(false);
    loadSelectedReplay(state.activeId);
  });

  const setThemeUi = (id) => {
    renderer.setTheme(id);
    const pal = MM_STAGE_PALETTES[id] || MM_STAGE_PALETTES.day;
    viewport.classList.toggle('mm-day', !pal.isDark);
    document.getElementById('mmThemeDayBtn').classList.toggle('active', id === 'day');
    document.getElementById('mmThemeNightBtn').classList.toggle('active', id === 'night');
    document.getElementById('mmThemeCbBtn').classList.toggle('active', id === 'deuteranopia');
    renderNow(performance.now(), false);
  };
  document.getElementById('mmThemeDayBtn').addEventListener('click', () => setThemeUi('day'));
  document.getElementById('mmThemeNightBtn').addEventListener('click', () => setThemeUi('night'));
  document.getElementById('mmThemeCbBtn').addEventListener('click', () => setThemeUi('deuteranopia'));
  document.getElementById('mmRouteBtn').addEventListener('click', (ev) => {
    renderer.showRouteOverlay = !renderer.showRouteOverlay;
    ev.currentTarget.classList.toggle('active', renderer.showRouteOverlay);
    renderNow(performance.now(), false);
  });
  document.getElementById('mmZoomInBtn').addEventListener('click', () => { renderer.setZoom(renderer.zoom * 1.18); renderNow(); });
  document.getElementById('mmZoomOutBtn').addEventListener('click', () => { renderer.setZoom(renderer.zoom / 1.18); renderNow(); });
  document.getElementById('mmResetCamBtn').addEventListener('click', () => { renderer.resetCamera(); renderNow(performance.now(), true); });

  let dragStart = null;
  canvas.addEventListener('pointerdown', (ev) => {
    dragStart = { x: ev.clientX, y: ev.clientY };
    canvas.setPointerCapture?.(ev.pointerId);
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!dragStart) return;
    renderer.panBy(ev.clientX - dragStart.x, ev.clientY - dragStart.y);
    dragStart = { x: ev.clientX, y: ev.clientY };
    if (!state.playing) renderNow(performance.now(), false);
  });
  const endDrag = () => { dragStart = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  const seekFromEventClick = (ev) => {
    const tAttr = ev.target?.closest?.('[data-tick]')?.getAttribute('data-tick');
    if (tAttr !== null && tAttr !== undefined && state.player) {
      setPlaying(false);
      state.userToggled = true;
      state.accMs = 0;
      state.subAlpha = 0;
      state.player.seekToTick(Number(tAttr));
      renderer.snapToObservation(state.player.buildFramePackage().obs, (p) => state.player.sim.roadDirections(p));
      renderNow(performance.now(), true);
    }
  };
  eventsStrip.addEventListener('click', seekFromEventClick);
  document.getElementById('mmUpgList').addEventListener('click', seekFromEventClick);

  const syncNeatGenDag = () => {
    if (!genSlider) return;
    const gNum = Number(genSlider.value) || 16;
    const hist = brSummary.neat_history || [];
    const row = hist.find((h) => h.generation === gNum) || hist[hist.length - 1];
    const titleEl = document.getElementById('mmNeatDagTitle');
    const svgEl = document.getElementById('mmNeatDagSvg');
    if (row && titleEl && svgEl) {
      titleEl.textContent = `Gen ${row.generation} Stored NEAT Champion Genome (${row.champHiddenNodes} hidden, ${row.champEnabledConns} enabled conns)`;
      if (row.genChampionGenome) renderNeatGenomeSvg(svgEl, row.genChampionGenome);
    }
  };
  if (genSlider) {
    genSlider.addEventListener('input', syncNeatGenDag);
    document.getElementById('brPrevGenBtn')?.addEventListener('click', () => requestAnimationFrame(syncNeatGenDag));
    document.getElementById('brNextGenBtn')?.addEventListener('click', () => requestAnimationFrame(syncNeatGenDag));
    syncNeatGenDag();
  }

  const tabBr = document.getElementById('tabBR');
  if (tabBr) {
    tabBr.addEventListener('click', () => {
      requestAnimationFrame(() => {
        renderer.resetCamera();
        if (!state.userToggled && !state.playing) {
          setPlaying(true);
        } else {
          renderNow(performance.now(), true);
        }
      });
    });
  }
  window.addEventListener('resize', () => {
    if (!pane.classList.contains('hidden')) renderNow(performance.now(), false);
  });

  if (window.NEATS_SHOWCASE && typeof window.NEATS_SHOWCASE.registerRenderer === 'function') {
    window.NEATS_SHOWCASE.registerRenderer('br', () => {
      renderNow(performance.now(), false);
    });
  }

  function rafLoop(nowMs) {
    if (!pane.classList.contains('hidden') && state.playing) {
      const dt = Math.min(80, Math.max(0, nowMs - (state.lastRafMs || nowMs)));
      state.lastRafMs = nowMs;
      if (state.namespace === 'raw_snapshot') {
        state.accMs += dt * state.speed;
        if (state.accMs >= 220) {
          state.accMs = 0;
          const raw = rawById.get(state.activeId) || rawEntries[0];
          if (state.rawFrameIdx < (raw.frames?.length || 1) - 1) state.rawFrameIdx++;
          else setPlaying(false);
        }
        renderNow(nowMs, false);
      } else if (state.player) {
        const tickMs = 1000 / (TICKS_PER_SEC_1X * state.speed);
        state.accMs += dt;
        while (state.accMs >= tickMs) {
          state.accMs -= tickMs;
          if (!state.player.stepOneTick()) {
            state.subAlpha = 0;
            setPlaying(false);
            break;
          }
          const steppedPkg = state.player.buildFramePackage();
          renderer.syncObservation(steppedPkg.obs, nowMs, steppedPkg.roadDirsFn);
        }
        if (state.playing) {
          state.subAlpha = Math.max(0, Math.min(0.999, state.accMs / tickMs));
        }
        renderNow(nowMs, false);
      }
    } else {
      state.lastRafMs = nowMs;
    }
    requestAnimationFrame(rafLoop);
  }

  rebuildFilterDropdowns(true);
  loadSelectedReplay(state.activeId);
  setPlaying(!pane.classList.contains('hidden'));
  requestAnimationFrame(rafLoop);

  window.MM_REPLAY_STAGE = {
    version: '1.0.0',
    getState: () => ({
      namespace: state.namespace,
      mapFilter: state.mapFilter,
      orderFilter: state.orderFilter,
      activeId: state.activeId,
      playing: state.playing,
      speed: state.speed,
      theme: renderer.themeId,
      zoom: renderer.zoom,
      showRouteOverlay: renderer.showRouteOverlay,
      verifiedReplayCount: verifiedEntries.length,
      rawSnapshotCount: rawEntries.length,
    }),
    getHonestFrame: () => {
      if (state.namespace === 'raw_snapshot') {
        const raw = rawById.get(state.activeId) || rawEntries[0];
        const pkg = buildRawSnapshotFramePackage(raw, state.rawFrameIdx);
        return {
          replayId: raw.id,
          namespace: 'raw_snapshot',
          mapId: pkg.obs.levelId,
          tick: pkg.obs.tick,
          week: pkg.obs.week,
          day: pkg.obs.dayIndex + 1,
          dayName: pkg.obs.dayName,
          score: pkg.obs.score,
          carTraceAvailable: pkg.carTraceAvailable,
          rawCarCountInFile: pkg.rawCarCountInFile,
          houses: pkg.obs.houses.map((h) => ({ pos: { ...h.pos }, color: h.color })),
          destinations: pkg.obs.destinations.map((d) => ({ pos: { ...d.pos }, color: d.color, shape: d.shape })),
          cars: pkg.obs.cars.map((c) => ({ id: c.id, pos: { ...c.from }, route: [{ ...c.from }], routeIndex: 0, from: { ...c.from }, to: { ...c.to }, color: c.color })),
          renderedCarCount: renderer.lastRenderedCars.length,
          stateHash: pkg.stateHash,
        };
      }
      const frame = state.player.getHonestFrameState();
      return { ...frame, renderedCarCount: renderer.lastRenderedCars.length };
    },
    getRenderedCarPoses: () => renderer.lastRenderedCars.map((p) => ({ ...p })),
    selectReplay: (id) => { state.userToggled = true; setPlaying(false); replaySelect.value = id; loadSelectedReplay(id); },
    setNamespace: (ns) => { state.userToggled = true; setPlaying(false); state.namespace = ns; nsSelect.value = ns; rebuildFilterDropdowns(false); loadSelectedReplay(state.activeId); },
    setMapFilter: (m) => { state.userToggled = true; setPlaying(false); state.mapFilter = m; mapSelect.value = m; rebuildFilterDropdowns(false); loadSelectedReplay(state.activeId); },
    setOrderFilter: (o) => { state.userToggled = true; setPlaying(false); state.orderFilter = o; orderSelect.value = o; rebuildFilterDropdowns(false); loadSelectedReplay(state.activeId); },
    setTheme: (t) => setThemeUi(t),
    setPlaying: (b) => { state.userToggled = true; setPlaying(b); },
    setSpeed: (s) => { state.speed = Number(s) || 1; speedSelect.value = String(state.speed); },
    seekTick: (t) => {
      state.userToggled = true;
      setPlaying(false);
      state.accMs = 0;
      state.subAlpha = 0;
      if (state.namespace === 'raw_snapshot') {
        state.rawFrameIdx = Math.max(0, Math.min((rawById.get(state.activeId)?.frames?.length || 1) - 1, Number(t) || 0));
      } else if (state.player) {
        state.player.seekToTick(Number(t) || 0);
        renderer.snapToObservation(state.player.buildFramePackage().obs, (p) => state.player.sim.roadDirections(p));
      }
      renderNow(performance.now(), true);
    },
    toggleRouteOverlay: (b) => {
      renderer.showRouteOverlay = typeof b === 'boolean' ? b : !renderer.showRouteOverlay;
      document.getElementById('mmRouteBtn').classList.toggle('active', renderer.showRouteOverlay);
      renderNow(performance.now(), false);
    },
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { initMiniMotorwaysStage().catch(console.error); });
} else {
  initMiniMotorwaysStage().catch(console.error);
}
