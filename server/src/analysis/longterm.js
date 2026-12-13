import { getQuote, getDaily, getFundamentals } from '../services/market.js';
import { sma, rsi, macd, maxDrawdown, stdev, last } from './indicators.js';
import { backtestDaily } from './backtest.js';
import { runEnsemble } from './simulation.js';
import { pickTtm, pickBalance } from './figures.js';
import { fmtBig, fmtNum, pct, toIso } from '../util/format.js';

const safeDiv = (a, b) => (a == null || b == null || b === 0 ? null : a / b);
const cagr = (a, b, yrs) => (a > 0 && b > 0 && yrs > 0 ? (b / a) ** (1 / yrs) - 1 : null);
const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

export async function buildLongTerm(symbol) {
  const [quote, daily, fund] = await Promise.all([getQuote(symbol), getDaily(symbol, 5), getFundamentals(symbol)]);
  const { summary, annual } = fund;
  const currency = quote.currency;
  const fcur = quote.financialCurrency || currency; // statements can be reported in a different currency than the share price
  const ttmPick = pickTtm(fund), balPick = pickBalance(fund);
  const T = ttmPick.row, Bq = balPick.row; // freshest income/cash-flow (TTM) and balance sheet (latest quarter)
  const price = quote.regularMarketPrice;
  const fd = summary.financialData || {}, sd = summary.summaryDetail || {}, ks = summary.defaultKeyStatistics || {}, ap = summary.assetProfile || {};

  // ---------- derived fundamentals ----------
  const L = annual.at(-1) ?? {}, P = annual.at(-2) ?? {}, F = annual[0] ?? {};
  const yrs = annual.length - 1;
  const d = {
    revenueCagr: yrs > 0 ? cagr(F.revenue, L.revenue, yrs) : null,
    netIncomeCagr: yrs > 0 ? cagr(F.netIncome, L.netIncome, yrs) : null,
    epsGrowthLatest: P.eps > 0 && L.eps != null ? L.eps / P.eps - 1 : null,
    grossMargin: safeDiv(T.grossProfit, T.revenue) ?? safeDiv(L.grossProfit, L.revenue),
    operatingMargin: safeDiv(T.operatingIncome, T.revenue) ?? safeDiv(L.operatingIncome, L.revenue) ?? num(fd.operatingMargins),
    netMargin: safeDiv(T.netIncome, T.revenue) ?? safeDiv(L.netIncome, L.revenue) ?? num(fd.profitMargins),
    netMarginFirst: safeDiv(F.netIncome, F.revenue),
    roe: safeDiv(T.netIncome, Bq.equity) ?? safeDiv(L.netIncome, L.equity) ?? num(fd.returnOnEquity),
    roa: safeDiv(T.netIncome, Bq.totalAssets) ?? safeDiv(L.netIncome, L.totalAssets) ?? num(fd.returnOnAssets),
    debtToEquity: safeDiv(Bq.totalDebt, Bq.equity) ?? safeDiv(L.totalDebt, L.equity) ?? (num(fd.debtToEquity) != null ? fd.debtToEquity / 100 : null),
    currentRatio: safeDiv(Bq.currentAssets, Bq.currentLiabilities) ?? safeDiv(L.currentAssets, L.currentLiabilities) ?? num(fd.currentRatio),
    interestCoverage: T.interestExpense ? safeDiv(T.operatingIncome, Math.abs(T.interestExpense)) : L.interestExpense ? safeDiv(L.operatingIncome, Math.abs(L.interestExpense)) : null,
    ocfToNetIncome: T.netIncome > 0 ? safeDiv(T.operatingCashFlow, T.netIncome) : null,
    fcfPositiveYears: annual.filter((r) => r.freeCashFlow != null && r.freeCashFlow > 0).length,
    fcfYearsKnown: annual.filter((r) => r.freeCashFlow != null).length,
    otherIncomeShare: T.pretaxIncome > 0 && T.otherIncome != null ? T.otherIncome / T.pretaxIncome : null,
    revenueGrowthTtm: num(fd.revenueGrowth),
    earningsGrowthTtm: num(fd.earningsGrowth),
    pe: num(sd.trailingPE) ?? num(quote.trailingPE),
    forwardPe: num(sd.forwardPE) ?? num(ks.forwardPE),
    pb: num(ks.priceToBook) ?? num(quote.priceToBook),
    peg: num(ks.pegRatio),
    dividendYield: num(sd.dividendYield),
    beta: num(sd.beta) ?? num(ks.beta),
    targetMean: num(fd.targetMeanPrice),
    analysts: num(fd.numberOfAnalystOpinions),
    recommendation: fd.recommendationKey ?? null,
  };

  // ---------- technicals (daily) ----------
  const c = daily.bars.map((b) => b.c);
  const s50 = sma(c, 50), s200 = sma(c, 200), r = rsi(c, 14), m = macd(c);
  const cross = (() => {
    for (let i = c.length - 1; i > Math.max(200, c.length - 90); i--) {
      if (s50[i] != null && s200[i] != null && s50[i - 1] != null && s200[i - 1] != null) {
        if (s50[i] > s200[i] && s50[i - 1] <= s200[i - 1]) return 'golden';
        if (s50[i] < s200[i] && s50[i - 1] >= s200[i - 1]) return 'death';
      }
    }
    return null;
  })();
  const yearAgo = c.at(-253) ?? c[0];
  const rets = c.slice(-253).map((x, i, a) => (i ? Math.log(x / a[i - 1]) : 0)).slice(1);
  const hi52 = quote.fiftyTwoWeekHigh ?? Math.max(...c.slice(-252));
  const lo52 = quote.fiftyTwoWeekLow ?? Math.min(...c.slice(-252));
  const t = {
    price, sma50: last(s50), sma200: last(s200), rsi: last(r), macdHist: last(m.hist), cross,
    return1y: price / yearAgo - 1, maxDrawdown3y: maxDrawdown(c.slice(-756)),
    annualVol: stdev(rets) * Math.sqrt(252), positionIn52w: (price - lo52) / (hi52 - lo52), hi52, lo52,
  };
  const bt = backtestDaily(daily.bars);

  // technical signals (same shape as the intraday ones)
  const sg = (name, value, bias, detail) => ({ name, value, bias, detail });
  const signals = [
    t.sma200 != null && sg('Price vs SMA 200', `${fmtNum(price)} vs ${fmtNum(t.sma200)}`, price > t.sma200 ? 1 : -1, 'Above the 200-day average is the classic long-term uptrend test.'),
    t.sma50 != null && sg('Price vs SMA 50', `${fmtNum(price)} vs ${fmtNum(t.sma50)}`, price > t.sma50 ? 1 : -1, 'Medium-term trend.'),
    t.sma200 != null && sg('SMA 50 vs SMA 200', `${fmtNum(t.sma50)} vs ${fmtNum(t.sma200)}`, t.sma50 > t.sma200 ? 1 : -1, cross === 'golden' ? 'Golden cross in the last ~90 sessions.' : cross === 'death' ? 'Death cross in the last ~90 sessions.' : 'No recent cross.'),
    t.rsi != null && sg('RSI 14 (daily)', fmtNum(t.rsi, 1), t.rsi > 72 ? -1 : t.rsi < 30 ? 1 : t.rsi > 55 ? 1 : t.rsi < 45 ? -1 : 0, t.rsi > 72 ? 'Overbought.' : t.rsi < 30 ? 'Oversold.' : 'Normal range; shows momentum direction.'),
    t.macdHist != null && sg('MACD histogram', fmtNum(t.macdHist), t.macdHist > 0 ? 1 : -1, 'Above zero means upward momentum.'),
    sg('1-year return', pct(t.return1y), t.return1y > 0.1 ? 1 : t.return1y < -0.1 ? -1 : 0, 'Price change over the last 252 sessions.'),
    sg('Position in 52-week range', pct(t.positionIn52w, 0), t.positionIn52w > 0.6 ? 1 : t.positionIn52w < 0.3 ? -1 : 0, `Range ${fmtNum(t.lo52)} to ${fmtNum(t.hi52)}.`),
    sg('Annual volatility', pct(t.annualVol, 0), t.annualVol > 0.45 ? -1 : 0, 'Higher volatility means a bumpier ride.'),
    sg('Worst drawdown (3y)', pct(t.maxDrawdown3y, 0), t.maxDrawdown3y < -0.45 ? -1 : 0, 'Deepest peak-to-trough fall.'),
  ].filter(Boolean);
  const techScore = signals.reduce((s, x) => s + x.bias, 0) / signals.length;
  const techSummary = { score: techScore, bias: techScore > 0.2 ? 'Bullish' : techScore < -0.2 ? 'Bearish' : 'Neutral' };

  // 1-year outlook: 10,000 simulated daily paths (252 trading days)
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  let forecast = null, prediction = null;
  try {
    const sim = runEnsemble({ bars: daily.bars.map((b) => ({ ...b, day: 0 })), lastPrice: price, steps: 252, runs: 10000, ignoreGaps: false, refs: { prevClose: price, open: price, dayHigh: price, dayLow: price } });
    const labels = Array.from({ length: 252 }, (_, k) => { const dt = new Date(Date.now() + ((k + 1) * 365 / 252) * 864e5); return `${dt.getDate()} ${MON[dt.getMonth()]} ${String(dt.getFullYear()).slice(2)}`; });
    forecast = { labels, ...sim };
    prediction = {
      median: sim.final.median, range50: [sim.final.p25, sim.final.p75], range90: [sim.final.p5, sim.final.p95], probabilities: sim.final,
      summary: `Across ${sim.runs.toLocaleString('en-IN')} simulated one-year paths built from this stock's own volatility, the median outcome is ${fmtNum(sim.final.median)} and 90% of paths end between ${fmtNum(sim.final.p5)} and ${fmtNum(sim.final.p95)}. ${(sim.final.probAboveLast * 100).toFixed(0)}% finish above today's price. This is a range of possibilities, not a forecast.`,
    };
  } catch (e) { console.warn('1-year simulation skipped:', e.message); }

  // ---------- rules -> pros / cons with evidence ----------
  const items = [];
  const add = (side, area, title, evidence) => items.push({ side, area, title, evidence });

  if (d.revenueCagr != null) {
    if (d.revenueCagr >= 0.1) add('pro', 'Growth', 'Revenue is compounding quickly', `Revenue CAGR ${pct(d.revenueCagr)} over ${yrs} yrs (${fmtBig(F.revenue, fcur)} to ${fmtBig(L.revenue, fcur)}).`);
    else if (d.revenueCagr < 0.03) add('con', 'Growth', 'Revenue growth is weak or negative', `Revenue CAGR ${pct(d.revenueCagr)} over ${yrs} yrs (${fmtBig(F.revenue, fcur)} to ${fmtBig(L.revenue, fcur)}).`);
  } else if (d.revenueGrowthTtm != null) {
    if (d.revenueGrowthTtm >= 0.1) add('pro', 'Growth', 'Recent revenue growth is healthy', `Latest revenue growth ${pct(d.revenueGrowthTtm)}.`);
    else if (d.revenueGrowthTtm < 0.02) add('con', 'Growth', 'Recent revenue growth is weak', `Latest revenue growth ${pct(d.revenueGrowthTtm)}.`);
  }
  if (d.netIncomeCagr != null) {
    if (d.netIncomeCagr >= 0.12) add('pro', 'Growth', 'Profits are growing faster than inflation by a wide margin', `Net profit CAGR ${pct(d.netIncomeCagr)} (${fmtBig(F.netIncome, fcur)} to ${fmtBig(L.netIncome, fcur)}).`);
    else if (d.netIncomeCagr < 0) add('con', 'Growth', 'Profits have shrunk over the period', `Net profit CAGR ${pct(d.netIncomeCagr)} (${fmtBig(F.netIncome, fcur)} to ${fmtBig(L.netIncome, fcur)}).`);
  }
  if (T.netIncome != null && T.netIncome < 0) add('con', 'Profitability', 'Company is loss-making', `Trailing 12-month net income ${fmtBig(T.netIncome, fcur)}.`);
  if (d.netMargin != null) {
    if (d.netMargin >= 0.12) add('pro', 'Profitability', 'Strong net profit margin', `Net margin ${pct(d.netMargin)}.`);
    else if (d.netMargin < 0.04 && !(T.netIncome < 0)) add('con', 'Profitability', 'Thin net profit margin', `Net margin ${pct(d.netMargin)}.`);
  }
  if (d.netMargin != null && d.netMarginFirst != null && yrs >= 2) {
    if (d.netMargin - d.netMarginFirst > 0.02) add('pro', 'Profitability', 'Margins are expanding', `Net margin moved from ${pct(d.netMarginFirst)} to ${pct(d.netMargin)}.`);
    else if (d.netMargin - d.netMarginFirst < -0.02) add('con', 'Profitability', 'Margins are compressing', `Net margin moved from ${pct(d.netMarginFirst)} to ${pct(d.netMargin)}.`);
  }
  if (d.roe != null) {
    if (d.roe >= 0.15) add('pro', 'Profitability', 'High return on equity', `ROE ${pct(d.roe)} (rule of thumb: 15% or more is strong).`);
    else if (d.roe < 0.08) add('con', 'Profitability', 'Low return on equity', `ROE ${pct(d.roe)} (rule of thumb: below 8% is weak).`);
  }
  if (d.debtToEquity != null) {
    if (d.debtToEquity <= 0.5) add('pro', 'Balance sheet', 'Low leverage', `Debt/Equity ${fmtNum(d.debtToEquity)}.`);
    else if (d.debtToEquity > 1.5) add('con', 'Balance sheet', 'High leverage', `Debt/Equity ${fmtNum(d.debtToEquity)} (banks and NBFCs naturally run higher; compare within sector).`);
  }
  if (d.interestCoverage != null) {
    if (d.interestCoverage >= 5) add('pro', 'Balance sheet', 'Comfortably covers interest payments', `Operating income / interest = ${fmtNum(d.interestCoverage, 1)}x.`);
    else if (d.interestCoverage < 2) add('con', 'Balance sheet', 'Thin interest cover', `Operating income / interest = ${fmtNum(d.interestCoverage, 1)}x.`);
  }
  if (d.currentRatio != null) {
    if (d.currentRatio >= 1.5) add('pro', 'Balance sheet', 'Good short-term liquidity', `Current ratio ${fmtNum(d.currentRatio)}.`);
    else if (d.currentRatio < 1) add('con', 'Balance sheet', 'Short-term liabilities exceed short-term assets', `Current ratio ${fmtNum(d.currentRatio)}.`);
  }
  if (d.ocfToNetIncome != null) {
    if (d.ocfToNetIncome >= 0.9) add('pro', 'Cash flow', 'Profits are backed by real cash', `Operating cash flow / net income = ${fmtNum(d.ocfToNetIncome)}x (${fmtBig(T.operatingCashFlow, fcur)} vs ${fmtBig(T.netIncome, fcur)}).`);
    else if (d.ocfToNetIncome < 0.6) add('con', 'Cash flow', 'Profits are not converting to cash', `Operating cash flow / net income = ${fmtNum(d.ocfToNetIncome)}x (${fmtBig(T.operatingCashFlow, fcur)} vs ${fmtBig(T.netIncome, fcur)}).`);
  }
  if (d.fcfYearsKnown >= 3) {
    if (d.fcfPositiveYears === d.fcfYearsKnown) add('pro', 'Cash flow', 'Free cash flow positive every year', `${d.fcfPositiveYears} of ${d.fcfYearsKnown} years positive; latest ${fmtBig(L.freeCashFlow, fcur)}.`);
    else if (d.fcfPositiveYears <= d.fcfYearsKnown / 2) add('con', 'Cash flow', 'Free cash flow is often negative', `Only ${d.fcfPositiveYears} of ${d.fcfYearsKnown} years positive; latest ${fmtBig(L.freeCashFlow, fcur)}.`);
  }
  if (d.otherIncomeShare != null && Math.abs(d.otherIncomeShare) >= 0.2) {
    add(d.otherIncomeShare > 0 ? 'con' : 'pro', 'Earnings quality', d.otherIncomeShare > 0 ? 'A large part of pre-tax profit is "other income"' : 'Other items are a net drag, core profit is higher than reported',
      `Other income/expense ${fmtBig(T.otherIncome, fcur)} = ${pct(d.otherIncomeShare, 0)} of pre-tax income ${fmtBig(T.pretaxIncome, fcur)}.`);
  } else if (d.otherIncomeShare != null) {
    add('pro', 'Earnings quality', 'Profit comes from the core business', `Other income is only ${pct(Math.abs(d.otherIncomeShare), 0)} of pre-tax income.`);
  }
  if (d.pe != null) {
    if (d.pe > 0 && d.pe < 18) add('pro', 'Valuation', 'Reasonable earnings multiple', `Trailing P/E ${fmtNum(d.pe, 1)}.`);
    else if (d.pe > 45) add('con', 'Valuation', 'Expensive on earnings', `Trailing P/E ${fmtNum(d.pe, 1)} (growth must stay very high to justify it).`);
  }
  if (d.peg != null && d.peg > 0) {
    if (d.peg < 1) add('pro', 'Valuation', 'Price is low relative to growth', `PEG ratio ${fmtNum(d.peg)}.`);
    else if (d.peg > 2.5) add('con', 'Valuation', 'Price is high relative to growth', `PEG ratio ${fmtNum(d.peg)}.`);
  }
  if (d.dividendYield != null && d.dividendYield >= 0.02) add('pro', 'Valuation', 'Pays a meaningful dividend', `Dividend yield ${pct(d.dividendYield)}.`);
  if (d.targetMean != null && price) {
    const up = d.targetMean / price - 1;
    if (up >= 0.15) add('pro', 'Valuation', 'Analysts see upside', `Mean target ${fmtNum(d.targetMean)} vs price ${fmtNum(price)} (${pct(up, 0)}), ${d.analysts ?? '?'} analysts.`);
    else if (up <= -0.05) add('con', 'Valuation', 'Price is above analyst targets', `Mean target ${fmtNum(d.targetMean)} vs price ${fmtNum(price)} (${pct(up, 0)}), ${d.analysts ?? '?'} analysts.`);
  }
  // technicals
  if (t.sma200 != null) {
    if (price > t.sma200 && t.sma50 > t.sma200) add('pro', 'Technical', 'Long-term uptrend intact', `Price ${fmtNum(price)} > SMA50 ${fmtNum(t.sma50)} > SMA200 ${fmtNum(t.sma200)}.`);
    else if (price < t.sma200) add('con', 'Technical', 'Trading below the 200-day average', `Price ${fmtNum(price)} < SMA200 ${fmtNum(t.sma200)}.`);
  }
  if (cross === 'golden') add('pro', 'Technical', 'Recent golden cross', 'SMA50 crossed above SMA200 within the last ~90 sessions.');
  if (cross === 'death') add('con', 'Technical', 'Recent death cross', 'SMA50 crossed below SMA200 within the last ~90 sessions.');
  if (t.rsi != null) {
    if (t.rsi > 72) add('con', 'Technical', 'Overbought on daily RSI', `RSI(14) ${fmtNum(t.rsi, 1)}.`);
    else if (t.rsi < 30) add('pro', 'Technical', 'Oversold on daily RSI (possible entry zone)', `RSI(14) ${fmtNum(t.rsi, 1)}.`);
  }
  if (t.return1y >= 0.15) add('pro', 'Technical', 'Strong 1-year price momentum', `1-year return ${pct(t.return1y)}.`);
  else if (t.return1y <= -0.15) add('con', 'Technical', 'Weak 1-year price momentum', `1-year return ${pct(t.return1y)}.`);
  if (t.maxDrawdown3y < -0.45) add('con', 'Technical', 'History of deep drawdowns', `Worst peak-to-trough fall over ~3 yrs: ${pct(t.maxDrawdown3y, 0)}.`);
  if (t.annualVol > 0.45) add('con', 'Technical', 'Highly volatile stock', `Annualised volatility ${pct(t.annualVol, 0)}.`);
  if (t.positionIn52w > 0.95) add('con', 'Technical', 'At the top of its 52-week range', `Price is ${pct(t.positionIn52w, 0)} of the way from 52w low to high.`);

  const score = (sideFilter) => {
    const pool = items.filter(sideFilter);
    const pros = pool.filter((x) => x.side === 'pro').length;
    return pool.length ? pros / pool.length : null;
  };
  const overall = score(() => true), fundS = score((x) => x.area !== 'Technical'), techS = score((x) => x.area === 'Technical');
  const lab = (s) => (s == null ? 'Not enough data' : s >= 0.65 ? 'Leans favourable' : s >= 0.45 ? 'Mixed picture' : 'Leans unfavourable');
  const label = lab(overall);

  const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);
  const chart = daily.bars.map((b, i) => ({ t: b.t, o: r2(b.o), h: r2(b.h), l: r2(b.l), c: r2(b.c), v: b.v, sma50: r2(s50[i]), sma200: r2(s200[i]) }));

  return {
    symbol, name: quote.longName || quote.shortName || symbol, sector: ap.sector, industry: ap.industry, currency, financialCurrency: fcur,
    basis: { income: ttmPick.label, incomeAsOf: toIso(ttmPick.date), balance: balPick.label, balanceAsOf: toIso(balPick.date) }, exchange: quote.fullExchangeName,
    price, change: quote.regularMarketChangePercent, marketCap: quote.marketCap,
    verdict: { label, score: overall, fundamentalScore: fundS, fundamentalLabel: lab(fundS), technicalScore: techS, pros: items.filter((x) => x.side === 'pro').length, cons: items.filter((x) => x.side === 'con').length },
    pros: items.filter((x) => x.side === 'pro'), cons: items.filter((x) => x.side === 'con'),
    metrics: d, technical: t, backtest: bt,
    annual: annual.map((r) => ({ ...r, year: new Date(r.date).getUTCFullYear() })),
    statementsAvailable: annual.length > 0,
    chart, signals, techSummary, forecast, prediction,
    source: quote._source ?? 'yahoo', quoteTime: toIso(quote.regularMarketTime), dataDelayMin: quote.exchangeDataDelayedBy ?? null, marketState: quote.marketState,
    asOf: new Date().toISOString(),
    disclaimer: 'Educational analysis built from public data and simple rules; sector differences are not adjusted. It is not investment advice. Please verify numbers with the company filings and consult a SEBI-registered advisor before investing.',
  };
}
