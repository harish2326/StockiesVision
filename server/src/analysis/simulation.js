import { avg, stdev } from './indicators.js';

const randn = () => {
  let u = 0;
  while (u === 0) u = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
};
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const randIn = (a, b) => a + Math.random() * (b - a);
const studentT = (df) => {
  let chi = 0;
  for (let i = 0; i < df; i++) chi += randn() ** 2;
  return (randn() / Math.sqrt(chi / df)) * Math.sqrt((df - 2) / df); // unit variance
};

function lastEma(v, p) {
  const k = 2 / (p + 1);
  const from = Math.max(0, v.length - p * 4);
  let e = v[from];
  for (let i = from + 1; i < v.length; i++) e = v[i] * k + e * (1 - k);
  return e;
}
function lastRsi(v, p) {
  let g = 0, l = 0;
  for (let i = v.length - p; i < v.length; i++) {
    const d = v[i] - v[i - 1];
    if (d >= 0) g += d; else l -= d;
  }
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}

const pctile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))];
const R = (x) => Number(Number(x).toPrecision(7));

/**
 * Ensemble of `runs` independent interpretations. Every run randomly draws:
 *   - a look-back window, a volatility estimator (std / EWMA / Parkinson / MAD) and a vol uncertainty shock
 *   - indicator parameters (EMA pair, RSI period, Bollinger period & width) -> its own bullish/bearish/neutral view
 *   - a drift model (none / indicator-view / shrunk historical mean)
 *   - a shock distribution (normal / Student-t / bootstrapped residuals)
 * then simulates a price path to the end of the session.
 */
