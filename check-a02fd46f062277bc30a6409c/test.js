// Standalone browser-only 20-item SAFRAN Estimated IQ check (safran20-iq-v1).
// Runs 100% locally in the browser: no network uploads, no telemetry, no accounts.
// Note: Because scoring runs client-side in static files, item keys are inspectable
// in source; this is an informal self-check, not a secure or proctored assessment.

export const ASSESSMENT_VERSION = 'safran20-iq-v1';

const letters5 = ['A', 'B', 'C', 'D', 'E'];
const letters6 = ['A', 'B', 'C', 'D', 'E', 'F'];
const analogyPrompt = 'Which option best completes the visual analogy?';
const matrixPrompt = 'Which option best completes the pattern?';
const seriesPrompt = 'What number comes next in the sequence?';

const SLOPE = 1.2314;
const PRIOR_SD = 1.5;
const GRID_MIN = -5.0;
const GRID_STEP = 0.025;
const GRID_COUNT = 401;
export const NUMBER_RE = /^\s*[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)\s*$/;

export const sectionDefs = [
  {
    title: 'Figural analogies',
    items: [
      ['FA01', 'choice', analogyPrompt, 1, -1.9775, 0.2, { options: letters5, figure: 'fa01' }],
      ['FA02', 'choice', analogyPrompt, 3, -1.6032, 0.2, { options: letters5, figure: 'fa02' }],
      ['FA03', 'choice', analogyPrompt, 2, -1.3989, 0.2, { options: letters5, figure: 'fa03' }],
      ['FA04', 'choice', analogyPrompt, 4, -0.9323, 0.2, { options: letters5, figure: 'fa04' }],
      ['FA06', 'choice', analogyPrompt, 0, -0.9144, 0.2, { options: letters5, figure: 'fa05' }]
    ]
  },
  {
    title: 'Visual matrices',
    items: [
      ['FM01', 'choice', matrixPrompt, 3, -1.2864, 1 / 6, { options: letters6, figure: 'fm01' }],
      ['FM02', 'choice', matrixPrompt, 1, -1.0582, 1 / 6, { options: letters6, figure: 'fm02' }],
      ['FM03', 'choice', matrixPrompt, 5, -0.8721, 1 / 6, { options: letters6, figure: 'fm03' }],
      ['FM04', 'choice', matrixPrompt, 0, -0.2702, 1 / 6, { options: letters6, figure: 'fm04' }],
      ['FM05', 'choice', matrixPrompt, 4, -0.1591, 1 / 6, { options: letters6, figure: 'fm05' }]
    ]
  },
  {
    title: 'Number series',
    items: [
      ['NZ01', 'number', seriesPrompt, 22, -2.4219, 0, { sequence: '12   16   15   19   18   ?' }],
      ['NZ02', 'number', seriesPrompt, 4.5, -2.3107, 0, { sequence: '12   10.5   9   7.5   6   ?' }],
      ['NZ03', 'number', seriesPrompt, 12.5, -1.5188, 0, { sequence: '17   20.5   13   16.5   9   ?' }],
      ['NZ04', 'number', seriesPrompt, 17, -1.3988, 0, { sequence: '2   3   5   8   12   ?' }],
      ['NZ05', 'number', seriesPrompt, 25, -1.3988, 0, { sequence: '4   8   7   14   13   26   ?' }]
    ]
  },
  {
    title: 'Arithmetic problems',
    items: [
      ['NR01', 'number', 'An online seller buys T-shirts for $17 each and sells them for $26 each. Today he made $243 in profit. How many T-shirts did he sell?', 27, -1.7875, 0, {}],
      ['NR02', 'number', 'One euro is worth 1.20 Swiss francs. Three chocolate bars cost 6 Swiss francs. How many euros does this equal?', 5, -1.1276, 0, {}],
      ['NR03', 'number', 'Frances has some cookies. After eating one, he gives half of the remaining cookies to his sister. After eating two more, he gives half of the now remaining cookies to his brother. Now Frances has four cookies left. How many cookies did he have at the beginning?', 21, -0.7946, 0, {}],
      ['NR05', 'number', 'Hans has a distance of 45 km to travel. He drives at an average speed of 120 km/h. In how many minutes will he arrive at his destination?', 22.5, -0.2528, 0, {}],
      ['NR07', 'number', 'What number must be added to 23 so that the sum has the same ratio to 20 as 15 has to 10?', 7, -0.0959, 0, {}]
    ]
  }
];

