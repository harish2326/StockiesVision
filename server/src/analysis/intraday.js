import { getQuote, getIntraday, getDaily } from '../services/market.js';
import { sma, ema, rsi, macd, bollinger, stochastic, vwap, atr, pivots, last } from './indicators.js';
import { runEnsemble } from './simulation.js';
import { backtestDaily } from './backtest.js';
import { toIso } from '../util/format.js';

const STEP_MS = 5 * 60 * 1000;
const toMs = (v) => (v instanceof Date ? v.getTime() : v < 1e12 ? v * 1000 : v);
const hhmm = (t, offMs) => {
  const d = new Date(t + offMs);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
};
const sig = (name, value, bias, detail) => ({ name, value, bias, detail });
const f2 = (x) => (x == null ? 'n/a' : x.toFixed(2));

export async function buildIntraday(symbol) {
  const [quote, intra, daily] = await Promise.all([getQuote(symbol), getIntraday(symbol, '5m', 8), getDaily(symbol, 3)]);
  if (intra.bars.length < 60) throw new Error('Not enough intraday data for this symbol (market may be illiquid or not supported).');

  const offMs = (intra.meta.gmtoffset ?? 0) * 1000;
  const bars = intra.bars.map((b) => ({ ...b, day: Math.floor((b.t + offMs) / 864e5) }));
  // Align the forming 5-min candle with the live quote so the chart never lags the headline price.
  const livePrice = quote.regularMarketPrice;
  if (livePrice != null && quote.marketState === 'REGULAR') {
    const lb = bars[bars.length - 1];
    lb.c = livePrice; lb.h = Math.max(lb.h, livePrice); lb.l = Math.min(lb.l, livePrice);
  }
  const lastBar = last(bars);
  const session = bars.filter((b) => b.day === lastBar.day);
  const closes = bars.map((b) => b.c), highs = bars.map((b) => b.h), lows = bars.map((b) => b.l);

  const price = quote.regularMarketPrice ?? lastBar.c;
  const prevClose = quote.regularMarketPreviousClose ?? daily.bars.at(-2)?.c ?? session[0].o;
  const open = quote.regularMarketOpen ?? session[0].o;
  const dayHigh = Math.max(quote.regularMarketDayHigh ?? 0, ...session.map((b) => b.h));
  const dayLow = Math.min(quote.regularMarketDayLow ?? Infinity, ...session.map((b) => b.l));
  const sessionVwap = vwap(session);
  const prevDay = [...daily.bars].reverse().find((b) => Math.floor((b.t + offMs) / 864e5) < lastBar.day);
  const pv = prevDay ? pivots(prevDay.h, prevDay.l, prevDay.c) : null;

  // ---------- technical signals (each carries its own numbers = the "proof") ----------
  const r14 = last(rsi(closes, 14)), m = macd(closes), bb = bollinger(closes, 20, 2), st = stochastic(highs, lows, closes, 14, 3);
  const e9 = last(ema(closes, 9)), e21 = last(ema(closes, 21)), a14 = last(atr(highs, lows, closes, 14));
  const pctB = (price - last(bb.lower)) / (last(bb.upper) - last(bb.lower));
  const orb = session.slice(0, 3);
  const orHigh = Math.max(...orb.map((b) => b.h)), orLow = Math.min(...orb.map((b) => b.l));
  const recentVol = session.slice(-3).reduce((s, b) => s + b.v, 0) / Math.max(1, Math.min(3, session.length));
  const avgVol = bars.reduce((s, b) => s + b.v, 0) / bars.length;
  const dc = daily.bars.map((b) => b.c);
  const d50 = last(sma(dc, 50)), d200 = last(sma(dc, 200)), dr = last(rsi(dc, 14));
  const gapPct = ((open - prevClose) / prevClose) * 100;

  const signals = [
    sig('EMA 9 vs EMA 21 (5 min)', `${f2(e9)} / ${f2(e21)}`, e9 > e21 ? 1 : -1, e9 > e21 ? 'Short-term trend is above the medium trend.' : 'Short-term trend is below the medium trend.'),
    sig('RSI 14 (5 min)', f2(r14), r14 > 70 ? -1 : r14 < 30 ? 1 : r14 > 55 ? 1 : r14 < 45 ? -1 : 0, r14 > 70 ? 'Overbought, pullback risk.' : r14 < 30 ? 'Oversold, bounce possible.' : 'Inside the normal band; reading shows momentum direction.'),
    sig('MACD histogram (5 min)', f2(last(m.hist)), last(m.hist) > 0 ? 1 : -1, last(m.hist) > (m.hist.at(-2) ?? 0) ? 'Histogram rising: momentum improving.' : 'Histogram falling: momentum fading.'),
    sig('Bollinger %B (5 min)', f2(pctB), pctB > 1 ? -1 : pctB < 0 ? 1 : pctB > 0.6 ? 1 : pctB < 0.4 ? -1 : 0, pctB > 1 ? 'Price above upper band (stretched).' : pctB < 0 ? 'Price below lower band (stretched).' : 'Price within bands.'),
    sig('Stochastic %K/%D', `${f2(last(st.k))} / ${f2(last(st.d))}`, last(st.k) > last(st.d) ? 1 : -1, last(st.k) > 80 ? 'Overbought zone.' : last(st.k) < 20 ? 'Oversold zone.' : 'Mid-range.'),
    sig('Price vs session VWAP', `${f2(price)} vs ${f2(sessionVwap)}`, sessionVwap == null ? 0 : price > sessionVwap ? 1 : -1, 'Above VWAP means buyers are in control on average.'),
    sig('Opening range (first 15 min)', `${f2(orLow)} - ${f2(orHigh)}`, price > orHigh ? 1 : price < orLow ? -1 : 0, price > orHigh ? 'Breakout above the opening range.' : price < orLow ? 'Breakdown below the opening range.' : 'Still inside the opening range.'),
    sig('Gap vs previous close', `${gapPct.toFixed(2)}%`, gapPct > 0.5 ? 1 : gapPct < -0.5 ? -1 : 0, 'Open versus yesterday\'s close.'),
    sig('Volume (last 15 min vs avg)', `${(recentVol / (avgVol || 1)).toFixed(2)}x`, recentVol > 1.5 * avgVol ? (price >= open ? 1 : -1) : 0, 'High volume validates the move direction.'),
    pv && sig('Pivot position', `P ${f2(pv.P)}`, price > pv.P ? 1 : -1, `Support ${f2(pv.S1)} / Resistance ${f2(pv.R1)}.`),
    sig('Daily trend (SMA 50 / 200)', `${f2(d50)} / ${f2(d200)}`, price > d50 && d50 > (d200 ?? 0) ? 1 : price < d50 ? -1 : 0, 'Higher time-frame backdrop.'),
    sig('Daily RSI 14', f2(dr), dr > 70 ? -1 : dr < 30 ? 1 : 0, 'Higher time-frame stretch.'),
  ].filter(Boolean);
  // ---------- data checks: cross-verify the feed against itself ----------
  const checks = [];
  const mp = intra.meta.regularMarketPrice;
  if (mp != null && quote.regularMarketPrice != null) {
    const d = Math.abs(mp / quote.regularMarketPrice - 1);
    checks.push({ name: 'Price source agreement', status: d <= 0.005 ? 'ok' : 'warn', detail: d <= 0.005 ? 'Quote and chart feed agree within 0.5%.' : `Quote ${f2(quote.regularMarketPrice)} and chart feed ${f2(mp)} differ by ${(d * 100).toFixed(2)}%.` });
  }
  const prevCompleted = [...daily.bars].reverse().find((b) => Math.floor((b.t + offMs) / 864e5) < lastBar.day);
  if (prevCompleted && quote.regularMarketPreviousClose != null) {
    const d = Math.abs(prevCompleted.c / quote.regularMarketPreviousClose - 1);
    checks.push({ name: 'Previous close agreement', status: d <= 0.005 ? 'ok' : 'warn', detail: d <= 0.005 ? "Quote's previous close matches the last completed daily bar." : `Quote says ${f2(quote.regularMarketPreviousClose)} but the last daily bar closed at ${f2(prevCompleted.c)}; a corporate action may apply.` });
  }
  const okOhlc = dayLow <= Math.min(open, price) + 1e-9 && dayHigh >= Math.max(open, price) - 1e-9 && dayLow <= dayHigh;
  checks.push({ name: 'Open/high/low/close consistent', status: okOhlc ? 'ok' : 'warn', detail: okOhlc ? 'Low is at or below open and close; high is at or above them.' : 'Open, high, low and close do not line up; treat this session summary with caution.' });
  const jump = Math.abs(price / prevClose - 1);
  if (jump > 0.2) checks.push({ name: 'Large move', status: 'warn', detail: `Price is ${(jump * 100).toFixed(1)}% from the previous close; confirm there is no split, bonus or circuit-limit event.` });

  const techScore = signals.reduce((s, x) => s + x.bias, 0) / signals.length;

  // ---------- horizon ----------
  const reg = intra.meta.currentTradingPeriod?.regular;
  const regStart = reg ? toMs(reg.start) : null, regEnd = reg ? toMs(reg.end) : null;
  const now = Date.now();
  const isOpen = regStart && regEnd && now >= regStart && now <= regEnd;
  const fullSteps = regStart && regEnd ? Math.round((regEnd - regStart) / STEP_MS) : 75;
  const steps = isOpen ? Math.max(1, Math.ceil((regEnd - now) / STEP_MS)) : fullSteps;
  const futureStart = isOpen ? lastBar.t + STEP_MS : regStart ?? lastBar.t + STEP_MS;
  const futureLabels = Array.from({ length: steps }, (_, k) => hhmm(futureStart + k * STEP_MS, offMs));

  const sim = runEnsemble({ bars, lastPrice: price, steps, refs: { prevClose, open, dayHigh, dayLow }, runs: 10000 });
  const bt = backtestDaily(daily.bars);

  // ---------- verdict ----------
  const net = sim.interpretation.netBias;
  const blended = 0.6 * net + 0.4 * techScore;
  const bias = blended > 0.12 ? 'Bullish' : blended < -0.12 ? 'Bearish' : 'Neutral';
  const direction = bias === 'Bullish' ? 'up' : bias === 'Bearish' ? 'down' : 'sideways';

  const candles = session.map((b, i) => ({ i, label: hhmm(b.t, offMs), o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }));

  return {
    symbol, name: quote.longName || quote.shortName || symbol, currency: quote.currency, exchange: quote.fullExchangeName,
    marketState: quote.marketState, asOf: new Date().toISOString(), isLive: !!isOpen, source: quote._source ?? 'yahoo', candleSource: intra.source,
    quoteTime: toIso(quote.regularMarketTime), dataDelayMin: quote.exchangeDataDelayedBy ?? null,
    stale: quote.marketState === 'REGULAR' && quote.regularMarketTime != null && Date.now() - new Date(quote.regularMarketTime).getTime() > 20 * 60e3,
    techSummary: { score: techScore, bias: techScore > 0.2 ? 'Bullish' : techScore < -0.2 ? 'Bearish' : 'Neutral' },
    ohlc: {
      prevClose, open, high: dayHigh, low: dayLow, close: price,
      change: price - prevClose, changePct: ((price - prevClose) / prevClose) * 100,
      volume: quote.regularMarketVolume ?? session.reduce((s, b) => s + b.v, 0),
      vwap: sessionVwap, atr: a14, fiftyTwoWeekHigh: quote.fiftyTwoWeekHigh, fiftyTwoWeekLow: quote.fiftyTwoWeekLow,
      avgVolume3m: quote.averageDailyVolume3Month,
    },
    pivots: pv,
    candles, forecast: { labels: futureLabels, startsAfterIndex: candles.length - 1, ...sim },
    prediction: {
      bias, direction, techScore, netBias: net,
      agreement: Math.round(Math.abs(blended) * 100),
      expectedClose: sim.final.median, range90: [sim.final.p5, sim.final.p95], range50: [sim.final.p25, sim.final.p75],
      expectedHigh: sim.expectedHigh, expectedLow: sim.expectedLow,
      probabilities: sim.final,
      summary: `${bias}. Across ${sim.runs.toLocaleString('en-IN')} randomised chart readings, ${sim.interpretation.bullish.toLocaleString('en-IN')} lean up, ${sim.interpretation.bearish.toLocaleString('en-IN')} lean down and ${sim.interpretation.neutral.toLocaleString('en-IN')} are neutral. ` +
        `${(sim.final.probAboveLast * 100).toFixed(0)}% of simulated paths finish above the current price; the median finish is ${f2(sim.final.median)} (90% range ${f2(sim.final.p5)} to ${f2(sim.final.p95)}).`,
    },
    signals, backtest: bt, checks,
    disclaimer: 'Statistical estimate from past prices, not financial advice. Markets can move against any model; never risk money you cannot afford to lose.',
  };
}
