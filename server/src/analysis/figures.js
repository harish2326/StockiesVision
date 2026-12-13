import { getQuote, getFundamentals } from '../services/market.js';
import { toIso } from '../util/format.js';

const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const FLOW = ['revenue', 'grossProfit', 'operatingIncome', 'otherIncome', 'pretaxIncome', 'netIncome', 'ebitda', 'eps', 'operatingCashFlow', 'investingCashFlow', 'financingCashFlow', 'freeCashFlow', 'capex', 'interestExpense'];
const DAY = 864e5;

/** Trailing-twelve-month income and cash-flow figures: provider TTM row, else the sum of the last 4 quarters, else the last fiscal year. */
export function pickTtm({ trailing = [], quarterly = [], annual = [] }) {
  const t = trailing.at(-1);
  if (t && (t.revenue != null || t.netIncome != null)) return { row: t, date: t.date, label: 'Trailing 12 months' };
  const q = quarterly.slice(-4);
  if (q.length === 4 && q[3].date - q[0].date < 300 * DAY) {
    const row = {};
    for (const k of FLOW) row[k] = q.every((r) => r[k] != null) ? q.reduce((s, r) => s + r[k], 0) : null;
    return { row, date: q[3].date, label: 'Trailing 12 months (sum of 4 quarters)' };
  }
  const a = annual.at(-1);
  return a ? { row: a, date: a.date, label: 'Last fiscal year' } : { row: {}, date: null, label: 'Not available' };
}

export function pickBalance({ quarterly = [], annual = [] }) {
  const q = quarterly.at(-1), a = annual.at(-1);
  const hasBs = (r) => r && (r.totalAssets != null || r.equity != null);
  if (hasBs(q)) return { row: q, date: q.date, label: 'Latest quarter' };
  if (hasBs(a)) return { row: a, date: a.date, label: 'Last fiscal year' };
  return { row: {}, date: null, label: 'Not available' };
}

const within = (a, b, tol) => a != null && b != null && b !== 0 && Math.abs(a / b - 1) <= tol;
const chk = (name, status, detail) => ({ name, status, detail });