const items = sectionDefs.flatMap((section) => section.items);
const grid = Array.from({ length: GRID_COUNT }, (_, i) => GRID_MIN + i * GRID_STEP);

function itemProbability(b, c, theta) {
  const z = SLOPE * (theta - b);
  if (z > 35) return 1;
  if (z < -35) return c;
  return c + (1 - c) / (1 + Math.exp(-z));
}

export function testInformation(theta) {
  if (typeof theta !== 'number' || !Number.isFinite(theta)) return null;
  let total = 0;
  for (const [, , , , b, c] of items) {
    const p = itemProbability(b, c, theta);
    const dp = SLOPE * (p - c) * (1 - p) / (1 - c);
    total += (dp * dp) / (p * (1 - p));
  }
  return total;
}

function parseNumericAnswer(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && Math.abs(raw) <= 1e6 ? raw : null;
  }
  if (typeof raw !== 'string' || raw.length > 32 || !NUMBER_RE.test(raw)) return null;
  const parsed = Number(raw.trim().replace(',', '.'));
  return Number.isFinite(parsed) && Math.abs(parsed) <= 1e6 ? parsed : null;
}

function quantileFromWeights(weights, target) {
  let cumulative = 0;
  for (let i = 0; i < weights.length; i += 1) {
    const next = cumulative + weights[i];
    if (next >= target) {
      if (i === 0 || weights[i] <= 0) return grid[i];
      const fraction = (target - cumulative) / weights[i];
      return grid[i - 1] + fraction * GRID_STEP;
    }
    cumulative = next;
  }
  return grid[grid.length - 1];
}

export function scoreAssessment(answers) {
  if (!Array.isArray(answers) || answers.length !== items.length) return null;
  const scored = new Array(items.length);
  let rawCorrect = 0;
  for (let i = 0; i < items.length; i += 1) {
    const [, type, , key, , , meta] = items[i];
    const response = answers[i];
    if (type === 'choice') {
      if (!Number.isInteger(response) || response < 0 || response >= meta.options.length) return null;
      scored[i] = response === key ? 1 : 0;
    } else {
      const value = parseNumericAnswer(response);
      if (value === null) return null;
      scored[i] = Math.abs(value - key) < 1e-6 ? 1 : 0;
    }
    rawCorrect += scored[i];
  }

  const logWeights = new Array(GRID_COUNT);
  let maxLog = -Infinity;
  for (let q = 0; q < GRID_COUNT; q += 1) {
    const theta = grid[q];
    let lp = -0.5 * (theta / PRIOR_SD) ** 2;
    for (let i = 0; i < items.length; i += 1) {
      const [, , , , b, c] = items[i];
      const p = Math.min(1 - 1e-12, Math.max(1e-12, itemProbability(b, c, theta)));
      lp += scored[i] === 1 ? Math.log(p) : Math.log(1 - p);
    }
    logWeights[q] = lp;
    if (lp > maxLog) maxLog = lp;
  }

  const weights = new Array(GRID_COUNT);
  let sumWeights = 0;
  for (let q = 0; q < GRID_COUNT; q += 1) {
    const w = Math.exp(logWeights[q] - maxLog);
    weights[q] = w;
    sumWeights += w;
  }
  for (let q = 0; q < GRID_COUNT; q += 1) weights[q] /= sumWeights;

  let theta = 0;
  for (let q = 0; q < GRID_COUNT; q += 1) theta += grid[q] * weights[q];
  let variance = 0;
  for (let q = 0; q < GRID_COUNT; q += 1) variance += (grid[q] - theta) ** 2 * weights[q];
  const sem = Math.sqrt(variance);
  const thetaLow = quantileFromWeights(weights, 0.025);
  const thetaHigh = quantileFromWeights(weights, 0.975);

  // Map unrounded latent theta and posterior bounds independently onto 100 + 15*theta
  const iq = Math.round(100 + 15 * theta);
  const iqLow = Math.round(100 + 15 * thetaLow);
  const iqHigh = Math.round(100 + 15 * thetaHigh);

  return {
    iq,
    iqLow,
    iqHigh,
    theta: Number(theta.toFixed(2)),
    thetaLow: Number(thetaLow.toFixed(2)),
    thetaHigh: Number(thetaHigh.toFixed(2)),
    sem: Number(sem.toFixed(2)),
    info: Number(testInformation(theta).toFixed(2)),
    rawCorrect,
    totalItems: items.length,
    assessmentVersion: ASSESSMENT_VERSION,
    isPopulationIq: false
  };
}

