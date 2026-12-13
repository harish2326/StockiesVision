// Offline check of the maths (no network needed): node src/selftest.js
import { runEnsemble } from './analysis/simulation.js';
import { backtestDaily } from './analysis/backtest.js';
import { rsi, macd, bollinger, atr, stochastic } from './analysis/indicators.js';

let p = 100;
const bars = [];
for (let d = 0; d < 6; d++) for (let i = 0; i < 75; i++) {
  const o = p; p *= Math.exp((Math.random() - 0.5) * 0.004);
  bars.push({ t: d * 864e5 + i * 3e5, day: d, o, h: Math.max(o, p) * 1.0008, l: Math.min(o, p) * 0.9992, c: p, v: 1000 + Math.random() * 500 });
}
const t0 = Date.now();
const sim = runEnsemble({ bars, lastPrice: p, steps: 40, refs: { prevClose: 100, open: 100, dayHigh: p * 1.002, dayLow: p * 0.998 }, runs: 10000 });
console.log(`10,000 runs x ${sim.steps} steps in ${Date.now() - t0} ms`);
console.log('last', p.toFixed(2), 'median', sim.final.median.toFixed(2), 'p5-p95', sim.final.p5.toFixed(2), sim.final.p95.toFixed(2));
console.log('views', sim.interpretation.bullish, sim.interpretation.bearish, sim.interpretation.neutral, 'probUp', sim.final.probAboveLast.toFixed(3));
console.log('bands monotone:', sim.bands.p5.every((v, i) => v <= sim.bands.p50[i] && sim.bands.p50[i] <= sim.bands.p95[i]));

const daily = Array.from({ length: 600 }, (_, i) => { const c = 100 + i * 0.05 + Math.sin(i / 9) * 5 + Math.random(); return { t: i, o: c, h: c + 1, l: c - 1, c, v: 1 }; });
console.log('backtest', backtestDaily(daily));
const c = daily.map((x) => x.c);
console.log('rsi', rsi(c).at(-1).toFixed(1), 'macd', macd(c).hist.at(-1).toFixed(3), 'bb', bollinger(c).upper.at(-1).toFixed(1),
  'atr', atr(daily.map((x) => x.h), daily.map((x) => x.l), c).at(-1).toFixed(2), 'stoch', stochastic(daily.map((x) => x.h), daily.map((x) => x.l), c).k.at(-1).toFixed(1));