/** Everything that depends on the live price is recomputed here on every call. */
export async function getFigures(symbol) {
  const [quote, fund] = await Promise.all([getQuote(symbol), getFundamentals(symbol)]);
  const sd = fund.summary.summaryDetail || {}, ks = fund.summary.defaultKeyStatistics || {};
  const price = num(quote.regularMarketPrice);
  const ttm = pickTtm(fund), bal = pickBalance(fund);
  const T = ttm.row, B = bal.row;

  const priceCur = quote.currency, finCur = quote.financialCurrency || priceCur;
  const sameCur = !priceCur || !finCur || priceCur === finCur;

  const epsTtm = num(quote.epsTrailingTwelveMonths) ?? num(ks.trailingEps) ?? num(T.eps);
  const epsFwd = num(quote.epsForward) ?? num(ks.forwardEps);
  const bookValue = num(quote.bookValue) ?? num(ks.bookValue);
  const shares = num(quote.sharesOutstanding) ?? num(ks.sharesOutstanding);
  const marketCap = price != null && shares ? price * shares : num(quote.marketCap);
  const divRate = num(quote.trailingAnnualDividendRate) ?? num(sd.dividendRate);

  const pe = price != null && epsTtm > 0 ? price / epsTtm : null;
  const ev = marketCap != null && sameCur ? marketCap + (B.totalDebt ?? 0) - (B.cash ?? 0) : null;
  const valuation = {
    marketCap, pe, peNote: epsTtm != null && epsTtm <= 0 ? 'Negative earnings, P/E not meaningful' : null,
    forwardPe: price != null && epsFwd > 0 ? price / epsFwd : null,
    pb: price != null && bookValue > 0 ? price / bookValue : null,
    ps: sameCur && marketCap != null && T.revenue > 0 ? marketCap / T.revenue : null,
    evEbitda: ev != null && T.ebitda > 0 ? ev / T.ebitda : null,
    eps: epsTtm, epsForward: epsFwd, bookValue,
    earningsYield: price != null && epsTtm != null ? epsTtm / price : null,
    dividendYield: divRate != null && price ? divRate / price : num(sd.dividendYield), dividendRate: divRate,
    beta: num(sd.beta) ?? num(ks.beta),
    week52High: num(quote.fiftyTwoWeekHigh), week52Low: num(quote.fiftyTwoWeekLow),
    week52Pos: price != null && quote.fiftyTwoWeekHigh > quote.fiftyTwoWeekLow ? (price - quote.fiftyTwoWeekLow) / (quote.fiftyTwoWeekHigh - quote.fiftyTwoWeekLow) : null,
  };

  const income = { period: ttm.label, asOf: toIso(ttm.date), revenue: T.revenue ?? null, grossProfit: T.grossProfit ?? null, operatingIncome: T.operatingIncome ?? null,
    otherIncome: T.otherIncome ?? null, pretaxIncome: T.pretaxIncome ?? null, netIncome: T.netIncome ?? null, ebitda: T.ebitda ?? null,
    netMargin: T.revenue > 0 && T.netIncome != null ? T.netIncome / T.revenue : null };
  const balance = { period: bal.label, asOf: toIso(bal.date), totalAssets: B.totalAssets ?? null, totalLiabilities: B.totalLiabilities ?? null, equity: B.equity ?? null,
    totalDebt: B.totalDebt ?? null, cash: B.cash ?? null, netDebt: B.totalDebt != null && B.cash != null ? B.totalDebt - B.cash : null,
    currentRatio: B.currentLiabilities > 0 && B.currentAssets != null ? B.currentAssets / B.currentLiabilities : null,
    debtToEquity: B.equity > 0 && B.totalDebt != null ? B.totalDebt / B.equity : null };
  const cashflow = { period: ttm.label, asOf: toIso(ttm.date), operatingCashFlow: T.operatingCashFlow ?? null, investingCashFlow: T.investingCashFlow ?? null,
    financingCashFlow: T.financingCashFlow ?? null, freeCashFlow: T.freeCashFlow ?? null, capex: T.capex ?? null };
  const isFund = ['ETF', 'MUTUALFUND'].includes(quote.quoteType);
  const fundInfo = { isFund, aum: num(sd.totalAssets), nav: num(sd.navPrice), yield: num(sd.yield) };

  // ---------- data-quality checks ----------
  const checks = [];
  const qt = quote.regularMarketTime ? new Date(quote.regularMarketTime).getTime() : null;
  const ageMin = qt ? (Date.now() - qt) / 60000 : null;
  if (quote.marketState === 'REGULAR' && ageMin != null) {
    checks.push(ageMin <= 10 ? chk('Quote freshness', 'ok', `Last trade ${Math.round(ageMin)} min ago while the market is open.`) : chk('Quote freshness', 'warn', `Last trade was ${Math.round(ageMin)} min ago while the market is open; the symbol may be illiquid or the feed delayed.`));
  } else checks.push(chk('Quote freshness', 'info', `Market ${String(quote.marketState ?? 'closed').toLowerCase()}; showing the last traded price.`));
  if (quote._source === 'angel') {
    checks.push(chk('Price source', 'ok', 'Angel One SmartAPI: exchange real-time feed.'));
    const yp = num(quote._yahooPrice);
    if (yp != null && price != null) {
      const d = Math.abs(price / yp - 1);
      checks.push(d <= 0.005 ? chk('Second-source check', 'ok', `Angel One ${price.toFixed(2)} and Yahoo ${yp.toFixed(2)} agree within 0.5%.`)
        : chk('Second-source check', quote.marketState === 'REGULAR' ? 'info' : 'warn', `Angel One ${price.toFixed(2)} vs Yahoo ${yp.toFixed(2)} (${(d * 100).toFixed(2)}% apart). Yahoo is usually the one that lags, so Angel One's figure is the one displayed.`));
    }
  } else checks.push(chk('Price source', 'info', 'Yahoo Finance free feed (may be delayed). Add Angel One keys in server/.env for exchange real-time NSE prices.'));
  if (quote.exchangeDataDelayedBy > 0) checks.push(chk('Exchange delay', 'warn', `This exchange's data is delayed by about ${quote.exchangeDataDelayedBy} minutes.`));

  const qPe = num(quote.trailingPE) ?? num(sd.trailingPE);
  if (pe != null && qPe != null) checks.push(within(pe, qPe, 0.05) ? chk('P/E cross-check', 'ok', `Live P/E ${pe.toFixed(2)} matches the provider's ${qPe.toFixed(2)} within 5%.`) : chk('P/E cross-check', 'warn', `Live P/E ${pe.toFixed(2)} differs from the provider's ${qPe.toFixed(2)}; the earnings basis (standalone vs consolidated, or a refreshed quarter) may differ.`));
  if (shares && num(quote.marketCap) && price != null) checks.push(within(marketCap, quote.marketCap, 0.03) ? chk('Market cap cross-check', 'ok', 'Price x shares agrees with the provider market cap within 3%.') : chk('Market cap cross-check', 'warn', 'Price x shares differs from the provider market cap by more than 3% (share count or multiple share classes).'));
  if (!sameCur) checks.push(chk('Currency', 'warn', `Prices are in ${priceCur} but financials are reported in ${finCur}. Ratios that mix the two (P/S, EV/EBITDA) are hidden.`));

  const newest = bal.date ?? ttm.date;
  if (newest) {
    const age = Math.round((Date.now() - newest) / DAY);
    checks.push(age <= 150 ? chk('Financials recency', 'ok', `Latest reported period ended ${new Date(newest).toISOString().slice(0, 10)} (${age} days ago).`) : chk('Financials recency', 'warn', `Latest reported period ended ${age} days ago. A newer filing may exist that the provider has not loaded yet.`));
  } else checks.push(chk('Financials recency', 'warn', 'No statement data returned for this symbol.'));
  if (B.totalAssets != null && B.totalLiabilities != null && B.equityGross != null) {
    checks.push(within(B.totalLiabilities + B.equityGross, B.totalAssets, 0.03) ? chk('Balance sheet balances', 'ok', 'Assets equal liabilities plus equity within 3%.') : chk('Balance sheet balances', 'warn', 'Assets do not equal liabilities plus equity within 3%; the data may be incomplete.'));
  }

  return {
    symbol, currency: priceCur, financialCurrency: finCur, price, quoteTime: toIso(quote.regularMarketTime), marketState: quote.marketState,
    dataDelayMin: quote.exchangeDataDelayedBy ?? null, asOf: new Date().toISOString(),
    valuation, income, balance, cashflow, fund: fundInfo, checks,
  };
}