const flatQuestions = sectionDefs.flatMap((section, sIdx) =>
  section.items.map(([id, type, prompt, , , , meta], qIdx) => ({
    id,
    type,
    prompt,
    options: meta.options ?? null,
    image: meta.figure ? './images/' + meta.figure + '.webp' : null,
    sequence: meta.sequence ?? null,
    section: section.title,
    part: sIdx + 1,
    parts: sectionDefs.length,
    position: qIdx + 1,
    partLength: section.items.length
  }))
);

function escapeHtml(value = '') {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value).replace(/[&<>"']/g, (ch) => map[ch]);
}

function fmtSd(val) {
  const n = Number(val);
  return (n > 0 ? '+' : '') + n.toFixed(2) + ' SD';
}

function mountApp(root) {
  let step = 'intro';
  let index = 0;
  let answers = new Array(flatQuestions.length);
  let lastResult = null;

  const disclosureHtml = `
    <details>
      <summary>Method, data source &amp; limits</summary>
      <p><strong>How Estimated IQ is computed.</strong> Responses to these 20 untimed items are scored with a fixed-guessing 1PL item response model (<code>a = 1.2314</code>, <code>b = −2.42</code> to <code>−0.10</code>, Bayesian EAP under a <code>N(0, 1.5²)</code> prior) calibrated on SAFRAN’s untimed adult study sample (<em>Sample 1a/1b</em>, <em>N</em> = 108 German-speaking adults aged 17–57 across school tracks). Latent ability <code>θ</code> and its 2.5th/97.5th posterior quantiles are mapped directly onto conventional IQ-style units via <code>100 + 15 × θ</code> and rounded independently.</p>
      <ul>
        <li><strong>Large measurement error:</strong> Twenty untimed questions carry wide statistical uncertainty (shown by the 95% range), especially near 0/20 or 20/20 or when correct answers come only on 5- or 6-choice visual items with chance guessing.</li>
        <li><strong>Not clinically or population-normed:</strong> Expressing study-sample <code>SD</code> units on a <code>100 ± 15</code> scale and displaying a wide interval does not establish general-population IQ norms or adjust for sample composition, translation, short-form selection, or unproctored testing.</li>
        <li><strong>Browser-only self-check:</strong> Everything runs locally on your phone or browser with no server uploads, accounts, or analytics. Because static client code is inspectable, this is not a secure or proctored exam.</li>
      </ul>
      <p>Source: Adapted from SAFRAN (<a href="https://doi.org/10.1016/j.intell.2025.101947" target="_blank" rel="noopener noreferrer">Mussel, Schäpers, Schulte, Hewig, &amp; Krumm, 2025</a>, <em>Intelligence</em>; open test materials <a href="https://osf.io/rdfky/" target="_blank" rel="noopener noreferrer">osf.io/rdfky</a> and validation data <a href="https://osf.io/n9sfg/" target="_blank" rel="noopener noreferrer">osf.io/n9sfg</a>, publicly available free of charge).</p>
    </details>`;

  function render() {
    if (step === 'intro') {
      root.innerHTML = `
        <section class="card stack">
          <div class="eyebrow">Untimed · 20 questions</div>
          <h1>Estimated IQ</h1>
          <p>Four short sections (5 visual analogies, 5 visual matrices, 5 number series, and 5 arithmetic problems). Take your time and work without calculators or outside help.</p>
          <p class="muted">Study-based estimate on the IQ scale (100 ± 15); large margin of error; not a clinically or population-normed IQ. Answers stay in this browser tab and are never uploaded.</p>
          <div class="actions">
            <button type="button" class="btn" id="start-btn">Start 20 questions →</button>
          </div>
          ${disclosureHtml}
        </section>`;
      root.querySelector('#start-btn').addEventListener('click', () => {
        step = 'question';
        render();
      });
      return;
    }

    if (step === 'question') {
      const q = flatQuestions[index];
      const isLast = index === flatQuestions.length - 1;
      const isNum = q.type === 'number';
      const controls = isNum
        ? `<label class="num-label">Your numeric answer
             <input class="num-input" id="num-ans" type="text" inputmode="decimal" autocomplete="off" placeholder="e.g. 12 or 4.5" maxlength="24" required value="${escapeHtml(answers[index] ?? '')}">
           </label>`
        : `<fieldset class="choices" aria-label="Answer choices">` +
          q.options.map((opt, optIdx) =>
            `<label class="choice"><input type="radio" name="choice" value="${optIdx}" ${answers[index] === optIdx ? 'checked' : ''} required>${escapeHtml(opt)}</label>`
          ).join('') +
          `</fieldset>`;

      root.innerHTML = `
        <section class="card stack">
          <div class="eyebrow">Part ${q.part} of ${q.parts} · ${escapeHtml(q.section)}</div>
          <progress class="progress" value="${index + 1}" max="${flatQuestions.length}" aria-label="Progress"></progress>
          <p class="muted">Question ${q.position} of ${q.partLength} (Overall ${index + 1} of ${flatQuestions.length})</p>
          <form id="q-form" class="stack" novalidate>
            <p class="prompt">${escapeHtml(q.prompt)}</p>
            ${q.sequence ? `<p class="sequence">${escapeHtml(q.sequence)}</p>` : ''}
            ${q.image ? `<img class="figure" src="${escapeHtml(q.image)}" alt="Visual puzzle with lettered options">` : ''}
            ${controls}
            <p class="error" id="q-err" hidden role="alert"></p>
            <div class="actions">
              <button type="button" class="btn secondary" id="back-btn">← Back</button>
              <button type="submit" class="btn">${isLast ? 'See Estimated IQ' : 'Next →'}</button>
            </div>
          </form>
        </section>`;

      const form = root.querySelector('#q-form');
      const err = root.querySelector('#q-err');
      if (isNum) {
        const input = root.querySelector('#num-ans');
        input.addEventListener('input', () => { answers[index] = input.value; });
      } else {
        form.addEventListener('change', (e) => { answers[index] = Number(e.target.value); });
      }
      root.querySelector('#back-btn').addEventListener('click', () => {
        if (index === 0) step = 'intro';
        else index -= 1;
        render();
        window.scrollTo(0, 0);
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (isNum) {
          const val = String(root.querySelector('#num-ans').value ?? '').trim();
          if (!NUMBER_RE.test(val)) {
            err.textContent = 'Enter a valid number (for example, 12 or 4.5).';
            err.hidden = false;
            return;
          }
          answers[index] = val;
        } else {
          const checked = form.querySelector('input[name="choice"]:checked');
          if (!checked) {
            err.textContent = 'Choose one option to continue.';
            err.hidden = false;
            return;
          }
          answers[index] = Number(checked.value);
        }
        if (!isLast) {
          index += 1;
          render();
          window.scrollTo(0, 0);
          return;
        }
        lastResult = scoreAssessment(answers);
        step = 'result';
        render();
        window.scrollTo(0, 0);
      });
      return;
    }

    const r = lastResult;
    const summaryText = `Estimated IQ: ${r.iq} (95% range ${r.iqLow}–${r.iqHigh}; ${fmtSd(r.theta)} vs. study sample). Study-based estimate on the IQ scale (100 ± 15); large margin of error; not a clinically or population-normed IQ.`;
    root.innerHTML = `
      <section class="card stack">
        <div class="eyebrow">Result · Stays on your device</div>
        <h2>Estimated IQ</h2>
        <div class="score-box">
          <div class="score-num">${escapeHtml(r.iq)}</div>
          <div class="score-range">95% range ${escapeHtml(r.iqLow)}–${escapeHtml(r.iqHigh)}</div>
          <p class="muted" style="margin-top:6px">${escapeHtml(fmtSd(r.theta))} (${escapeHtml(fmtSd(r.thetaLow))} to ${escapeHtml(fmtSd(r.thetaHigh))}) vs. study sample</p>
        </div>
        <p class="muted">Study-based estimate on the IQ scale (100 ± 15); large margin of error; not a clinically or population-normed IQ. Nothing was sent to any server.</p>
        <div class="actions">
          <button type="button" class="btn secondary" id="copy-btn">Copy summary</button>
          <button type="button" class="btn secondary" id="reset-btn">Start over</button>
        </div>
        ${disclosureHtml}
      </section>`;
    root.querySelector('#copy-btn').addEventListener('click', async (e) => {
      try {
        await navigator.clipboard.writeText(summaryText);
        e.currentTarget.textContent = 'Copied';
      } catch {
        e.currentTarget.textContent = 'Copy unavailable';
      }
    });
    root.querySelector('#reset-btn').addEventListener('click', () => {
      answers = new Array(flatQuestions.length);
      index = 0;
      lastResult = null;
      step = 'intro';
      render();
    });
  }

  render();
}

if (typeof document !== 'undefined') {
  const appEl = document.getElementById('app');
  if (appEl) mountApp(appEl);
}
