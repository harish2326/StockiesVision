import YahooFinance from 'yahoo-finance2';
import { cached } from '../util/cache.js';
import * as angel from './angel.js';

// Works with both yahoo-finance2 v2 (ready-made instance) and v3 (class you instantiate).
const yf = typeof YahooFinance === 'function' ? new YahooFinance({ suppressNotices: ['yahooSurvey'] }) : YahooFinance;
const OPTS = { validateResult: false };
const DAY = 864e5;

const cleanBars = (q = []) =>
  q
    .filter((b) => b && b.close != null && b.open != null && b.high != null && b.low != null)
    .map((b) => ({ t: new Date(b.date).getTime(), o: b.open, h: b.high, l: b.low, c: b.close, v: b.volume || 0 }));

const warned = new Map();
function warnOnce(key, msg) {
  if (Date.now() - (warned.get(key) ?? 0) > 60000) { warned.set(key, Date.now()); console.warn(msg); }
}

// Yahoo's crumb-based calls (quote, quoteSummary) get blocked on cloud IPs.
// After a crumb/429 failure, pause them for 10 minutes so we stop hammering Yahoo.
let crumbBlockedUntil = 0;
const crumbBlocked = () => Date.now() < crumbBlockedUntil;
const noteCrumbError = (e) => {
  if (/crumb|429|too many/i.test(e?.message || '')) crumbBlockedUntil = Date.now() + 10 * 60 * 1000;
};

export async function searchCompanies(q) {
  const res = await yf.search(q, { quotesCount: 10, newsCount: 0 }, OPTS);
  return (res.quotes || [])
    .filter((x) => x.symbol && (x.quoteType === 'EQUITY' || x.quoteType === 'ETF'))
    .map((x) => ({ symbol: x.symbol, name: x.longname || x.shortname || x.symbol, exchange: x.exchDisp || x.exchange || '' }));
}

const toMs = (v) => (v instanceof Date ? v.getTime() : typeof v === 'number' ? (v < 1e12 ? v * 1000 : v) : null);

// Fallback quote built from the chart endpoint, which does not need a crumb.
async function quoteFromChart(symbol) {
  const r = await yf.chart(symbol, { period1: new Date(Date.now() - 10 * DAY), interval: '1d' }, OPTS);
  const m = r.meta || {};
  const bars = cleanBars(r.quotes);
  const last = bars[bars.length - 1];
  const prev = bars[bars.length - 2];
  const price = m.regularMarketPrice ?? last?.c ?? null;
  const prevClose = prev?.c ?? m.previousClose ?? null;
  const reg = m.currentTradingPeriod?.regular;
  const rs = reg ? toMs(reg.start) : null, re = reg ? toMs(reg.end) : null;
  const marketState = rs && re ? (Date.now() >= rs && Date.now() <= re ? 'REGULAR' : 'CLOSED') : undefined;
  return {
    symbol: m.symbol || symbol,
    shortName: m.shortName,
    longName: m.longName,
    currency: m.currency,
    fullExchangeName: m.fullExchangeName || m.exchangeName,
    marketState,
    regularMarketTime: m.regularMarketTime ?? null,
    regularMarketPrice: price,
    regularMarketPreviousClose: prevClose,
    regularMarketOpen: last?.o ?? null,
    regularMarketDayHigh: m.regularMarketDayHigh ?? last?.h ?? null,
    regularMarketDayLow: m.regularMarketDayLow ?? last?.l ?? null,
    regularMarketVolume: m.regularMarketVolume ?? last?.v ?? null,
    regularMarketChange: price != null && prevClose != null ? price - prevClose : null,
    regularMarketChangePercent: price != null && prevClose ? ((price - prevClose) / prevClose) * 100 : null,
    fiftyTwoWeekHigh: m.fiftyTwoWeekHigh ?? null,
    fiftyTwoWeekLow: m.fiftyTwoWeekLow ?? null,
    _source: 'yahoo-chart',
  };
}

// 5-second cache: fresh enough for a 20-second refresh, kind to the free feed when several panels ask at once.
export const getQuote = (symbol) =>
  cached(`q:${symbol}`, 5000, async () => {
    // Yahoo supplies the ratios and share data; Angel One (when configured) overrides the live price fields for NSE stocks.
    const [y, a] = await Promise.allSettled([
      crumbBlocked() ? Promise.reject(new Error('Yahoo quote paused (rate-limited)')) : yf.quote(symbol, {}, OPTS),
      angel.supports(symbol) ? angel.quote(symbol) : Promise.resolve(null),
    ]);
    if (y.status === 'rejected') { noteCrumbError(y.reason); warnOnce('yahoo-quote', `Yahoo quote failed: ${y.reason?.message}`); }
    if (a.status === 'rejected') warnOnce('angel-quote', `Angel One quote failed, using Yahoo: ${a.reason?.message}`);
    const ang = a.status === 'fulfilled' ? a.value : null;
    const base = y.status === 'fulfilled' ? y.value : ang ? {} : await quoteFromChart(symbol);
    return ang ? { ...base, ...ang, _yahooPrice: base.regularMarketPrice ?? null } : { ...base, _source: base._source || 'yahoo' };
  });