export function runEnsemble({ bars, lastPrice, steps, refs, runs = 10000, sampleCount = 25, ignoreGaps = true }) {
  steps = Math.max(1, steps);
  const closes = bars.map((b) => b.c);
  const n = closes.length;
  const dayOf = (b) => b.day;
  const rets = [], hl2 = [];
  for (let i = 1; i < n; i++) {
    if (ignoreGaps && dayOf(bars[i]) !== dayOf(bars[i - 1])) continue; // ignore overnight gaps for intraday volatility
    rets.push(Math.log(closes[i] / closes[i - 1]));
    hl2.push(Math.log(bars[i].h / bars[i].l) ** 2);
  }
  if (rets.length < 40) throw new Error('Not enough intraday history to simulate');

  const paths = new Float32Array(runs * steps);
  const finals = new Float32Array(runs), maxes = new Float32Array(runs), mins = new Float32Array(runs);
  const views = { bullish: 0, bearish: 0, neutral: 0 };
  const families = { volatility: [0, 0, 0, 0], drift: [0, 0, 0], shocks: [0, 0, 0] };
  const famBull = { drift: [0, 0, 0] };

  for (let r = 0; r < runs; r++) {
    const L = randInt(Math.min(30, rets.length), Math.min(400, rets.length));
    const win = rets.slice(-L);
    const m = avg(win), sd = stdev(win) || 1e-5;

    // volatility estimator
    const volMode = randInt(0, 3);
    let sigma = sd;
    if (volMode === 1) {
      const lam = randIn(0.9, 0.99);
      let v = sd * sd;
      for (const x of win) v = lam * v + (1 - lam) * x * x;
      sigma = Math.sqrt(v);
    } else if (volMode === 2) {
      sigma = Math.sqrt(hl2.slice(-L).reduce((s, x) => s + x, 0) / (4 * Math.LN2 * L));
    } else if (volMode === 3) {
      sigma = 1.2533 * avg(win.map((x) => Math.abs(x - m)));
    }
    sigma = Math.max(1e-6, sigma * Math.exp(randn() * 0.15));
    families.volatility[volMode]++;

    // this run's own reading of the chart
    const fast = randInt(5, 15), slow = randInt(20, 60);
    const rp = randInt(7, 21), bp = randInt(14, 30), bk = randIn(1.5, 2.5);
    const tail = closes.slice(-Math.max(bp, rp + 1));
    const z = (lastPrice - avg(tail.slice(-bp))) / (stdev(tail.slice(-bp)) || 1e-9);
    const rs = lastRsi(closes, rp);
    const trendV = lastEma(closes, fast) > lastEma(closes, slow) ? 1 : -1;
    const rsiV = rs < 35 ? 1 : rs > 65 ? -1 : 0;
    const bollV = z < -bk ? 1 : z > bk ? -1 : 0;
    const score = randIn(0, 1) * trendV + randIn(0, 1) * rsiV + randIn(0, 1) * bollV;
    const view = score > 0.2 ? 1 : score < -0.2 ? -1 : 0;
    if (view > 0) views.bullish++; else if (view < 0) views.bearish++; else views.neutral++;

    // drift
    const driftMode = randInt(0, 2);
    families.drift[driftMode]++;
    const mu = driftMode === 0 ? 0 : driftMode === 1 ? view * randIn(0, 0.08) * sigma : 0.5 * m;
    if (view > 0) famBull.drift[driftMode]++;

    // shocks
    const shockMode = randInt(0, 2);
    families.shocks[shockMode]++;
    const df = randInt(3, 8);

    let p = lastPrice, mx = p, mn = p;
    const base = r * steps;
    for (let s = 0; s < steps; s++) {
      const e = shockMode === 0 ? randn() : shockMode === 1 ? studentT(df) : (win[randInt(0, L - 1)] - m) / sd;
      p *= Math.exp(mu - 0.5 * sigma * sigma + sigma * e);
      paths[base + s] = p;
      if (p > mx) mx = p;
      if (p < mn) mn = p;
    }
    finals[r] = p; maxes[r] = mx; mins[r] = mn;
  }

  // percentile bands per step
  const bands = { p5: [], p25: [], p50: [], p75: [], p95: [] };
  const col = new Float32Array(runs);
  for (let s = 0; s < steps; s++) {
    for (let r = 0; r < runs; r++) col[r] = paths[r * steps + s];
    col.sort();
    bands.p5.push(R(pctile(col, 0.05))); bands.p25.push(R(pctile(col, 0.25))); bands.p50.push(R(pctile(col, 0.5)));
    bands.p75.push(R(pctile(col, 0.75))); bands.p95.push(R(pctile(col, 0.95)));
  }
  const samples = Array.from({ length: sampleCount }, (_, i) => Array.from(paths.subarray(i * steps, (i + 1) * steps), R));

  const sortedFinals = Float32Array.from(finals).sort();
  const frac = (fn) => { let c = 0; for (let i = 0; i < runs; i++) if (fn(i)) c++; return c / runs; };
  const lo = sortedFinals[0], hi = sortedFinals[runs - 1], bins = 24, w = (hi - lo) / bins || 1;
  const counts = new Array(bins).fill(0);
  for (const f of sortedFinals) counts[Math.min(bins - 1, Math.floor((f - lo) / w))]++;

  let expHigh = 0, expLow = 0;
  for (let i = 0; i < runs; i++) { expHigh += Math.max(refs.dayHigh, maxes[i]); expLow += Math.min(refs.dayLow, mins[i]); }

  const decided = views.bullish + views.bearish;
  return {
    runs, steps, bands, samples,
    final: {
      mean: avg(Array.from(sortedFinals)), median: pctile(sortedFinals, 0.5),
      p5: pctile(sortedFinals, 0.05), p25: pctile(sortedFinals, 0.25), p75: pctile(sortedFinals, 0.75), p95: pctile(sortedFinals, 0.95),
      probAboveLast: frac((i) => finals[i] > lastPrice),
      probAbovePrevClose: frac((i) => finals[i] > refs.prevClose),
      probAboveOpen: frac((i) => finals[i] > refs.open),
      probNewDayHigh: frac((i) => maxes[i] > refs.dayHigh),
      probNewDayLow: frac((i) => mins[i] < refs.dayLow),
      probUp10: frac((i) => finals[i] > lastPrice * 1.1),
      probDown10: frac((i) => finals[i] < lastPrice * 0.9),
    },
    expectedHigh: expHigh / runs,
    expectedLow: expLow / runs,
    histogram: { lo, width: w, counts },
    interpretation: {
      ...views,
      netBias: decided ? (views.bullish - views.bearish) / decided : 0,
      families,
    },
  };
}
