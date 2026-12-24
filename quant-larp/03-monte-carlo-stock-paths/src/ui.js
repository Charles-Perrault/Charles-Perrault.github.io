(function () {
  'use strict';
  const MC = window.MonteCarloStock;
  const el = (id) => document.getElementById(id);

  const presetSelect = el('presetSelect');
  const presetDesc = el('presetDesc');
  const modelSelect = el('modelSelect');
  const studentFields = el('studentFields');
  const mertonFields = el('mertonFields');
  const subsampleRange = el('subsampleRange');
  const subsampleLabel = el('subsampleLabel');
  const logScaleCheck = el('logScaleCheck');
  const fanCanvas = el('fanCanvas');
  const distCanvas = el('distCanvas');
  const progressBar = el('progressBar');
  const progressFill = el('progressFill');
  const statusText = el('statusText');
  let keyboardInspectStep = null;
  let lastClampedNote = '';

  function setProgress(pct) {
    const p = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    progressFill.style.width = p + '%';
    if (progressBar && typeof progressBar.setAttribute === 'function') {
      progressBar.setAttribute('aria-valuenow', String(p));
    }
  }

  const sensCanvas = el('sensitivityCanvas');
  const sensMetricSelect = el('sensMetricSelect');
  const sensVarModeSelect = el('sensVarModeSelect');
  const sensPathsSelect = el('sensPathsSelect');
  const compareModelsBtn = el('compareModelsBtn');

  let currentResult = null;
  let currentComparison = null;
  let cancelRequested = false;
  let isRunning = false;
  const resultCache = new Map();

  function cacheStore(sig, res) {
    if (resultCache.has(sig)) resultCache.delete(sig);
    resultCache.set(sig, res);
    while (resultCache.size > 12) {
      const oldest = resultCache.keys().next().value;
      resultCache.delete(oldest);
    }
  }
  const boundedCache = {
    get: (sig) => resultCache.get(sig) || null,
    set: (sig, res) => cacheStore(sig, res)
  };

  for (const key of Object.keys(MC.HISTORICAL_PRESETS)) {
    const p = MC.HISTORICAL_PRESETS[key];
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.label;
    presetSelect.appendChild(opt);
  }
  presetSelect.value = 'us_broad_equity';
  applyPreset('us_broad_equity');

  function applyPreset(id) {
    const p = MC.HISTORICAL_PRESETS[id] || MC.HISTORICAL_PRESETS.custom;
    presetDesc.textContent = p.description;
    if (id !== 'custom') {
      el('driftPct').value = (p.drift * 100).toFixed(2);
      el('volPct').value = (p.volatility * 100).toFixed(2);
    }
  }

  presetSelect.addEventListener('change', () => {
    applyPreset(presetSelect.value);
    if (!currentResult) drawIdlePreview();
  });

  ['driftPct', 'volPct'].forEach((id) => {
    el(id).addEventListener('input', () => {
      presetSelect.value = 'custom';
      presetDesc.textContent = MC.HISTORICAL_PRESETS.custom.description;
    });
  });

  modelSelect.addEventListener('change', () => {
    const m = modelSelect.value;
    studentFields.style.display = m === 'student_t' ? '' : 'none';
    mertonFields.style.display = m === 'merton' ? '' : 'none';
    if (!currentResult) drawIdlePreview();
  });

  subsampleRange.addEventListener('input', () => {
    subsampleLabel.textContent = subsampleRange.value;
    if (currentResult) renderFanChart(currentResult, null);
  });

  logScaleCheck.addEventListener('change', () => {
    if (currentResult) renderFanChart(currentResult, null);
    else drawIdlePreview();
  });

  el('csvFileInput').addEventListener('change', (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      el('csvTextInput').value = String(reader.result || '');
      calibrateFromTextarea('Loaded ' + file.name);
    };
    reader.readAsText(file);
  });

  el('loadSampleCsvBtn').addEventListener('click', () => {
    const rng = MC.createPathRng(202603, 0);
    let price = 100.0;
    const lines = ['Date,Close'];
    for (let i = 0; i < 126; i++) {
      if (i > 0) {
        const r = (0.11 - 0.5 * 0.0484) / 252 + (0.22 / Math.sqrt(252)) * rng.nextStandardizedStudentT(5.5);
        price *= Math.exp(r);
      }
      lines.push('Day-' + String(i + 1).padStart(3, '0') + ',' + price.toFixed(4));
    }
    el('csvTextInput').value = lines.join('\n');
    calibrateFromTextarea('Sample 126d series');
  });

  el('applyCalibrationBtn').addEventListener('click', () => calibrateFromTextarea('Custom series'));

  function calibrateFromTextarea(label) {
    try {
      const cal = MC.calibrateFromPrices(el('csvTextInput').value, 252);
      el('startPrice').value = cal.lastPrice.toFixed(2);
      el('driftPct').value = (cal.drift * 100).toFixed(2);
      el('volPct').value = (cal.volatility * 100).toFixed(2);
      presetSelect.value = 'custom';
      el('calibrationStatus').textContent =
        label + ' (' + cal.observations + ' closes): mu=' + (cal.drift * 100).toFixed(2) +
        '%, sigma=' + (cal.volatility * 100).toFixed(2) + '%, excess kurt=' +
        cal.dailyExcessKurtosis.toFixed(2) + ', max DD=' + (cal.maxHistoricalDrawdown * 100).toFixed(1) + '%';
      if (!currentResult) drawIdlePreview();
    } catch (err) {
      el('calibrationStatus').textContent = 'Calibration error: ' + err.message;
    }
  }

  function readBoundedField(id, fallback, min, max, isInt, syncDom, clampedList) {
    const node = el(id);
    const rawStr = String(node.value ?? '').trim();
    const parsed = rawStr === '' ? NaN : Number(rawStr);
    let val = Number.isFinite(parsed) ? parsed : fallback;
    if (val < min) val = min;
    if (val > max) val = max;
    if (isInt) val = Math.round(val);
    if (syncDom && (rawStr === '' || !Number.isFinite(parsed) || Math.abs(parsed - val) > 1e-9)) {
      node.value = String(val);
      if (clampedList) clampedList.push(id);
    }
    return val;
  }

  function readConfig(overridePaths, syncDom) {
    const clamped = [];
    const startPrice = readBoundedField('startPrice', 100, 0.01, 10000000, false, syncDom, clamped);
    const driftPct = readBoundedField('driftPct', 10.5, -95, 200, false, syncDom, clamped);
    const volPct = readBoundedField('volPct', 16.5, 0, 300, false, syncDom, clamped);
    const horizonYears = readBoundedField('horizonYears', 1.0, 0.02, 30, false, syncDom, clamped);
    const steps = readBoundedField('stepsInput', 252, 4, 1260, true, syncDom, clamped);
    const uiPaths = readBoundedField('numPathsInput', 100000, 100, 500000, true, syncDom && !overridePaths, clamped);
    const batchSize = readBoundedField('batchSizeInput', 4096, 64, 50000, true, syncDom, clamped);
    const seed = readBoundedField('seedInput', 42, -2147483648, 2147483647, true, syncDom, clamped);
    const studentDof = readBoundedField('studentDof', 5.0, 2.5, 100, false, syncDom && modelSelect.value === 'student_t', clamped);
    const jumpIntensity = readBoundedField('jumpIntensity', 1.5, 0, 50, false, syncDom && modelSelect.value === 'merton', clamped);
    const jumpMeanPct = readBoundedField('jumpMeanPct', -6.0, -80, 80, false, syncDom && modelSelect.value === 'merton', clamped);
    const jumpStdPct = readBoundedField('jumpStdPct', 10.0, 0, 100, false, syncDom && modelSelect.value === 'merton', clamped);
    if (syncDom) {
      lastClampedNote = clamped.length > 0 ? ' [clamped bounds: ' + clamped.join(', ') + ']' : '';
    }
    return MC.sanitizeConfig({
      startPrice,
      drift: driftPct / 100.0,
      volatility: volPct / 100.0,
      horizonYears,
      steps,
      numPaths: overridePaths || uiPaths,
      batchSize,
      seed,
      model: modelSelect.value,
      studentDof,
      jumpIntensity,
      jumpMean: jumpMeanPct / 100.0,
      jumpStd: jumpStdPct / 100.0,
      samplePathCount: 200,
      includeSamplePaths: true,
      histBins: 2048
    });
  }

  async function executeSimulation(overridePaths) {
    if (isRunning) return;
    const cfg = readConfig(overridePaths, true);
    isRunning = true;
    cancelRequested = false;
    el('run100kBtn').disabled = true;
    el('quick5kBtn').disabled = true;
    compareModelsBtn.disabled = true;
    el('cancelBtn').disabled = false;
    setProgress(0);
    statusText.textContent = 'Simulating ' + cfg.numPaths.toLocaleString() + ' paths in bounded batches...';

    try {
      const result = await MC.simulatePathsAsync(cfg, {
        shouldCancel: () => cancelRequested,
        onProgress: (st) => {
          const pct = (st.progress * 100).toFixed(0);
          setProgress(pct);
          statusText.textContent = 'Processed ' + st.completedPaths.toLocaleString() + ' / ' + st.totalPaths.toLocaleString() + ' paths (' + pct + '%)...';
        }
      });
      currentResult = result;
      cacheStore(result.signature || MC.configSignature(result.config), result);
      setProgress(100);
      keyboardInspectStep = null; statusText.textContent = 'Completed ' + result.config.numPaths.toLocaleString() + ' paths (' + result.config.model.toUpperCase() + ', seed ' + result.config.seed + ') in ' + result.elapsedMs + ' ms.' + lastClampedNote;
      updateDashboard(result);
    } catch (err) {
      if (err && err.cancelled) {
        statusText.textContent = 'Simulation cancelled.';
        setProgress(0);
      } else {
        statusText.textContent = 'Error: ' + (err ? err.message : String(err));
      }
    } finally {
      isRunning = false;
      el('run100kBtn').disabled = false;
      el('quick5kBtn').disabled = false;
      compareModelsBtn.disabled = false;
      el('cancelBtn').disabled = true;
    }
  }

  el('run100kBtn').addEventListener('click', () => executeSimulation());
  el('quick5kBtn').addEventListener('click', () => executeSimulation(5000));
  el('randomSeedBtn').addEventListener('click', () => {
    el('seedInput').value = Math.floor(Math.random() * 1000000);
    executeSimulation();
  });
    function requestCancel() {
    if (!isRunning || cancelRequested) return;
    cancelRequested = true;
    el('cancelBtn').disabled = true;
    statusText.textContent = 'Cancelling active batch...';
  }
  el('cancelBtn').addEventListener('click', requestCancel);
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('keydown', (ev) => {
      if (ev && ev.key === 'Escape' && isRunning) requestCancel();
    });
  }

  function fmtMoney(v) {
    if (!Number.isFinite(v)) return '—';
    return '$' + v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtPct(v, signed) {
    if (!Number.isFinite(v)) return '—';
    return (signed && v > 0 ? '+' : '') + v.toFixed(2) + '%';
  }

  function updateDashboard(res) {
    const s = res.summary;
    const a = res.analytical;
    const S0 = res.config.startPrice;

    const ci = res.confidenceIntervals;
    el('kpiProbLoss').textContent = fmtPct(s.probLoss * 100, false);
    el('kpiProbLossSub').textContent = '95% CI [' + (ci.probLoss.low * 100).toFixed(2) + '%, ' + (ci.probLoss.high * 100).toFixed(2) + '%]' + (a.probLoss !== null ? ' · Analytic ' + (a.probLoss * 100).toFixed(2) + '%' : '');
    el('kpiMedian').textContent = fmtMoney(s.medianPrice);
    el('kpiMedianSub').textContent = '95% CI [' + fmtMoney(ci.median.priceLow) + ', ' + fmtMoney(ci.median.priceHigh) + ']';
    el('kpiMean').textContent = fmtMoney(s.meanPrice);
    el('kpiMeanSub').textContent = '±' + fmtMoney(s.seMeanPrice) + ' SE' + (a.expectedPrice !== null ? ' (Analytic ' + fmtMoney(a.expectedPrice) + ')' : '');
    el('kpiTail').textContent = fmtPct(s.var95ReturnPct, true) + ' / ' + fmtPct(s.cvar95ReturnPct, true);
    el('kpiTailSub').textContent = 'CVaR95 95% CI [' + fmtPct(ci.cvar95.returnLowPct, true) + ', ' + fmtPct(ci.cvar95.returnHighPct, true) + ']';
    el('kpiBand').textContent = fmtMoney(s.p05) + ' – ' + fmtMoney(s.p95);
    el('kpiBandSub').textContent = 'Log skew ' + s.logSkewness.toFixed(2) + ' · Excess kurt ' + s.logExcessKurtosis.toFixed(2);
    el('kpiMem').textContent = res.memory.allocatedMB.toFixed(2) + ' MB';
    el('kpiMemSub').textContent = (res.memory.reductionRatio * 100).toFixed(1) + '% smaller than ' + res.memory.naiveFullMatrixMB.toFixed(0) + ' MB matrix';

    const rows = [
      ['Expected Price E[S_T]', fmtMoney(s.meanPrice), a.expectedPrice !== null ? fmtMoney(a.expectedPrice) : 'N/A (inf MGF)', a.expectedPrice !== null ? fmtPct(((s.meanPrice - a.expectedPrice) / a.expectedPrice) * 100, true) : '—'],
      ['Price StdDev SD[S_T]', fmtMoney(s.priceStd), a.priceStd !== null ? fmtMoney(a.priceStd) : 'N/A', a.priceStd !== null && a.priceStd > 0 ? fmtPct(((s.priceStd - a.priceStd) / a.priceStd) * 100, true) : '—'],
      ['Median Price (P50)', fmtMoney(s.medianPrice), a.medianPrice !== null ? fmtMoney(a.medianPrice) : 'Jump mixture', a.medianPrice !== null ? fmtPct(((s.medianPrice - a.medianPrice) / a.medianPrice) * 100, true) : '—'],
      ['Prob of Loss P(S_T < S_0)', fmtPct(s.probLoss * 100, false), a.probLoss !== null ? fmtPct(a.probLoss * 100, false) : 'Monte Carlo', a.probLoss !== null ? ((s.probLoss - a.probLoss) * 100).toFixed(2) + ' pp' : '—'],
      ['Log-Return Mean', s.logMean.toFixed(5), a.logMean.toFixed(5), (s.logMean - a.logMean).toFixed(5)],
      ['Log-Return StdDev', s.logStd.toFixed(5), a.logStd.toFixed(5), (s.logStd - a.logStd).toFixed(5)],
      ['Log Excess Kurtosis', s.logExcessKurtosis.toFixed(4), Number.isFinite(a.logExcessKurtosis) ? a.logExcessKurtosis.toFixed(4) : 'Infinity', Number.isFinite(a.logExcessKurtosis) ? (s.logExcessKurtosis - a.logExcessKurtosis).toFixed(4) : 'Capped']
    ];
    el('validationTableBody').innerHTML = rows.map((r) => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td><td>' + r[3] + '</td></tr>').join('');

    const cList = el('caveatList');
    cList.innerHTML = '';
    for (const item of res.caveats) {
      const li = document.createElement('li');
      li.textContent = item;
      cList.appendChild(li);
    }
    if (typeof fanCanvas.setAttribute === 'function') { fanCanvas.setAttribute('aria-label', 'Trajectory fan chart for ' + res.config.numPaths.toLocaleString() + ' paths: median terminal price ' + fmtMoney(s.medianPrice) + ', P05 to P95 range ' + fmtMoney(s.p05) + ' to ' + fmtMoney(s.p95) + ', loss probability ' + (s.probLoss * 100).toFixed(2) + '%.'); } if (typeof distCanvas.setAttribute === 'function') { distCanvas.setAttribute('aria-label', 'Terminal price distribution: ' + (s.probLoss * 100).toFixed(2) + '% below start price ' + fmtMoney(S0) + ', 95% CVaR ' + fmtPct(s.cvar95ReturnPct, true) + '.'); } renderFanChart(res, null);
    renderDistChart(res);
  }

  function prepareCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(180, Math.floor(rect.height));
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function drawIdlePreview() {
    const cfg = readConfig(1000);
    const { ctx, w, h } = prepareCanvas(fanCanvas);
    const pad = { l: 62, r: 22, t: 20, b: 32 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const S0 = cfg.startPrice;
    const T = cfg.horizonYears;
    const pLow = S0 * Math.exp((cfg.drift - 0.5 * cfg.volatility * cfg.volatility) * T - 1.75 * cfg.volatility * Math.sqrt(T));
    const pHigh = S0 * Math.exp((cfg.drift - 0.5 * cfg.volatility * cfg.volatility) * T + 1.75 * cfg.volatility * Math.sqrt(T));
    const yMin = Math.min(S0 * 0.85, pLow * 0.95);
    const yMax = Math.max(S0 * 1.15, pHigh * 1.05);
    const useLog = logScaleCheck.checked;
    const mapY = (v) => pad.t + ph * (1 - (useLog ? (Math.log(Math.max(1e-6, v)) - Math.log(yMin)) / (Math.log(yMax) - Math.log(yMin)) : (v - yMin) / (yMax - yMin)));
    ctx.strokeStyle = '#1d284a';
    for (let g = 0; g <= 4; g++) {
      const yv = yMin + (g / 4) * (yMax - yMin);
      const py = mapY(yv);
      ctx.beginPath(); ctx.moveTo(pad.l, py); ctx.lineTo(w - pad.r, py); ctx.stroke();
      ctx.fillStyle = '#8fa0cc'; ctx.font = '11px sans-serif'; ctx.textAlign = 'right';
      ctx.fillText('$' + yv.toFixed(0), pad.l - 7, py + 4);
    }
    ctx.setLineDash([5, 4]); ctx.strokeStyle = '#fb7185';
    ctx.beginPath(); ctx.moveTo(pad.l, mapY(S0)); ctx.lineTo(w - pad.r, mapY(S0)); ctx.stroke();
    ctx.setLineDash([]); ctx.strokeStyle = '#a78bfa'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const px = pad.l + (i / 60) * pw;
      const py = mapY(S0 * Math.exp(cfg.drift * (i / 60) * T));
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = '#e7ecff'; ctx.font = '12px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('Analytical E[S_t] preview · Click "Simulate Paths" to run 100,000 paths on demand.', pad.l + 14, pad.t + 22);

    const d = prepareCanvas(distCanvas);
    d.ctx.fillStyle = '#8fa0cc'; d.ctx.font = '12px sans-serif'; d.ctx.textAlign = 'center';
    d.ctx.fillText('Terminal distribution renders on demand after running simulation.', d.w / 2, d.h / 2);
    if (!currentComparison) drawIdleSensitivity();
  }

  function drawIdleSensitivity() {
    const s = prepareCanvas(sensCanvas);
    s.ctx.fillStyle = '#8fa0cc'; s.ctx.font = '12px sans-serif'; s.ctx.textAlign = 'center';
    s.ctx.fillText('Shared-seed model sensitivity & 95% tail CIs render on demand when "Compare Models" is clicked.', s.w / 2, s.h / 2);
  }

  function renderFanChart(res, hoverStep) {
    const { ctx, w, h } = prepareCanvas(fanCanvas);
    const pad = { l: 66, r: 22, t: 18, b: 32 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const steps = res.config.steps;
    const S0 = res.config.startPrice;
    const bands = res.series.bands;
    const visibleCount = Math.min(Number(subsampleRange.value) || 0, res.series.samplePaths.length);
    const useLog = logScaleCheck.checked;

    let yMin = S0 * 0.9, yMax = S0 * 1.1;
    for (let t = 0; t <= steps; t++) {
      if (bands.p05[t] < yMin) yMin = bands.p05[t];
      if (bands.p95[t] > yMax) yMax = bands.p95[t];
      if (res.series.meanPath[t] > yMax) yMax = res.series.meanPath[t];
    }
    for (let m = 0; m < visibleCount; m++) {
      const sp = res.series.samplePaths[m];
      for (let t = 0; t <= steps; t += Math.max(1, Math.floor(steps / 64))) {
        if (sp[t] < yMin) yMin = sp[t];
        if (sp[t] > yMax) yMax = sp[t];
      }
    }
    yMin = Math.max(1e-4, yMin * 0.95);
    yMax = Math.max(yMin * 1.05, yMax * 1.04);

    const mapX = (t) => pad.l + (t / steps) * pw;
    const mapY = (v) => {
      const c = Math.max(yMin, Math.min(yMax, v));
      const frac = useLog ? (Math.log(c) - Math.log(yMin)) / (Math.log(yMax) - Math.log(yMin)) : (c - yMin) / (yMax - yMin);
      return pad.t + ph * (1 - frac);
    };

    ctx.strokeStyle = '#1b2546'; ctx.lineWidth = 1; ctx.font = '11px sans-serif';
    for (let g = 0; g <= 5; g++) {
      const frac = g / 5;
      const val = useLog ? Math.exp(Math.log(yMin) + frac * (Math.log(yMax) - Math.log(yMin))) : yMin + frac * (yMax - yMin);
      const py = pad.t + ph * (1 - frac);
      ctx.beginPath(); ctx.moveTo(pad.l, py); ctx.lineTo(w - pad.r, py); ctx.stroke();
      ctx.fillStyle = '#8fa0cc'; ctx.textAlign = 'right';
      ctx.fillText('$' + (val >= 100 ? val.toFixed(0) : val.toFixed(2)), pad.l - 7, py + 4);
    }
    for (let gx = 0; gx <= 4; gx++) {
      const px = pad.l + (gx / 4) * pw;
      ctx.beginPath(); ctx.moveTo(px, pad.t); ctx.lineTo(px, pad.t + ph); ctx.stroke();
      ctx.fillStyle = '#8fa0cc'; ctx.textAlign = 'center';
      ctx.fillText(((gx / 4) * res.config.horizonYears).toFixed(2) + 'y', px, h - 10);
    }

    function fillBand(lo, hi, color) {
      ctx.fillStyle = color; ctx.beginPath();
      for (let t = 0; t <= steps; t++) { const x = mapX(t), y = mapY(hi[t]); if (t === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      for (let t = steps; t >= 0; t--) ctx.lineTo(mapX(t), mapY(lo[t]));
      ctx.closePath(); ctx.fill();
    }
    fillBand(bands.p05, bands.p95, 'rgba(56, 189, 248, 0.13)');
    fillBand(bands.p10, bands.p90, 'rgba(56, 189, 248, 0.15)');
    fillBand(bands.p25, bands.p75, 'rgba(56, 189, 248, 0.24)');

    if (visibleCount > 0) {
      ctx.lineWidth = 0.85;
      const stride = steps > 400 ? 2 : 1;
      for (let m = 0; m < visibleCount; m++) {
        const sp = res.series.samplePaths[m];
        ctx.strokeStyle = sp[steps] < S0 ? 'rgba(251, 113, 133, 0.22)' : 'rgba(45, 212, 191, 0.20)';
        ctx.beginPath();
        for (let t = 0; t <= steps; t += stride) { const x = mapX(t), y = mapY(sp[t]); if (t === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
        if (steps % stride !== 0) ctx.lineTo(mapX(steps), mapY(sp[steps]));
        ctx.stroke();
      }
    }

    ctx.setLineDash([5, 4]); ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(pad.l, mapY(S0)); ctx.lineTo(w - pad.r, mapY(S0)); ctx.stroke();
    ctx.setLineDash([]);

    function strokeLine(arr, color, width) {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
      for (let t = 0; t <= steps; t++) { const x = mapX(t), y = mapY(arr[t]); if (t === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.stroke();
    }
    strokeLine(res.series.meanPath, '#a78bfa', 2.0);
    strokeLine(bands.p50, '#f8fafc', 2.2);

    if (hoverStep !== null && hoverStep >= 0 && hoverStep <= steps) {
      const hx = mapX(hoverStep);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(hx, pad.t); ctx.lineTo(hx, pad.t + ph); ctx.stroke();
    }
  }

  fanCanvas.addEventListener('mousemove', (ev) => {
    if (!currentResult) return;
    const rect = fanCanvas.getBoundingClientRect();
    const pw = rect.width - 88;
    const relX = ev.clientX - rect.left - 66;
    if (relX < 0 || relX > pw) return;
    const step = Math.round((relX / pw) * currentResult.config.steps);
    const b = currentResult.series.bands;
    el('fanHoverReadout').textContent =
      'Step ' + step + '/' + currentResult.config.steps + ' (t=' + currentResult.series.timeYears[step].toFixed(3) + 'y) · ' +
      'P05 ' + fmtMoney(b.p05[step]) + ' · P25 ' + fmtMoney(b.p25[step]) + ' · Median ' + fmtMoney(b.p50[step]) +
      ' · Mean ' + fmtMoney(currentResult.series.meanPath[step]) + ' · P75 ' + fmtMoney(b.p75[step]) + ' · P95 ' + fmtMoney(b.p95[step]);
    renderFanChart(currentResult, step);
  });
    function inspectFanStep(step) {
    if (!currentResult) return;
    const clampedStep = Math.max(0, Math.min(currentResult.config.steps, step));
    keyboardInspectStep = clampedStep;
    const b = currentResult.series.bands;
    el('fanHoverReadout').textContent =
      'Step ' + clampedStep + '/' + currentResult.config.steps + ' (t=' + currentResult.series.timeYears[clampedStep].toFixed(3) + 'y) · ' +
      'P05 ' + fmtMoney(b.p05[clampedStep]) + ' · P25 ' + fmtMoney(b.p25[clampedStep]) + ' · Median ' + fmtMoney(b.p50[clampedStep]) +
      ' · Mean ' + fmtMoney(currentResult.series.meanPath[clampedStep]) + ' · P75 ' + fmtMoney(b.p75[clampedStep]) + ' · P95 ' + fmtMoney(b.p95[clampedStep]);
    renderFanChart(currentResult, clampedStep);
  }
  fanCanvas.addEventListener('mouseleave', () => { if (currentResult) renderFanChart(currentResult, null); });
  fanCanvas.addEventListener('keydown', (ev) => {
    if (!currentResult || !ev) return;
    const maxS = currentResult.config.steps;
    const cur = keyboardInspectStep === null ? maxS : keyboardInspectStep;
    const jump = Math.max(1, Math.round(maxS / 12));
    if (ev.key === 'ArrowLeft') { if (ev.preventDefault) ev.preventDefault(); inspectFanStep(cur - 1); }
    else if (ev.key === 'ArrowRight') { if (ev.preventDefault) ev.preventDefault(); inspectFanStep(cur + 1); }
    else if (ev.key === 'PageDown') { if (ev.preventDefault) ev.preventDefault(); inspectFanStep(cur - jump); }
    else if (ev.key === 'PageUp') { if (ev.preventDefault) ev.preventDefault(); inspectFanStep(cur + jump); }
    else if (ev.key === 'Home') { if (ev.preventDefault) ev.preventDefault(); inspectFanStep(0); }
    else if (ev.key === 'End') { if (ev.preventDefault) ev.preventDefault(); inspectFanStep(maxS); }
  });

  function renderDistChart(res) {
    const { ctx, w, h } = prepareCanvas(distCanvas);
    const pad = { l: 66, r: 22, t: 22, b: 34 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const ep = res.endpointHistogram;
    const counts = ep.counts;
    const bins = counts.length;
    const maxCount = Math.max(1, ...counts);
    const S0 = res.config.startPrice;
    const mapX = (p) => pad.l + ((p - ep.minEdge) / (ep.maxEdge - ep.minEdge)) * pw;

    ctx.strokeStyle = '#1b2546';
    for (let g = 0; g <= 3; g++) {
      const py = pad.t + (g / 3) * ph;
      ctx.beginPath(); ctx.moveTo(pad.l, py); ctx.lineTo(w - pad.r, py); ctx.stroke();
    }
    const barW = Math.max(1, pw / bins - 1);
    for (let b = 0; b < bins; b++) {
      const mid = ep.minEdge + (b + 0.5) * ep.binWidth;
      const bh = (counts[b] / maxCount) * ph;
      ctx.fillStyle = mid < S0 ? 'rgba(251, 113, 133, 0.68)' : 'rgba(45, 212, 191, 0.62)';
      ctx.fillRect(pad.l + (b / bins) * pw, pad.t + ph - bh, barW, bh);
    }
    function marker(price, label, color, yOff) {
      if (price < ep.minEdge || price > ep.maxEdge) return;
      const mx = mapX(price);
      ctx.strokeStyle = color; ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.moveTo(mx, pad.t); ctx.lineTo(mx, pad.t + ph); ctx.stroke();
      ctx.fillStyle = color; ctx.font = '11px sans-serif';
      ctx.textAlign = mx > w - 90 ? 'right' : 'left';
      ctx.fillText(label, mx + (mx > w - 90 ? -4 : 4), pad.t + yOff);
    }
    marker(S0, 'S0 ' + fmtMoney(S0), '#fb7185', 12);
    marker(res.summary.p05, 'P05 ' + fmtMoney(res.summary.p05), '#fbbf24', 26);
    marker(res.summary.medianPrice, 'P50 ' + fmtMoney(res.summary.medianPrice), '#f8fafc', 12);
    marker(res.summary.p95, 'P95 ' + fmtMoney(res.summary.p95), '#fbbf24', 26);

    ctx.fillStyle = '#8fa0cc'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
    for (let gx = 0; gx <= 5; gx++) {
      const val = ep.minEdge + (gx / 5) * (ep.maxEdge - ep.minEdge);
      ctx.fillText('$' + (val >= 100 ? val.toFixed(0) : val.toFixed(2)), pad.l + (gx / 5) * pw, h - 10);
    }
  }

  async function executeModelComparison() {
    if (isRunning) return;
    const pathChoice = sensPathsSelect.value;
    const cmpPaths = pathChoice === 'main' ? Number(el('numPathsInput').value) : Number(pathChoice);
    const varianceMatched = sensVarModeSelect.value !== 'additive';
    const baseCfg = readConfig(cmpPaths, true);

    isRunning = true;
    cancelRequested = false;
    el('run100kBtn').disabled = true;
    el('quick5kBtn').disabled = true;
    compareModelsBtn.disabled = true;
    el('cancelBtn').disabled = false;
    setProgress(0);
    statusText.textContent = 'Comparing GBM, Student-t & Merton sequentially (seed ' + baseCfg.seed + ', ' + baseCfg.numPaths.toLocaleString() + ' paths)...';

    try {
      const cmp = await MC.compareModelSensitivityAsync(baseCfg, {
        varianceMatched,
        cache: boundedCache,
        shouldCancel: () => cancelRequested,
        onProgress: (p) => {
          const pct = Math.round(p.overallProgress * 100);
          setProgress(pct);
          statusText.textContent =
            'Model ' + (p.modelIndex + 1) + '/' + p.modelCount + ' (' + p.modelId.toUpperCase() + ')' +
            (p.fromCache ? ' [reused cache]' : ': ' + p.completedPaths.toLocaleString() + '/' + p.totalPaths.toLocaleString() + ' paths') +
            ' (' + pct + '%)';
        }
      });
      currentComparison = cmp;
      const cacheHits = cmp.models.filter((m) => m.fromCache).length;
      setProgress(100);
      statusText.textContent =
        'Model comparison ready (seed ' + cmp.seed + ', ' + cmp.numPaths.toLocaleString() + ' paths/model, ' +
        cacheHits + '/' + cmp.models.length + ' from cache).' + lastClampedNote;
      updateSensitivityView(cmp);
    } catch (err) {
      if (err && err.cancelled) {
        statusText.textContent = 'Model comparison cancelled.';
        setProgress(0);
      } else {
        statusText.textContent = 'Comparison error: ' + (err ? err.message : String(err));
      }
    } finally {
      isRunning = false;
      el('run100kBtn').disabled = false;
      el('quick5kBtn').disabled = false;
      compareModelsBtn.disabled = false;
      el('cancelBtn').disabled = true;
    }
  }

  compareModelsBtn.addEventListener('click', executeModelComparison);
  sensMetricSelect.addEventListener('change', () => {
    if (currentComparison) renderSensitivityChart(currentComparison);
  });
  [sensVarModeSelect, sensPathsSelect].forEach((sel) => {
    sel.addEventListener('change', () => {
      const pathChoice = sensPathsSelect.value;
      const cmpPaths = pathChoice === 'main' ? Number(el('numPathsInput').value) : Number(pathChoice);
      const varianceMatched = sensVarModeSelect.value !== 'additive';
      const baseCfg = readConfig(cmpPaths, true);
      const specs = MC.buildSensitivityModelSpecs(baseCfg, { varianceMatched });
      if (specs.every((sp) => resultCache.has(MC.configSignature(sp.config)))) {
        currentComparison = MC.compareModelSensitivitySync(baseCfg, { varianceMatched, cache: boundedCache });
        updateSensitivityView(currentComparison);
      } else if (currentComparison) {
        el('sensitivitySummaryNote').textContent = 'Comparison settings changed — click "Compare Models" to evaluate updated configuration.';
      }
    });
  });

  function updateSensitivityView(cmp) {
    renderSensitivityChart(cmp);
    const gbmCvar99 = cmp.models[0].result.confidenceIntervals.cvar99.returnPct;
    const tbody = el('sensitivityTableBody');
    tbody.innerHTML = cmp.models.map((m) => {
      const ci = m.result.confidenceIntervals;
      const delta = ci.cvar99.returnPct - gbmCvar99;
      const deltaStr = m.id === 'gbm'
        ? '<span class="muted-note">Baseline</span>'
        : '<span class="' + (delta < 0 ? 'loss-text' : 'gain-text') + '">' + fmtPct(delta, true) + ' pp</span>';
      const cacheBadge = m.fromCache ? '<span class="badge-cache">Cached</span>' : '';
      return '<tr>' +
        '<td class="assumption-cell"><strong>' + m.assumptions.shortTitle + '</strong>' + cacheBadge +
          '<div class="assumption-sub">' + m.assumptions.assumptionSummary + '</div>' +
          '<div class="assumption-sub"><em>' + m.assumptions.tailBehavior + '</em></div></td>' +
        '<td>' + (ci.probLoss.estimate * 100).toFixed(2) + '%<span class="ci-sub">[' + (ci.probLoss.low * 100).toFixed(2) + '%, ' + (ci.probLoss.high * 100).toFixed(2) + '%]</span></td>' +
        '<td>' + fmtPct(ci.var95.returnPct, true) + '<span class="ci-sub">[' + fmtPct(ci.var95.returnLowPct, true) + ', ' + fmtPct(ci.var95.returnHighPct, true) + ']</span></td>' +
        '<td>' + fmtPct(ci.cvar95.returnPct, true) + '<span class="ci-sub">[' + fmtPct(ci.cvar95.returnLowPct, true) + ', ' + fmtPct(ci.cvar95.returnHighPct, true) + ']</span></td>' +
        '<td>' + fmtPct(ci.cvar99.returnPct, true) + '<span class="ci-sub">[' + fmtPct(ci.cvar99.returnLowPct, true) + ', ' + fmtPct(ci.cvar99.returnHighPct, true) + ']</span></td>' +
        '<td>' + deltaStr + '</td>' +
      '</tr>';
    }).join('');
  }

  function renderSensitivityChart(cmp) {
    const metricKey = sensMetricSelect.value;
    const sp = cmp.metricSpreads[metricKey] || cmp.metricSpreads.cvar99ReturnPct;
    const { ctx, w, h } = prepareCanvas(sensCanvas);
    const compact = w < 580;
    const pad = compact ? { l: 18, r: 18, t: 30, b: 28 } : { l: 195, r: 155, t: 28, b: 32 };
    const pw = Math.max(100, w - pad.l - pad.r);
    const ph = h - pad.t - pad.b;
    if (typeof sensCanvas.setAttribute === 'function') {
      sensCanvas.setAttribute('aria-label', sp.label + ' comparison across GBM, Student-t, and Merton: structural spread ' + sp.assumptionSpread.toFixed(2) + ' percentage points.');
    }

    let xMin = Infinity, xMax = -Infinity;
    for (const v of sp.values) {
      if (v.low < xMin) xMin = v.low;
      if (v.high > xMax) xMax = v.high;
    }
    const span = Math.max(0.5, xMax - xMin);
    xMin -= span * 0.18;
    xMax += span * 0.18;
    const mapX = (val) => pad.l + ((val - xMin) / (xMax - xMin)) * pw;

    ctx.strokeStyle = '#1b2546'; ctx.lineWidth = 1; ctx.font = '11px sans-serif';
    for (let g = 0; g <= 4; g++) {
      const xv = xMin + (g / 4) * (xMax - xMin);
      const px = mapX(xv);
      ctx.beginPath(); ctx.moveTo(px, pad.t); ctx.lineTo(px, pad.t + ph); ctx.stroke();
      ctx.fillStyle = '#8fa0cc'; ctx.textAlign = 'center';
      ctx.fillText(xv.toFixed(1) + '%', px, h - 10);
    }

    const sxLo = mapX(sp.minEstimate);
    const sxHi = mapX(sp.maxEstimate);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.13)';
    ctx.fillRect(sxLo, pad.t, Math.max(2, sxHi - sxLo), ph);
    ctx.setLineDash([4, 3]); ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
    ctx.beginPath(); ctx.moveTo(sxLo, pad.t); ctx.lineTo(sxLo, pad.t + ph); ctx.moveTo(sxHi, pad.t); ctx.lineTo(sxHi, pad.t + ph); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fbbf24'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Model-Assumption Spread: ' + sp.assumptionSpread.toFixed(2) + ' pp', 0.5 * (sxLo + sxHi), pad.t - 8);

    const colors = { gbm: '#38bdf8', student_t: '#a78bfa', merton: '#fb7185' };
    const rowH = ph / sp.values.length;
    sp.values.forEach((v, idx) => {
      const cy = compact ? (pad.t + (idx + 0.65) * rowH) : (pad.t + (idx + 0.5) * rowH);
      const xLo = mapX(v.low);
      const xHi = mapX(v.high);
      const xEst = mapX(v.est);
      const col = colors[v.model] || '#38bdf8';
      const totVol = (cmp.models[idx].assumptions.effectiveTotalLogVol * 100).toFixed(1);

      if (compact) {
        ctx.fillStyle = '#e7ecff'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
        ctx.fillText(v.shortTitle + ' (vol ' + totVol + '%) · ' + v.est.toFixed(2) + '% [' + v.low.toFixed(2) + ', ' + v.high.toFixed(2) + ']', pad.l, cy - 11);
      } else {
        ctx.fillStyle = '#e7ecff'; ctx.font = '12px sans-serif'; ctx.textAlign = 'right';
        ctx.fillText(v.shortTitle, pad.l - 12, cy - 2);
        ctx.fillStyle = '#8fa0cc'; ctx.font = '10px sans-serif';
        ctx.fillText('tot log-vol ' + totVol + '%', pad.l - 12, cy + 12);
        ctx.fillStyle = '#e7ecff'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
        ctx.fillText(v.est.toFixed(2) + '% [' + v.low.toFixed(2) + ', ' + v.high.toFixed(2) + ']', pad.l + pw + 10, cy + 4);
      }

      ctx.strokeStyle = col; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(xLo, cy); ctx.lineTo(xHi, cy);
      ctx.moveTo(xLo, cy - 5); ctx.lineTo(xLo, cy + 5);
      ctx.moveTo(xHi, cy - 5); ctx.lineTo(xHi, cy + 5);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(xEst, cy, 4.2, 0, Math.PI * 2); ctx.fill();
    });

    const ratioTxt = sp.assumptionToSamplingRatio !== null
      ? sp.assumptionToSamplingRatio.toFixed(1) + 'x wider than max 95% MC sampling half-width (±' + sp.maxSamplingHalfWidth95.toFixed(2) + ' pp)'
      : 'zero sampling spread';
    el('sensitivitySummaryNote').textContent =
      sp.label + ' · Seed ' + cmp.seed + ' (' + cmp.numPaths.toLocaleString() + ' paths/model, ' +
      (cmp.varianceMatched ? 'matched total log-variance' : 'additive jump overlay') + ') · ' +
      'Structural spread = ' + sp.assumptionSpread.toFixed(2) + ' pp (' + ratioTxt + ') · Estimator: ' + sp.ciMethod + '.';
  }
  window.addEventListener('resize', () => {
    if (currentResult) { renderFanChart(currentResult, null); renderDistChart(currentResult); }
    else drawIdlePreview();
    if (currentComparison) renderSensitivityChart(currentComparison);
    else drawIdleSensitivity();
  });
  drawIdlePreview();
})();