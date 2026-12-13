import { sma, ema, rsi, macd } from './indicators.js';

/**
 * Honest "proof" for the technical score: replay the same rule-set on past daily bars
 * and count how often "bullish/bearish" matched the NEXT day's direction.
 */
export function backtestDaily(bars) {
  const c = bars.map((b) => b.c);
  if (c.length < 260) return null;
  const s50 = sma(c, 50), e9 = ema(c, 9), e21 = ema(c, 21), r = rsi(c, 14), m = macd(c).hist;
  let calls = 0, hits = 0, bullCalls = 0, bullHits = 0, bearCalls = 0, bearHits = 0;
  for (let i = 210; i < c.length - 1; i++) {
    const score =
      (c[i] > s50[i] ? 1 : -1) + (e9[i] > e21[i] ? 1 : -1) + (m[i] > 0 ? 1 : -1) + (r[i] < 30 ? 1 : r[i] > 70 ? -1 : 0);
    if (Math.abs(score) < 2) continue;
    const up = c[i + 1] > c[i];
    calls++;
    if (score > 0) { bullCalls++; if (up) { hits++; bullHits++; } }
    else { bearCalls++; if (!up) { hits++; bearHits++; } }
  }
  if (!calls) return null;
  return {
    days: c.length - 211,
    calls,
    hitRate: hits / calls,
    bullish: { calls: bullCalls, hitRate: bullCalls ? bullHits / bullCalls : null },
    bearish: { calls: bearCalls, hitRate: bearCalls ? bearHits / bearCalls : null },
  };
}
