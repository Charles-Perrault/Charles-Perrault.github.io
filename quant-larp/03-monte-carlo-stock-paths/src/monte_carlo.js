(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MonteCarloStock = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const HISTORICAL_PRESETS = {
    custom: {
      id: 'custom',
      label: 'Custom Parameters',
      period: 'User-configured',
      drift: 0.09,
      volatility: 0.20,
      description: 'Manually configured annualized drift (mu) and volatility (sigma).'
    },
    us_broad_equity: {
      id: 'us_broad_equity',
      label: 'US Large-Cap Broad Index (Stylized 1950-2024)',
      period: '1950-2024 stylized daily total-return regime',
      drift: 0.105,
      volatility: 0.165,
      description: 'Long-run broad US equity total-return proxy (~10.5% arithmetic drift, ~16.5% annualized vol).'
    },
    high_growth_tech: {
      id: 'high_growth_tech',
      label: 'High-Beta Growth / Semiconductor Regime',
      period: '2014-2024 stylized large-cap growth regime',
      drift: 0.16,
      volatility: 0.34,
      description: 'Elevated expected drift paired with wide dispersion and substantial drawdown risk.'
    },
    defensive_value: {
      id: 'defensive_value',
      label: 'Defensive Staples / Regulated Utility Regime',
      period: '1990-2024 stylized low-volatility regime',
      drift: 0.07,
      volatility: 0.125,
      description: 'Lower annualized volatility and moderate nominal drift.'
    },
    stressed_bear: {
      id: 'stressed_bear',
      label: 'Macro Stress / Volatility Spike Regime',
      period: 'Crisis-calibrated stress scenario',
      drift: -0.08,
      volatility: 0.45,
      description: 'Negative drift with crisis-level volatility for downside stress testing.'
    }
  };

  function splitmix32(h) {
    h = (h + 0x9e3779b9) | 0;
    let t = h ^ (h >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t = t ^ (t >>> 15);
    t = Math.imul(t, 0x735a2d97);
    return (t ^ (t >>> 15)) >>> 0;
  }

  function createPathRng(masterSeed, pathIndex) {
    const base = (Number(masterSeed) | 0) ^ Math.imul((pathIndex + 1) | 0, 0x85ebca6b);
    let s0 = splitmix32(base);
    let s1 = splitmix32((base + 0x9e3779b9) | 0);
    let s2 = splitmix32((base + 0x3c6ef372) | 0);
    let s3 = splitmix32((base + 0xdaa66d2b) | 0);
    if ((s0 | s1 | s2 | s3) === 0) s0 = 1;
    let hasSpare = false;
    let spare = 0;

    function nextUint32() {
      const result = Math.imul((s1 * 5) | 0, 1);
      const rot = ((result << 7) | (result >>> 25)) >>> 0;
      const out = Math.imul(rot, 9) >>> 0;
      const t = (s1 << 9) >>> 0;
      s2 = (s2 ^ s0) >>> 0;
      s3 = (s3 ^ s1) >>> 0;
      s1 = (s1 ^ s2) >>> 0;
      s0 = (s0 ^ s3) >>> 0;
      s2 = (s2 ^ t) >>> 0;
      s3 = ((s3 << 11) | (s3 >>> 21)) >>> 0;
      return out;
    }

    function nextUniform() {
      return (nextUint32() + 0.5) / 4294967296.0;
    }

    function nextNormal() {
      if (hasSpare) {
        hasSpare = false;
        return spare;
      }
      let u = 0, v = 0, s = 0;
      do {
        u = nextUniform() * 2.0 - 1.0;
        v = nextUniform() * 2.0 - 1.0;
        s = u * u + v * v;
      } while (s >= 1.0 || s === 0.0);
      const mul = Math.sqrt((-2.0 * Math.log(s)) / s);
      spare = v * mul;
      hasSpare = true;
      return u * mul;
    }

    function nextGamma(alpha) {
      const d = alpha - 1.0 / 3.0;
      const c = 1.0 / Math.sqrt(9.0 * d);
      while (true) {
        let x = 0;
        let v = 0;
        do {
          x = nextNormal();
          v = 1.0 + c * x;
        } while (v <= 0.0);
        v = v * v * v;
        const u = nextUniform();
        const x2 = x * x;
        if (u < 1.0 - 0.0331 * x2 * x2) return d * v;
        if (Math.log(u) < 0.5 * x2 + d * (1.0 - v + Math.log(v))) return d * v;
      }
    }

    function nextStandardizedStudentT(dof) {
      const z = nextNormal();
      const chiSq = 2.0 * nextGamma(0.5 * dof);
      return (z * Math.sqrt(dof - 2.0)) / Math.sqrt(chiSq);
    }

    function nextPoisson(mean) {
      if (mean <= 0) return 0;
      if (mean < 30) {
        const L = Math.exp(-mean);
        let k = 0;
        let p = 1.0;
        do {
          k++;
          p *= nextUniform();
        } while (p > L);
        return k - 1;
      }
      const approx = Math.round(mean + Math.sqrt(mean) * nextNormal());
      return approx < 0 ? 0 : approx;
    }

    return {
      nextUint32,
      nextUniform,
      nextNormal,
      nextStandardizedStudentT,
      nextPoisson
    };
  }

  function normalCdf(x) {
    if (x === Infinity) return 1;
    if (x === -Infinity) return 0;
    const neg = x < 0;
    const z = Math.abs(x) / Math.SQRT2;
    const t = 1.0 / (1.0 + 0.3275911 * z);
    const a1 = 0.254829592;
    const a2 = -0.284496736;
    const a3 = 1.421413741;
    const a4 = -1.453152027;
    const a5 = 1.061405429;
    const erf = 1.0 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-z * z);
    return neg ? 0.5 * (1.0 - erf) : 0.5 * (1.0 + erf);
  }

  function normalInv(p) {
    if (p <= 0) return -Infinity;
    if (p >= 1) return Infinity;
    const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    const pLow = 0.02425;
    const pHigh = 1.0 - pLow;
    if (p < pLow) {
      const q = Math.sqrt(-2.0 * Math.log(p));
      return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
        ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1.0);
    }
    if (p <= pHigh) {
      const q = p - 0.5;
      const r = q * q;
      return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
        (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1.0);
    }
    const q = Math.sqrt(-2.0 * Math.log(1.0 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1.0);
  }

  function sanitizeConfig(raw) {
    const cfg = Object.assign({
      startPrice: 100,
      drift: 0.09,
      volatility: 0.20,
      horizonYears: 1.0,
      steps: 252,
      numPaths: 100000,
      batchSize: 4096,
      seed: 42,
      model: 'gbm',
      studentDof: 5.0,
      studentStepCapSigma: 50.0,
      jumpIntensity: 1.5,
      jumpMean: -0.06,
      jumpStd: 0.10,
      samplePathCount: 100,
      includeSamplePaths: true,
      histBins: 2048
    }, raw || {});

    function clampNum(val, fallback, min, max) {
      if (val === '' || val === null || val === undefined) return fallback;
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.max(min, Math.min(max, n));
    }
    cfg.startPrice = clampNum(cfg.startPrice, 100, 0.0001, 1e7);
    cfg.drift = clampNum(cfg.drift, 0.09, -0.95, 2.00);
    cfg.volatility = clampNum(cfg.volatility, 0.20, 0.0, 3.00);
    cfg.horizonYears = clampNum(cfg.horizonYears, 1.0, 1 / 365, 30.0);
    cfg.steps = Math.round(clampNum(cfg.steps, 252, 1, 2520));
    cfg.numPaths = Math.round(clampNum(cfg.numPaths, 100000, 10, 1000000));
    cfg.batchSize = Math.round(clampNum(cfg.batchSize, 4096, 64, cfg.numPaths));
    cfg.seed = (cfg.seed !== '' && cfg.seed !== null && cfg.seed !== undefined && Number.isFinite(Number(cfg.seed)))
      ? (Math.trunc(Number(cfg.seed)) | 0)
      : 42;
    cfg.model = ['gbm', 'student_t', 'merton'].includes(cfg.model) ? cfg.model : 'gbm';
    cfg.studentDof = clampNum(cfg.studentDof, 5.0, 2.25, 200.0);
    cfg.studentStepCapSigma = clampNum(cfg.studentStepCapSigma, 50.0, 4.0, 100.0);
    cfg.jumpIntensity = clampNum(cfg.jumpIntensity, 1.5, 0.0, 50.0);
    cfg.jumpMean = clampNum(cfg.jumpMean, -0.06, -0.80, 0.80);
    cfg.jumpStd = clampNum(cfg.jumpStd, 0.10, 0.0, 1.00);
    cfg.samplePathCount = cfg.includeSamplePaths
      ? Math.max(0, Math.min(cfg.numPaths, Math.min(500, Math.round(Number(cfg.samplePathCount) ?? 100))))
      : 0;
    cfg.histBins = Math.max(256, Math.min(4096, Math.round(Number(cfg.histBins) || 2048)));
    return cfg;
  }

  function computeAnalyticalMetrics(rawCfg) {
    const cfg = sanitizeConfig(rawCfg);
    const S0 = cfg.startPrice;
    const mu = cfg.drift;
    const sigma = cfg.volatility;
    const T = cfg.horizonYears;

    if (cfg.model === 'gbm') {
      const logMean = (mu - 0.5 * sigma * sigma) * T;
      const logVar = sigma * sigma * T;
      const logStd = Math.sqrt(logVar);
      const expectedPrice = S0 * Math.exp(mu * T);
      const priceVar = S0 * S0 * Math.exp(2.0 * mu * T) * Math.expm1(sigma * sigma * T);
      const priceStd = Math.sqrt(Math.max(0, priceVar));
      const probLoss = logStd === 0 ? (logMean < 0 ? 1.0 : 0.0) : normalCdf(-logMean / logStd);
      return {
        model: 'gbm',
        exactPriceDistribution: true,
        expectedPrice,
        priceStd,
        medianPrice: S0 * Math.exp(logMean),
        p05Price: S0 * Math.exp(logMean + logStd * normalInv(0.05)),
        p25Price: S0 * Math.exp(logMean + logStd * normalInv(0.25)),
        p75Price: S0 * Math.exp(logMean + logStd * normalInv(0.75)),
        p95Price: S0 * Math.exp(logMean + logStd * normalInv(0.95)),
        probLoss,
        logMean,
        logStd,
        logSkewness: 0,
        logExcessKurtosis: 0
      };
    }

    if (cfg.model === 'merton') {
      const lam = cfg.jumpIntensity;
      const muJ = cfg.jumpMean;
      const sigJ = cfg.jumpStd;
      const k = Math.expm1(muJ + 0.5 * sigJ * sigJ);
      const expectedPrice = S0 * Math.exp(mu * T);
      const secondMomentLogArg = (2.0 * mu + sigma * sigma + lam * (Math.exp(2.0 * muJ + 2.0 * sigJ * sigJ) - 2.0 * Math.exp(muJ + 0.5 * sigJ * sigJ) + 1.0)) * T;
      const eS2 = S0 * S0 * Math.exp(secondMomentLogArg);
      const priceVar = Math.max(0, eS2 - expectedPrice * expectedPrice);
      const k1 = (mu - 0.5 * sigma * sigma - lam * k + lam * muJ) * T;
      const k2 = (sigma * sigma + lam * (muJ * muJ + sigJ * sigJ)) * T;
      const k3 = lam * (muJ * muJ * muJ + 3.0 * muJ * sigJ * sigJ) * T;
      const k4 = lam * (Math.pow(muJ, 4) + 6.0 * muJ * muJ * sigJ * sigJ + 3.0 * Math.pow(sigJ, 4)) * T;
      return {
        model: 'merton',
        exactPriceDistribution: false,
        expectedPrice,
        priceStd: Math.sqrt(priceVar),
        medianPrice: null,
        p05Price: null,
        p25Price: null,
        p75Price: null,
        p95Price: null,
        probLoss: null,
        logMean: k1,
        logStd: Math.sqrt(Math.max(0, k2)),
        logSkewness: k2 > 0 ? k3 / Math.pow(k2, 1.5) : 0,
        logExcessKurtosis: k2 > 0 ? k4 / (k2 * k2) : 0
      };
    }

    const logMean = (mu - 0.5 * sigma * sigma) * T;
    const logVar = sigma * sigma * T;
    const stepExcessKurt = cfg.studentDof > 4.0 ? 6.0 / (cfg.studentDof - 4.0) : Infinity;
    return {
      model: 'student_t',
      exactPriceDistribution: false,
      expectedPrice: null,
      priceStd: null,
      medianPrice: S0 * Math.exp(logMean),
      p05Price: null,
      p25Price: null,
      p75Price: null,
      p95Price: null,
      probLoss: null,
      logMean,
      logStd: Math.sqrt(logVar),
      logSkewness: 0,
      logExcessKurtosis: Number.isFinite(stepExcessKurt) ? stepExcessKurt / cfg.steps : Infinity
    };
  }

  function quantileSorted(sortedArr, p) {
    const n = sortedArr.length;
    if (n === 0) return NaN;
    if (p <= 0) return sortedArr[0];
    if (p >= 1) return sortedArr[n - 1];
    const idx = p * (n - 1);
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    if (lo === hi) return sortedArr[lo];
    const w = idx - lo;
    return sortedArr[lo] * (1.0 - w) + sortedArr[hi] * w;
  }

  function quantileFromHistogram(counts, offset, bins, totalCount, minLog, maxLog, S0, p) {
    if (maxLog <= minLog) return S0 * Math.exp(minLog);
    const target = p * totalCount;
    let cum = 0;
    const binWidth = (maxLog - minLog) / bins;
    for (let b = 0; b < bins; b++) {
      const c = counts[offset + b];
      if (cum + c >= target) {
        const frac = c > 0 ? (target - cum) / c : 0.5;
        const logVal = minLog + (b + frac) * binWidth;
        return S0 * Math.exp(logVal);
      }
      cum += c;
    }
    return S0 * Math.exp(maxLog);
  }

  function calibrateFromPrices(rawInput, tradingDaysPerYear) {
    const daysPerYear = Math.max(1, Number(tradingDaysPerYear) || 252);
    let prices = [];

    if (Array.isArray(rawInput)) {
      prices = rawInput.map(Number).filter((v) => Number.isFinite(v) && v > 0);
    } else if (typeof rawInput === 'string') {
      const lines = rawInput
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.startsWith('#'));

      if (lines.length === 1 && !/[a-zA-Z]/.test(lines[0])) {
        prices = lines[0]
          .split(/[\s,;]+/)
          .map(Number)
          .filter((v) => Number.isFinite(v) && v > 0);
      } else if (lines.length > 0) {
        let priceCol = -1;
        const firstCols = lines[0].split(/[,;\t]/).map((c) => c.trim().toLowerCase());
        const hasHeader = firstCols.some((c) => /[a-z]/.test(c) && !Number.isFinite(Number(c)));
        if (hasHeader) {
          const preferred = ['adj close', 'adj_close', 'adjusted_close', 'close', 'price', 'last', 'value'];
          for (const name of preferred) {
            const found = firstCols.indexOf(name);
            if (found >= 0) {
              priceCol = found;
              break;
            }
          }
        }
        const startRow = hasHeader ? 1 : 0;
        for (let r = startRow; r < lines.length; r++) {
          const cols = lines[r].split(/[,;\t]/).map((c) => c.trim());
          if (priceCol >= 0 && priceCol < cols.length) {
            const v = Number(cols[priceCol]);
            if (Number.isFinite(v) && v > 0) prices.push(v);
          } else {
            for (let c = cols.length - 1; c >= 0; c--) {
              const v = Number(cols[c]);
              if (Number.isFinite(v) && v > 0) {
                prices.push(v);
                break;
              }
            }
          }
        }
      }
    }

    if (prices.length < 5) {
      throw new Error('Calibration requires at least 5 positive price observations.');
    }

    const n = prices.length - 1;
    const logReturns = new Float64Array(n);
    let sumR = 0;
    let peak = prices[0];
    let maxDrawdown = 0;
    for (let i = 0; i < n; i++) {
      const r = Math.log(prices[i + 1] / prices[i]);
      logReturns[i] = r;
      sumR += r;
      if (prices[i + 1] > peak) peak = prices[i + 1];
      const dd = (peak - prices[i + 1]) / peak;
      if (dd > maxDrawdown) maxDrawdown = dd;
    }

    const meanStep = sumR / n;
    let sum2 = 0;
    let sum3 = 0;
    let sum4 = 0;
    for (let i = 0; i < n; i++) {
      const d = logReturns[i] - meanStep;
      const d2 = d * d;
      sum2 += d2;
      sum3 += d2 * d;
      sum4 += d2 * d2;
    }

    const sampleVar = n > 1 ? sum2 / (n - 1) : 0;
    const popVar = sum2 / n;
    const volatility = Math.sqrt(sampleVar * daysPerYear);
    const drift = meanStep * daysPerYear + 0.5 * volatility * volatility;
    const skewness = popVar > 1e-18 ? (sum3 / n) / Math.pow(popVar, 1.5) : 0;
    const excessKurtosis = popVar > 1e-18 ? (sum4 / n) / (popVar * popVar) - 3.0 : 0;
    const suggestedStudentDof = excessKurtosis > 0.4
      ? Math.max(3.0, Math.min(30.0, Number((4.0 + 6.0 / excessKurtosis).toFixed(1))))
      : 15.0;

    return {
      observations: prices.length,
      returnCount: n,
      startPrice: prices[0],
      lastPrice: prices[prices.length - 1],
      tradingDaysPerYear: daysPerYear,
      drift,
      volatility,
      annualizedLogGrowth: meanStep * daysPerYear,
      dailySkewness: skewness,
      dailyExcessKurtosis: excessKurtosis,
      maxHistoricalDrawdown: maxDrawdown,
      suggestedStudentDof
    };
  }

  function buildModelCaveats(cfg) {
    const caveats = [
      'Stationarity limitation: Constant drift (mu) and volatility (sigma) ignore volatility clustering (GARCH), regime shifts, and time-varying risk premia.',
      'Horizon-only loss metric: P(S_T < S_0) reflects only the terminal date; paths ending in profit may still experience deep interim drawdowns or margin calls.',
      'Frictionless abstraction: Simulation omits transaction fees, bid-ask spreads, taxes, short-borrow costs, inflation, and discrete dividend reinvestment timing.',
      'Educational research use only: Simulated distributions illustrate mathematical consequences of input assumptions and are not investment advice or return guarantees.'
    ];
    if (cfg.model === 'gbm') {
      caveats.splice(
        1,
        0,
        'Thin-tail bias (GBM): Continuous Gaussian log-returns have zero excess kurtosis and understate real-world equity market crashes and gap openings.'
      );
    } else if (cfg.model === 'student_t') {
      caveats.splice(
        1,
        0,
        'Heavy-tail convexity (Student-t, nu=' + cfg.studentDof.toFixed(1) + '): Untruncated log-Student-t lacks a finite exponential moment; step shocks are capped at +/-' + cfg.studentStepCapSigma.toFixed(1) + ' sigma*sqrt(dt), and extreme right-tail draws elevate the arithmetic mean relative to the median.'
      );
    } else if (cfg.model === 'merton') {
      caveats.splice(
        1,
        0,
        'Jump calibration sensitivity (Merton): Discontinuous Poisson jump intensity (lambda=' + cfg.jumpIntensity + '/yr) and jump size parameters are hard to estimate stably from short historical samples.'
      );
    }
    return caveats;
  }

  function wilsonProportionCI(successes, n, z) {
    if (n <= 0) return { estimate: NaN, se: NaN, low: NaN, high: NaN, method: 'Wilson score 95% CI' };
    const p = successes / n;
    const se = Math.sqrt((p * (1.0 - p)) / n);
    const z2 = z * z;
    const denom = 1.0 + z2 / n;
    const center = (p + z2 / (2.0 * n)) / denom;
    const half = (z * Math.sqrt((p * (1.0 - p)) / n + z2 / (4.0 * n * n))) / denom;
    return {
      estimate: p,
      se,
      low: Math.max(0.0, center - half),
      high: Math.min(1.0, center + half),
      method: '95% Wilson binomial score CI (MC sampling uncertainty)'
    };
  }

  function orderStatisticQuantileCI(sortedArr, q, S0, z) {
    const n = sortedArr.length;
    const estPrice = quantileSorted(sortedArr, q);
    if (n <= 1) {
      const ret = (estPrice / S0 - 1.0) * 100.0;
      return { price: estPrice, priceLow: estPrice, priceHigh: estPrice, returnPct: ret, returnLowPct: ret, returnHighPct: ret, method: '95% order-statistic CI' };
    }
    const meanRank = (n - 1) * q;
    const sdRank = Math.sqrt(n * q * (1.0 - q));
    const loIdx = Math.max(0, Math.floor(meanRank - z * sdRank));
    const hiIdx = Math.min(n - 1, Math.ceil(meanRank + z * sdRank));
    const priceLow = sortedArr[loIdx];
    const priceHigh = sortedArr[hiIdx];
    return {
      price: estPrice,
      priceLow,
      priceHigh,
      returnPct: (estPrice / S0 - 1.0) * 100.0,
      returnLowPct: (priceLow / S0 - 1.0) * 100.0,
      returnHighPct: (priceHigh / S0 - 1.0) * 100.0,
      method: '95% distribution-free order-statistic CI (MC sampling uncertainty)'
    };
  }

  function expectedShortfallCI(sortedArr, alpha, S0, z) {
    const n = sortedArr.length;
    const k = Math.max(1, Math.floor(alpha * n));
    const qHat = sortedArr[k - 1];
    let sumTail = 0.0;
    for (let i = 0; i < k; i++) sumTail += sortedArr[i];
    const esPrice = sumTail / k;
    if (n <= 2 || sortedArr[0] === sortedArr[n - 1]) {
      const ret = (esPrice / S0 - 1.0) * 100.0;
      return { price: esPrice, sePrice: 0, priceLow: esPrice, priceHigh: esPrice, returnPct: ret, returnLowPct: ret, returnHighPct: ret, method: '95% Rockafellar-Uryasev influence-function CI' };
    }
    let sumY = (n - k) * qHat;
    for (let i = 0; i < k; i++) {
      sumY += qHat - (qHat - sortedArr[i]) / alpha;
    }
    const meanY = sumY / n;
    let sumSq = (n - k) * (qHat - meanY) * (qHat - meanY);
    for (let i = 0; i < k; i++) {
      const yi = qHat - (qHat - sortedArr[i]) / alpha;
      const d = yi - meanY;
      sumSq += d * d;
    }
    const sePrice = Math.sqrt(sumSq / (n * (n - 1)));
    const priceLow = Math.max(0.0, esPrice - z * sePrice);
    const priceHigh = esPrice + z * sePrice;
    return {
      price: esPrice,
      sePrice,
      priceLow,
      priceHigh,
      returnPct: (esPrice / S0 - 1.0) * 100.0,
      returnLowPct: (priceLow / S0 - 1.0) * 100.0,
      returnHighPct: (priceHigh / S0 - 1.0) * 100.0,
      method: '95% Rockafellar-Uryasev influence-function CI (tail dispersion + VaR cutoff uncertainty)'
    };
  }

  function configSignature(rawCfg) {
    const c = sanitizeConfig(rawCfg);
    return [
      c.model, c.startPrice.toFixed(6), c.drift.toFixed(8), c.volatility.toFixed(8),
      c.horizonYears.toFixed(6), c.steps, c.numPaths, c.seed,
      c.model === 'student_t' ? c.studentDof.toFixed(4) + ':' + c.studentStepCapSigma.toFixed(2) : '-',
      c.model === 'merton' ? c.jumpIntensity.toFixed(6) + ':' + c.jumpMean.toFixed(6) + ':' + c.jumpStd.toFixed(6) : '-'
    ].join('|');
  }

  function describeModelAssumptions(rawCfg, context) {
    const c = sanitizeConfig(rawCfg);
    const ctx = context || {};
    if (c.model === 'gbm') {
      return {
        shortTitle: 'GBM (Log-Normal)',
        assumptionSummary: 'Continuous Gaussian diffusion; constant mu=' + (c.drift * 100).toFixed(1) + '%, sigma=' + (c.volatility * 100).toFixed(1) + '%; zero jump/step excess kurtosis.',
        tailBehavior: 'Thin exponential-log tails; baseline without crash jumps or heavy-tailed shocks.',
        effectiveTotalLogVol: c.volatility
      };
    }
    if (c.model === 'student_t') {
      return {
        shortTitle: 'Student-t (nu=' + c.studentDof.toFixed(1) + ')',
        assumptionSummary: 'Symmetric heavy-tailed innovations (nu=' + c.studentDof.toFixed(1) + ') scaled to step sigma=' + (c.volatility * 100).toFixed(1) + '%; step guard +/-' + c.studentStepCapSigma.toFixed(0) + ' sigma*sqrt(dt).',
        tailBehavior: 'Power-law step shocks; horizon kurtosis decays as O(1/steps) across ' + c.steps + ' i.i.d. steps via CLT.',
        effectiveTotalLogVol: c.volatility
      };
    }
    const jumpVar = c.jumpIntensity * (c.jumpMean * c.jumpMean + c.jumpStd * c.jumpStd);
    const totalVol = Math.sqrt(c.volatility * c.volatility + jumpVar);
    const basisNote = ctx.varianceMatched
      ? (ctx.jumpVarClipped
          ? 'Jump variance alone exceeds base sigma^2 (diffusive sigma floored at 0%).'
          : 'Diffusive sigma adjusted to ' + (c.volatility * 100).toFixed(1) + '% so total log-vol matches ' + (totalVol * 100).toFixed(1) + '%.')
      : 'Additive jump overlay on diffusive sigma=' + (c.volatility * 100).toFixed(1) + '% (total log-vol ' + (totalVol * 100).toFixed(1) + '%).';
    return {
      shortTitle: 'Merton Jumps (lambda=' + c.jumpIntensity.toFixed(1) + '/y)',
      assumptionSummary: 'Poisson jumps (lambda=' + c.jumpIntensity.toFixed(2) + '/y, mu_J=' + (c.jumpMean * 100).toFixed(1) + '%, sigma_J=' + (c.jumpStd * 100).toFixed(1) + '%) + drift compensator k. ' + basisNote,
      tailBehavior: 'Scale-invariant discontinuous crash/rally tails; preserves analytical E[S_T]=S_0*exp(mu*T).',
      effectiveTotalLogVol: totalVol
    };
  }
  function createSimulationSession(rawCfg) {
    const cfg = sanitizeConfig(rawCfg);
    const N = cfg.numPaths;
    const steps = cfg.steps;
    const bins = cfg.histBins;
    const S0 = cfg.startPrice;
    const T = cfg.horizonYears;
    const dt = T / steps;
    const sqrtDt = Math.sqrt(dt);
    const volStep = cfg.volatility * sqrtDt;
    const gbmDriftStep = (cfg.drift - 0.5 * cfg.volatility * cfg.volatility) * dt;
    const jumpCompensator = Math.expm1(cfg.jumpMean + 0.5 * cfg.jumpStd * cfg.jumpStd);
    const mertonDriftStep = (cfg.drift - 0.5 * cfg.volatility * cfg.volatility - cfg.jumpIntensity * jumpCompensator) * dt;
    const lamStep = cfg.jumpIntensity * dt;

    const annualLogVar = cfg.model === 'merton'
      ? cfg.volatility * cfg.volatility + cfg.jumpIntensity * (cfg.jumpMean * cfg.jumpMean + cfg.jumpStd * cfg.jumpStd)
      : cfg.volatility * cfg.volatility;
    const annualLogMean = cfg.model === 'merton'
      ? cfg.drift - 0.5 * cfg.volatility * cfg.volatility - cfg.jumpIntensity * jumpCompensator + cfg.jumpIntensity * cfg.jumpMean
      : cfg.drift - 0.5 * cfg.volatility * cfg.volatility;

    const minLog = new Float64Array(steps + 1);
    const maxLog = new Float64Array(steps + 1);
    const invSpan = new Float64Array(steps + 1);
    for (let t = 1; t <= steps; t++) {
      const ty = t * dt;
      const stdT = Math.sqrt(annualLogVar * ty);
      if (stdT === 0) {
        minLog[t] = annualLogMean * ty;
        maxLog[t] = annualLogMean * ty;
        invSpan[t] = 0;
      } else {
        const mult = cfg.model === 'gbm' ? 8.5 : 13.0;
        const halfSpan = Math.max(1e-9, mult * stdT);
        minLog[t] = annualLogMean * ty - halfSpan;
        maxLog[t] = annualLogMean * ty + halfSpan;
        invSpan[t] = 1.0 / (2.0 * halfSpan);
      }
    }

    const histCounts = new Uint32Array((steps + 1) * bins);
    const stepSumPrice = new Float64Array(steps + 1);
    stepSumPrice[0] = N * S0;
    const terminalPrices = new Float64Array(N);

    const sampleCount = cfg.samplePathCount;
    const sampleIndices = new Int32Array(sampleCount);
    for (let m = 0; m < sampleCount; m++) {
      sampleIndices[m] = Math.floor((m * N) / sampleCount);
    }
    const sampleFlat = new Float32Array(sampleCount * (steps + 1));
    let nextSampleCursor = 0;
    let completedPaths = 0;
    const startWallMs = Date.now();

    function stepBatch(maxCount) {
      const limit = Math.min(N, completedPaths + Math.max(1, maxCount || cfg.batchSize));
      const model = cfg.model;
      const dof = cfg.studentDof;
      const capZ = cfg.studentStepCapSigma;
      const muJ = cfg.jumpMean;
      const sigJ = cfg.jumpStd;

      for (let pIdx = completedPaths; pIdx < limit; pIdx++) {
        const rng = createPathRng(cfg.seed, pIdx);
        let sampleOffset = -1;
        if (nextSampleCursor < sampleCount && sampleIndices[nextSampleCursor] === pIdx) {
          sampleOffset = nextSampleCursor * (steps + 1);
          sampleFlat[sampleOffset] = S0;
          nextSampleCursor++;
        }

        let cumLog = 0.0;
        for (let t = 1; t <= steps; t++) {
          let dLog = 0.0;
          if (model === 'gbm') {
            dLog = gbmDriftStep + volStep * rng.nextNormal();
          } else if (model === 'student_t') {
            let z = rng.nextStandardizedStudentT(dof);
            if (z > capZ) z = capZ;
            else if (z < -capZ) z = -capZ;
            dLog = Math.max(-2.5, Math.min(2.5, gbmDriftStep + volStep * z));
          } else {
            let jSum = 0.0;
            const nJ = lamStep > 0 ? rng.nextPoisson(lamStep) : 0;
            for (let j = 0; j < nJ; j++) {
              jSum += muJ + sigJ * rng.nextNormal();
            }
            dLog = mertonDriftStep + volStep * rng.nextNormal() + jSum;
          }

          cumLog += dLog;
          const price = S0 * Math.exp(cumLog);
          stepSumPrice[t] += price;

          const spanInv = invSpan[t];
          if (spanInv > 0) {
            let b = Math.floor((cumLog - minLog[t]) * spanInv * bins);
            if (b < 0) b = 0;
            else if (b >= bins) b = bins - 1;
            histCounts[t * bins + b]++;
          }

          if (sampleOffset >= 0) {
            sampleFlat[sampleOffset + t] = price;
          }
        }
        terminalPrices[pIdx] = S0 * Math.exp(cumLog);
      }

      completedPaths = limit;
      return {
        done: completedPaths >= N,
        completedPaths,
        totalPaths: N,
        progress: completedPaths / N
      };
    }

    function finalize() {
      if (completedPaths < N) {
        stepBatch(N - completedPaths);
      }

      let sumP = 0;
      let sumLR = 0;
      let lossCount = 0;
      let drawdown20Count = 0;
      let doubleCount = 0;
      for (let i = 0; i < N; i++) {
        const p = terminalPrices[i];
        sumP += p;
        sumLR += Math.log(p / S0);
        if (p < S0) lossCount++;
        if (p < 0.8 * S0) drawdown20Count++;
        if (p >= 2.0 * S0) doubleCount++;
      }

      const meanPrice = sumP / N;
      const meanLog = sumLR / N;
      let sumP2 = 0;
      let sumL2 = 0;
      let sumL3 = 0;
      let sumL4 = 0;
      for (let i = 0; i < N; i++) {
        const p = terminalPrices[i];
        const dp = p - meanPrice;
        sumP2 += dp * dp;
        const dl = Math.log(p / S0) - meanLog;
        const dl2 = dl * dl;
        sumL2 += dl2;
        sumL3 += dl2 * dl;
        sumL4 += dl2 * dl2;
      }

      const priceStd = Math.sqrt(N > 1 ? sumP2 / (N - 1) : 0);
      const seMeanPrice = priceStd / Math.sqrt(N);
      const logVarSample = N > 1 ? sumL2 / (N - 1) : 0;
      const logVarPop = sumL2 / N;
      const logStd = Math.sqrt(logVarSample);
      const logSkewness = logVarPop > 1e-18 ? (sumL3 / N) / Math.pow(logVarPop, 1.5) : 0;
      const logExcessKurtosis = logVarPop > 1e-18 ? (sumL4 / N) / (logVarPop * logVarPop) - 3.0 : 0;

      terminalPrices.sort();

      const minPrice = terminalPrices[0];
      const maxPrice = terminalPrices[N - 1];
      const p01 = quantileSorted(terminalPrices, 0.01);
      const p05 = quantileSorted(terminalPrices, 0.05);
      const p10 = quantileSorted(terminalPrices, 0.10);
      const p25 = quantileSorted(terminalPrices, 0.25);
      const p50 = quantileSorted(terminalPrices, 0.50);
      const p75 = quantileSorted(terminalPrices, 0.75);
      const p90 = quantileSorted(terminalPrices, 0.90);
      const p95 = quantileSorted(terminalPrices, 0.95);
      const p99 = quantileSorted(terminalPrices, 0.99);

      const n05 = Math.max(1, Math.floor(0.05 * N));
      let sumWorst05 = 0;
      for (let i = 0; i < n05; i++) sumWorst05 += terminalPrices[i];
      const cvar95Price = sumWorst05 / n05;

      const n01 = Math.max(1, Math.floor(0.01 * N));
      let sumWorst01 = 0;
      for (let i = 0; i < n01; i++) sumWorst01 += terminalPrices[i];
      const cvar99Price = sumWorst01 / n01;

      const z95 = 1.959963984540054;
      const confidenceIntervals = {
        confidenceLevel: 0.95,
        uncertaintyScope: 'Monte Carlo finite-sample 95% CIs given fixed parameters and seed-independent i.i.d. draws; excludes parameter estimation error and model-specification error.',
        meanPrice: {
          price: meanPrice,
          sePrice: seMeanPrice,
          priceLow: meanPrice - z95 * seMeanPrice,
          priceHigh: meanPrice + z95 * seMeanPrice,
          returnPct: (meanPrice / S0 - 1.0) * 100.0,
          returnLowPct: ((meanPrice - z95 * seMeanPrice) / S0 - 1.0) * 100.0,
          returnHighPct: ((meanPrice + z95 * seMeanPrice) / S0 - 1.0) * 100.0,
          method: '95% normal-theory standard error CI (MC sampling uncertainty)'
        },
        probLoss: wilsonProportionCI(lossCount, N, z95),
        probDrawdown20: wilsonProportionCI(drawdown20Count, N, z95),
        median: orderStatisticQuantileCI(terminalPrices, 0.50, S0, z95),
        var95: orderStatisticQuantileCI(terminalPrices, 0.05, S0, z95),
        var99: orderStatisticQuantileCI(terminalPrices, 0.01, S0, z95),
        cvar95: expectedShortfallCI(terminalPrices, 0.05, S0, z95),
        cvar99: expectedShortfallCI(terminalPrices, 0.01, S0, z95)
      };

      const endpointBins = 56;
      let histLo = quantileSorted(terminalPrices, 0.002);
      let histHi = quantileSorted(terminalPrices, 0.995);
      if (histHi <= histLo) {
        histLo = minPrice * 0.99;
        histHi = maxPrice * 1.01 + 1e-6;
      }
      const endpointCounts = new Array(endpointBins).fill(0);
      let underflowCount = 0;
      let overflowCount = 0;
      const epWidth = (histHi - histLo) / endpointBins;
      for (let i = 0; i < N; i++) {
        const v = terminalPrices[i];
        if (v < histLo) underflowCount++;
        else if (v > histHi) overflowCount++;
        else {
          let b = Math.floor((v - histLo) / epWidth);
          if (b >= endpointBins) b = endpointBins - 1;
          endpointCounts[b]++;
        }
      }

      const timeYears = new Float64Array(steps + 1);
      const meanPath = new Float64Array(steps + 1);
      const analyticalMeanPath = new Float64Array(steps + 1);
      const bands = {
        p05: new Float64Array(steps + 1),
        p10: new Float64Array(steps + 1),
        p25: new Float64Array(steps + 1),
        p50: new Float64Array(steps + 1),
        p75: new Float64Array(steps + 1),
        p90: new Float64Array(steps + 1),
        p95: new Float64Array(steps + 1)
      };

      timeYears[0] = 0;
      meanPath[0] = S0;
      analyticalMeanPath[0] = S0;
      bands.p05[0] = S0;
      bands.p10[0] = S0;
      bands.p25[0] = S0;
      bands.p50[0] = S0;
      bands.p75[0] = S0;
      bands.p90[0] = S0;
      bands.p95[0] = S0;

      for (let t = 1; t < steps; t++) {
        const ty = t * dt;
        timeYears[t] = ty;
        meanPath[t] = stepSumPrice[t] / N;
        analyticalMeanPath[t] = S0 * Math.exp(cfg.drift * ty);
        const off = t * bins;
        bands.p05[t] = quantileFromHistogram(histCounts, off, bins, N, minLog[t], maxLog[t], S0, 0.05);
        bands.p10[t] = quantileFromHistogram(histCounts, off, bins, N, minLog[t], maxLog[t], S0, 0.10);
        bands.p25[t] = quantileFromHistogram(histCounts, off, bins, N, minLog[t], maxLog[t], S0, 0.25);
        bands.p50[t] = quantileFromHistogram(histCounts, off, bins, N, minLog[t], maxLog[t], S0, 0.50);
        bands.p75[t] = quantileFromHistogram(histCounts, off, bins, N, minLog[t], maxLog[t], S0, 0.75);
        bands.p90[t] = quantileFromHistogram(histCounts, off, bins, N, minLog[t], maxLog[t], S0, 0.90);
        bands.p95[t] = quantileFromHistogram(histCounts, off, bins, N, minLog[t], maxLog[t], S0, 0.95);
      }

      timeYears[steps] = T;
      meanPath[steps] = meanPrice;
      analyticalMeanPath[steps] = S0 * Math.exp(cfg.drift * T);
      bands.p05[steps] = p05;
      bands.p10[steps] = p10;
      bands.p25[steps] = p25;
      bands.p50[steps] = p50;
      bands.p75[steps] = p75;
      bands.p90[steps] = p90;
      bands.p95[steps] = p95;

      const samplePaths = [];
      for (let m = 0; m < sampleCount; m++) {
        const start = m * (steps + 1);
        samplePaths.push(sampleFlat.subarray(start, start + steps + 1));
      }

      const allocatedBytes =
        histCounts.byteLength +
        stepSumPrice.byteLength +
        terminalPrices.byteLength +
        minLog.byteLength +
        maxLog.byteLength +
        invSpan.byteLength +
        sampleFlat.byteLength;
      const naiveFullMatrixBytes = N * (steps + 1) * 8;
      const analytical = computeAnalyticalMetrics(cfg);
      const elapsedMs = Math.max(1, Date.now() - startWallMs);

      return {
        config: cfg,
        elapsedMs,
        summary: {
          meanPrice,
          priceStd,
          seMeanPrice,
          minPrice,
          maxPrice,
          p01,
          p05,
          p10,
          p25,
          medianPrice: p50,
          p75,
          p90,
          p95,
          p99,
          probLoss: lossCount / N,
          probDrawdown20: drawdown20Count / N,
          probDouble: doubleCount / N,
          var95Price: p05,
          var95LossDollar: S0 - p05,
          var95ReturnPct: (p05 / S0 - 1.0) * 100.0,
          cvar95Price,
          cvar95LossDollar: S0 - cvar95Price,
          cvar95ReturnPct: (cvar95Price / S0 - 1.0) * 100.0,
          cvar99Price,
          cvar99ReturnPct: (cvar99Price / S0 - 1.0) * 100.0,
          logMean: meanLog,
          logStd,
          logSkewness,
          logExcessKurtosis
        },
        confidenceIntervals,
        assumptions: describeModelAssumptions(cfg),
        signature: configSignature(cfg),
        analytical,
        endpointHistogram: {
          minEdge: histLo,
          maxEdge: histHi,
          binWidth: epWidth,
          counts: endpointCounts,
          underflowCount,
          overflowCount
        },
        series: {
          timeYears,
          meanPath,
          analyticalMeanPath,
          bands,
          samplePaths,
          sampleIndices: Array.from(sampleIndices)
        },
        memory: {
          allocatedBytes,
          allocatedMB: allocatedBytes / (1024 * 1024),
          naiveFullMatrixBytes,
          naiveFullMatrixMB: naiveFullMatrixBytes / (1024 * 1024),
          reductionRatio: 1.0 - allocatedBytes / naiveFullMatrixBytes
        },
        caveats: buildModelCaveats(cfg)
      };
    }

    return {
      config: cfg,
      stepBatch,
      finalize
    };
  }

  function simulatePathsSync(rawCfg) {
    const session = createSimulationSession(rawCfg);
    while (!session.stepBatch(session.config.batchSize).done) {
      // Process bounded batches sequentially
    }
    return session.finalize();
  }

  function simulatePathsAsync(rawCfg, hooks) {
    const opts = hooks || {};
    return new Promise((resolve, reject) => {
      let session;
      try {
        session = createSimulationSession(rawCfg);
      } catch (err) {
        reject(err);
        return;
      }
      function pump() {
        try {
          if (typeof opts.shouldCancel === 'function' && opts.shouldCancel()) {
            const cancelErr = new Error('Simulation cancelled by user.');
            cancelErr.cancelled = true;
            reject(cancelErr);
            return;
          }
          const sliceSize = Math.min(session.config.batchSize, Math.max(256, Math.floor(200000 / session.config.steps))); const st = session.stepBatch(sliceSize);
          if (typeof opts.onProgress === 'function') {
            opts.onProgress(st);
          }
          if (st.done) {
            resolve(session.finalize());
          } else {
            setTimeout(pump, 0);
          }
        } catch (err) {
          reject(err);
        }
      }
      setTimeout(pump, 0);
    });
  }

  function buildSensitivityModelSpecs(rawBaseCfg, options) {
    const opts = options || {};
    const varianceMatched = opts.varianceMatched !== false;
    const base = sanitizeConfig(Object.assign({}, rawBaseCfg, { includeSamplePaths: false, samplePathCount: 0 }));
    const baseVar = base.volatility * base.volatility;
    const jumpVar = base.jumpIntensity * (base.jumpMean * base.jumpMean + base.jumpStd * base.jumpStd);
    let mertonDiffVol = base.volatility;
    let jumpVarClipped = false;
    if (varianceMatched) {
      if (baseVar >= jumpVar) {
        mertonDiffVol = Math.sqrt(baseVar - jumpVar);
      } else {
        mertonDiffVol = 0;
        jumpVarClipped = true;
      }
    }
    return [
      { id: 'gbm', config: sanitizeConfig(Object.assign({}, base, { model: 'gbm' })), context: { varianceMatched: false, jumpVarClipped: false } },
      { id: 'student_t', config: sanitizeConfig(Object.assign({}, base, { model: 'student_t' })), context: { varianceMatched: false, jumpVarClipped: false } },
      { id: 'merton', config: sanitizeConfig(Object.assign({}, base, { model: 'merton', volatility: mertonDiffVol })), context: { varianceMatched, jumpVarClipped } }
    ];
  }

  function summarizeSensitivityRuns(entries, baseCfg, options) {
    const opts = options || {};
    const varianceMatched = opts.varianceMatched !== false;
    const metricExtractors = {
      cvar99ReturnPct: (r) => ({ est: r.confidenceIntervals.cvar99.returnPct, low: r.confidenceIntervals.cvar99.returnLowPct, high: r.confidenceIntervals.cvar99.returnHighPct, unit: '%', label: '99% Expected Shortfall (CVaR 99% Return)', ciMethod: r.confidenceIntervals.cvar99.method }),
      cvar95ReturnPct: (r) => ({ est: r.confidenceIntervals.cvar95.returnPct, low: r.confidenceIntervals.cvar95.returnLowPct, high: r.confidenceIntervals.cvar95.returnHighPct, unit: '%', label: '95% Expected Shortfall (CVaR 95% Return)', ciMethod: r.confidenceIntervals.cvar95.method }),
      var95ReturnPct: (r) => ({ est: r.confidenceIntervals.var95.returnPct, low: r.confidenceIntervals.var95.returnLowPct, high: r.confidenceIntervals.var95.returnHighPct, unit: '%', label: '95% Value-at-Risk (P05 Return)', ciMethod: r.confidenceIntervals.var95.method }),
      var99ReturnPct: (r) => ({ est: r.confidenceIntervals.var99.returnPct, low: r.confidenceIntervals.var99.returnLowPct, high: r.confidenceIntervals.var99.returnHighPct, unit: '%', label: '99% Value-at-Risk (P01 Return)', ciMethod: r.confidenceIntervals.var99.method }),
      probLossPct: (r) => ({ est: r.confidenceIntervals.probLoss.estimate * 100.0, low: r.confidenceIntervals.probLoss.low * 100.0, high: r.confidenceIntervals.probLoss.high * 100.0, unit: '%', label: 'Probability of Horizon Loss P(S_T < S_0)', ciMethod: r.confidenceIntervals.probLoss.method })
    };

    const spreads = {};
    for (const key of Object.keys(metricExtractors)) {
      const fn = metricExtractors[key];
      const vals = entries.map((e) => Object.assign({ model: e.id, shortTitle: e.assumptions.shortTitle }, fn(e.result)));
      let minItem = vals[0];
      let maxItem = vals[0];
      let maxHalfWidth = 0;
      for (const v of vals) {
        if (v.est < minItem.est) minItem = v;
        if (v.est > maxItem.est) maxItem = v;
        const hw = 0.5 * (v.high - v.low);
        if (hw > maxHalfWidth) maxHalfWidth = hw;
      }
      const assumptionRange = maxItem.est - minItem.est;
      spreads[key] = {
        label: vals[0].label,
        unit: vals[0].unit,
        ciMethod: vals[0].ciMethod,
        values: vals,
        minModel: minItem.shortTitle,
        maxModel: maxItem.shortTitle,
        minEstimate: minItem.est,
        maxEstimate: maxItem.est,
        assumptionSpread: assumptionRange,
        maxSamplingHalfWidth95: maxHalfWidth,
        assumptionToSamplingRatio: maxHalfWidth > 1e-12 ? assumptionRange / maxHalfWidth : null
      };
    }

    return {
      baseConfig: sanitizeConfig(baseCfg),
      seed: sanitizeConfig(baseCfg).seed,
      numPaths: sanitizeConfig(baseCfg).numPaths,
      varianceMatched,
      uncertaintyGuide: {
        samplingUncertainty: '95% error bars measure finite-sample Monte Carlo precision for fixed parameters (shrinks as 1/sqrt(N)).Shared seed=' + sanitizeConfig(baseCfg).seed + ' pairs path streams across models.',
        modelUncertainty: 'Cross-model spread measures sensitivity to structural tail assumptions (Gaussian diffusion vs. Student-t power-law shocks vs. Poisson jumps) and does NOT shrink as N increases.',
        limitations: 'Excludes parameter estimation uncertainty (e.g., noisy historical mu/sigma/lambda), GARCH volatility clustering, and Student-t infinite-moment breakdown near nu <= 2.'
      },
      models: entries,
      metricSpreads: spreads
    };
  }

  function lookupCachedResult(cache, sig) {
    if (!cache) return null;
    if (typeof cache.get === 'function') return cache.get(sig) || null;
    if (Array.isArray(cache)) {
      for (const item of cache) {
        if (item && configSignature(item.config) === sig && item.confidenceIntervals) return item;
      }
      return null;
    }
    if (typeof cache === 'object') return cache[sig] || null;
    return null;
  }

  function storeCachedResult(cache, sig, res) {
    if (!cache) return;
    if (typeof cache.set === 'function') cache.set(sig, res);
    else if (typeof cache === 'object' && !Array.isArray(cache)) cache[sig] = res;
  }

  function compareModelSensitivitySync(rawBaseCfg, options) {
    const opts = options || {};
    const specs = buildSensitivityModelSpecs(rawBaseCfg, opts);
    const entries = [];
    for (const sp of specs) {
      const sig = configSignature(sp.config);
      let res = lookupCachedResult(opts.cache, sig);
      let fromCache = true;
      if (!res) {
        fromCache = false;
        res = simulatePathsSync(sp.config);
        storeCachedResult(opts.cache, sig, res);
      }
      entries.push({
        id: sp.id,
        fromCache,
        assumptions: describeModelAssumptions(sp.config, sp.context),
        result: res
      });
    }
    return summarizeSensitivityRuns(entries, rawBaseCfg, opts);
  }

  async function compareModelSensitivityAsync(rawBaseCfg, options) {
    const opts = options || {};
    const specs = buildSensitivityModelSpecs(rawBaseCfg, opts);
    const entries = [];
    for (let idx = 0; idx < specs.length; idx++) {
      const sp = specs[idx];
      const sig = configSignature(sp.config);
      let res = lookupCachedResult(opts.cache, sig);
      let fromCache = true;
      if (!res) {
        fromCache = false;
        res = await simulatePathsAsync(sp.config, {
          shouldCancel: opts.shouldCancel,
          onProgress: (st) => {
            if (typeof opts.onProgress === 'function') {
              opts.onProgress({
                modelIndex: idx,
                modelCount: specs.length,
                modelId: sp.id,
                completedPaths: st.completedPaths,
                totalPaths: st.totalPaths,
                overallProgress: (idx + st.progress) / specs.length
              });
            }
          }
        });
        storeCachedResult(opts.cache, sig, res);
      } else if (typeof opts.onProgress === 'function') {
        opts.onProgress({
          modelIndex: idx,
          modelCount: specs.length,
          modelId: sp.id,
          completedPaths: sp.config.numPaths,
          totalPaths: sp.config.numPaths,
          overallProgress: (idx + 1) / specs.length,
          fromCache: true
        });
      }
      entries.push({
        id: sp.id,
        fromCache,
        assumptions: describeModelAssumptions(sp.config, sp.context),
        result: res
      });
    }
    return summarizeSensitivityRuns(entries, rawBaseCfg, opts);
  }
  return {
    HISTORICAL_PRESETS,
    createPathRng,
    normalCdf,
    normalInv,
    sanitizeConfig,
    computeAnalyticalMetrics,
    quantileSorted,
    quantileFromHistogram,
    wilsonProportionCI,
    orderStatisticQuantileCI,
    expectedShortfallCI,
    configSignature,
    describeModelAssumptions,
    calibrateFromPrices,
    buildModelCaveats,
    createSimulationSession,
    simulatePathsSync,
    simulatePathsAsync,
    buildSensitivityModelSpecs,
    compareModelSensitivitySync,
    compareModelSensitivityAsync
  };
});