export async function getDaily(symbol, years = 5) {
  const r = await yf.chart(symbol, { period1: new Date(Date.now() - years * 365 * DAY), interval: '1d' }, OPTS);
  return { meta: r.meta, bars: cleanBars(r.quotes) };
}

export async function getIntraday(symbol, interval = '5m', days = 8) {
  if (interval === '5m' && angel.supports(symbol)) {
    try {
      const r = await angel.candles(symbol, 'FIVE_MINUTE', days);
      if (r.bars.length >= 60) return { ...r, source: 'angel' };
    } catch (e) { warnOnce('angel-candles', `Angel One candles failed, using Yahoo: ${e.message}`); }
  }
  const r = await yf.chart(symbol, { period1: new Date(Date.now() - days * DAY), interval }, OPTS);
  return { meta: r.meta, bars: cleanBars(r.quotes), source: 'yahoo' };
}

// Field-name candidates, because Yahoo's statement keys differ between companies.
const FIELDS = {
  revenue: ['totalRevenue', 'operatingRevenue'],
  grossProfit: ['grossProfit'],
  operatingIncome: ['operatingIncome', 'totalOperatingIncomeAsReported'],
  otherIncome: ['otherIncomeExpense', 'totalOtherIncomeExpenseNet', 'otherNonOperatingIncomeExpenses', 'nonOperatingIncomeExpense'],
  interestExpense: ['interestExpense', 'interestExpenseNonOperating'],
  pretaxIncome: ['pretaxIncome'],
  netIncome: ['netIncome', 'netIncomeCommonStockholders'],
  eps: ['dilutedEPS', 'basicEPS'],
  ebitda: ['EBITDA', 'ebitda', 'normalizedEBITDA'],
  totalAssets: ['totalAssets'],
  totalLiabilities: ['totalLiabilitiesNetMinorityInterest', 'totalLiabilities'],
  equity: ['stockholdersEquity', 'commonStockEquity', 'totalEquityGrossMinorityInterest'],
  equityGross: ['totalEquityGrossMinorityInterest'],
  totalDebt: ['totalDebt'],
  cash: ['cashAndCashEquivalents', 'cashCashEquivalentsAndShortTermInvestments'],
  currentAssets: ['currentAssets'],
  currentLiabilities: ['currentLiabilities'],
  operatingCashFlow: ['operatingCashFlow', 'cashFlowFromContinuingOperatingActivities'],
  investingCashFlow: ['investingCashFlow', 'cashFlowFromContinuingInvestingActivities'],
  financingCashFlow: ['financingCashFlow', 'cashFlowFromContinuingFinancingActivities'],
  capex: ['capitalExpenditure'],
  freeCashFlow: ['freeCashFlow'],
  shares: ['ordinarySharesNumber', 'shareIssued'], // used to rebuild market cap / EPS / book value when Yahoo's quote is blocked
};

const cap = (w) => w[0].toUpperCase() + w.slice(1);
// Yahoo sometimes prefixes keys with the period type (annualTotalRevenue / trailingTotalRevenue); accept both.
const readField = (row, name) => {
  for (const k of [name, `annual${cap(name)}`, `trailing${cap(name)}`, `quarterly${cap(name)}`]) {
    if (typeof row[k] === 'number' && Number.isFinite(row[k])) return row[k];
  }
  return null;
};

function normaliseRow(row) {
  const out = { date: new Date(row.date).getTime() };
  for (const [key, names] of Object.entries(FIELDS)) {
    let v = null;
    for (const n of names) { v = readField(row, n); if (v != null) break; }
    out[key] = v;
  }
  if (out.freeCashFlow == null && out.operatingCashFlow != null && out.capex != null) out.freeCashFlow = out.operatingCashFlow + out.capex; // capex is negative
  return out;
}

async function series(symbol, type, years) {
  try {
    const ts = await yf.fundamentalsTimeSeries(symbol, { period1: new Date(Date.now() - years * 365 * DAY), type, module: 'all' }, OPTS);
    return (ts || []).map(normaliseRow).filter((r) => Number.isFinite(r.date)).sort((a, b) => a.date - b.date);
  } catch (e) {
    console.warn(`fundamentalsTimeSeries(${type}) failed:`, e.message);
    return [];
  }
}

