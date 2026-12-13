import { useCallback, useEffect, useRef, useState } from 'react';
import { getFigures } from '../api.js';
import { Card } from './ui.jsx';
import { fmt, pct, big, mon, clockTime } from '../format.js';

const REFRESH_SECONDS = 20;
const x = (n) => (n == null ? 'n/a' : `${fmt(n)}x`);

function Tile({ label, value, live, dir, hint }) {
  return (
    <div className={`fig ${dir ? `flash-${dir}` : ''}`} title={hint || undefined}>
      <span>{label}{live && <em>LIVE</em>}</span>
      <b>{value}</b>
    </div>
  );
}

function Group({ title, note, children }) {
  return (
    <div className="fig-group">
      <h4>{title}{note && <small>{note}</small>}</h4>
      <div className="figs">{children}</div>
    </div>
  );
}

export function Panel({ f, err, flash = {}, extraChecks = [] }) {
  const [showChecks, setShowChecks] = useState(false);
  const v = f.valuation, i = f.income, b = f.balance, c = f.cashflow, cur = f.currency, fc = f.financialCurrency;
  const checks = [...f.checks, ...extraChecks];
  const warn = checks.filter((k) => k.status === 'warn').length, ok = checks.filter((k) => k.status === 'ok').length;
  const T = (id, label, value, o = {}) => <Tile key={id + (flash[id] ? f.asOf : '')} label={label} value={value} live={o.live} dir={flash[id]} hint={o.hint} />;

  return (
    <Card
      title="Key figures"
      sub="Values marked LIVE are recomputed from the current price every 20 seconds. Income, assets and cash flow come from company filings and change only when a new report is published, so each shows its period."
      actions={
        <>
          <span className="sub">Updated {clockTime(f.asOf)}</span>
          <button type="button" className={`ghost-btn ${warn ? 'warn-btn' : ''}`} onClick={() => setShowChecks((s) => !s)} aria-expanded={showChecks}>
            Data checks: {ok} passed{warn ? `, ${warn} to review` : ''}
          </button>
        </>
      }
    >
      {err && <div className="notice">Showing the last values. The latest refresh failed: {err}</div>}
      {showChecks && (
        <ul className="checks">
          {checks.map((k, idx) => (
            <li key={idx} className={k.status}><i /><div><b>{k.name}</b><span>{k.detail}</span></div></li>
          ))}
        </ul>
      )}

      <Group title="Valuation" note={`price ${fmt(f.price)} ${cur ?? ''}`}>
        {T('marketCap', 'Market cap', big(v.marketCap, cur), { live: true })}
        {T('pe', 'P/E (trailing)', v.pe == null ? (v.peNote ? 'Not meaningful' : 'n/a') : fmt(v.pe), { live: true, hint: v.peNote })}
        {T('forwardPe', 'Forward P/E', x(v.forwardPe).replace('x', ''), { live: true })}
        {T('pb', 'P/B', x(v.pb).replace('x', ''), { live: true })}
        {T('ps', 'Price / Sales', x(v.ps).replace('x', ''), { live: true })}
        {T('evEbitda', 'EV / EBITDA', x(v.evEbitda).replace('x', ''), { live: true })}
        {T('eps', 'EPS (trailing)', fmt(v.eps))}
        {T('dividendYield', 'Dividend yield', pct(v.dividendYield), { live: true })}
        {T('earningsYield', 'Earnings yield', pct(v.earningsYield), { live: true })}
        {T('week52Pos', 'Position in 52-week range', pct(v.week52Pos, 0), { live: true })}
      </Group>

      <Group title="Income" note={`${i.period}, to ${mon(i.asOf)}`}>
        {T('rev', 'Revenue', big(i.revenue, fc))}{T('gp', 'Gross profit', big(i.grossProfit, fc))}{T('oi', 'Operating income', big(i.operatingIncome, fc))}
        {T('oth', 'Other income / expense', big(i.otherIncome, fc))}{T('pti', 'Pre-tax income', big(i.pretaxIncome, fc))}{T('ni', 'Net income', big(i.netIncome, fc))}
        {T('ebitda', 'EBITDA', big(i.ebitda, fc))}{T('nm', 'Net margin', pct(i.netMargin))}
      </Group>

      <Group title="Assets and balance sheet" note={`${b.period}, ended ${mon(b.asOf)}`}>
        {T('ta', 'Total assets', big(b.totalAssets, fc))}{T('tl', 'Total liabilities', big(b.totalLiabilities, fc))}{T('eq', 'Shareholder equity', big(b.equity, fc))}
        {T('td', 'Total debt', big(b.totalDebt, fc))}{T('cash', 'Cash', big(b.cash, fc))}{T('nd', 'Net debt', big(b.netDebt, fc))}
        {T('cr', 'Current ratio', fmt(b.currentRatio))}{T('de', 'Debt / Equity', fmt(b.debtToEquity))}
      </Group>

      <Group title="Cash flow" note={`${c.period}, to ${mon(c.asOf)}`}>
        {T('ocf', 'Operating cash flow', big(c.operatingCashFlow, fc))}{T('icf', 'Investing cash flow', big(c.investingCashFlow, fc))}
        {T('fcf2', 'Financing cash flow', big(c.financingCashFlow, fc))}{T('fcf', 'Free cash flow', big(c.freeCashFlow, fc))}{T('capex', 'Capital expenditure', big(c.capex, fc))}
      </Group>

      <Group title="AUM and fund data" note={f.fund.isFund ? 'fund / ETF' : 'funds and ETFs only'}>
        {T('aum', 'AUM / net assets', f.fund.isFund ? big(f.fund.aum, cur) : 'Not applicable', { hint: 'Assets under management is reported for funds and ETFs, not for operating companies.' })}
        {f.fund.isFund && T('nav', 'NAV', fmt(f.fund.nav))}
        {f.fund.isFund && T('fy', 'Yield', pct(f.fund.yield))}
      </Group>
    </Card>
  );
}

export default function KeyFigures({ symbol, extraChecks = [] }) {
  const [f, setF] = useState(null);
  const [err, setErr] = useState(null);
  const [flash, setFlash] = useState({});
  const prev = useRef(null);

  const load = useCallback(async () => {
    try {
      const n = await getFigures(symbol);
      const o = prev.current, fl = {};
      if (o) {
        for (const k of ['marketCap', 'pe', 'forwardPe', 'pb', 'ps', 'evEbitda', 'dividendYield', 'earningsYield', 'week52Pos']) {
          const a = o.valuation[k], b = n.valuation[k];
          if (a != null && b != null && a !== b) fl[k] = b > a ? 'up' : 'down';
        }
      }
      prev.current = n; setFlash(fl); setF(n); setErr(null);
    } catch (e) { setErr(e.message); }
  }, [symbol]);

  useEffect(() => {
    prev.current = null; setF(null); load();
    const id = setInterval(() => { if (!document.hidden) load(); }, REFRESH_SECONDS * 1000);
    return () => clearInterval(id);
  }, [load]);

  if (!f) return <Card title="Key figures"><p className="muted">{err ? `Could not load key figures: ${err}` : 'Loading key figures...'}</p></Card>;
  return <Panel f={f} err={err} flash={flash} extraChecks={extraChecks} />;
}