// ---------- rebuild what Yahoo's blocked quoteSummary would have given us ----------
const latestOf = (rows, key) => { for (let i = rows.length - 1; i >= 0; i--) if (rows[i][key] != null) return rows[i][key]; return null; };
const sumLast = (rows, key, n) => { const r = rows.slice(-n); return r.length === n && r.every((x) => x[key] != null) ? r.reduce((s, x) => s + x[key], 0) : null; };

// Trailing-12-month dividend per share, from the dividend events in the chart feed (no crumb needed).
async function trailingDividend(symbol) {
  try {
    const r = await yf.chart(symbol, { period1: new Date(Date.now() - 365 * DAY), interval: '1d', events: 'div' }, OPTS);
    const divs = r.events?.dividends || [];
    return divs.reduce((s, x) => s + (x.amount || 0), 0);
  } catch { return null; }
}

// Beta against the Nifty 50 using ~2 years of daily log returns. Indian symbols only.
async function computeBeta(symbol) {
  if (!/\.(NS|BO)$/i.test(symbol)) return null;
  try {
    const from = new Date(Date.now() - 2 * 365 * DAY);
    const [s, i] = await Promise.all([
      yf.chart(symbol, { period1: from, interval: '1d' }, OPTS).then((r) => cleanBars(r.quotes)),
      yf.chart('^NSEI', { period1: from, interval: '1d' }, OPTS).then((r) => cleanBars(r.quotes)),
    ]);
    const key = (t) => new Date(t).toISOString().slice(0, 10);
    const idx = new Map(i.map((b) => [key(b.t), b.c]));
    const xs = [], ys = [];
    let ps = null, pi = null;
    for (const b of s) {
      const ic = idx.get(key(b.t));
      if (ic == null) continue;
      if (ps != null) { xs.push(Math.log(ic / pi)); ys.push(Math.log(b.c / ps)); }
      ps = b.c; pi = ic;
    }
    if (xs.length < 100) return null;
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
    let cov = 0, vr = 0;
    for (let k = 0; k < xs.length; k++) { cov += (xs[k] - mx) * (ys[k] - my); vr += (xs[k] - mx) ** 2; }
    return vr > 0 ? cov / vr : null;
  } catch { return null; }
}

/** Annual + quarterly + trailing-twelve-month statements and the summary ratios, cached for 30 minutes. */
export const getFundamentals = (symbol) =>
  cached(`fund:${symbol}`, 30 * 60 * 1000, async () => {
    const modules = ['price', 'summaryDetail', 'defaultKeyStatistics', 'financialData', 'assetProfile'];
    const [summary, annual, quarterly, trailing] = await Promise.all([
      crumbBlocked()
        ? Promise.resolve({})
        : yf.quoteSummary(symbol, { modules }, OPTS).catch((e) => { noteCrumbError(e); warnOnce('yahoo-summary', `quoteSummary failed: ${e.message}`); return {}; }),
      series(symbol, 'annual', 6),
      series(symbol, 'quarterly', 2),
      series(symbol, 'trailing', 2),
    ]);

    // Fill gaps only: if Yahoo did answer, its own numbers win.
    const sd = (summary.summaryDetail ||= {});
    const ks = (summary.defaultKeyStatistics ||= {});
    const shares = latestOf(quarterly, 'shares') ?? latestOf(annual, 'shares');
    const netTtm = trailing.at(-1)?.netIncome ?? sumLast(quarterly, 'netIncome', 4) ?? annual.at(-1)?.netIncome ?? null;
    const equity = latestOf(quarterly, 'equity') ?? latestOf(annual, 'equity');
    if (ks.sharesOutstanding == null && shares) ks.sharesOutstanding = shares;
    if (ks.trailingEps == null && shares && netTtm != null) ks.trailingEps = netTtm / shares;
    if (ks.bookValue == null && shares && equity != null) ks.bookValue = equity / shares;
    if (sd.dividendRate == null || sd.beta == null) {
      const [dr, beta] = await Promise.all([sd.dividendRate == null ? trailingDividend(symbol) : null, sd.beta == null ? computeBeta(symbol) : null]);
      if (sd.dividendRate == null && dr != null) sd.dividendRate = dr;
      if (sd.beta == null && beta != null) sd.beta = beta;
    }

    return { summary, annual: annual.slice(-5), quarterly: quarterly.slice(-6), trailing: trailing.slice(-2) };
  });