import { useCallback, useEffect, useRef, useState } from 'react';
import { getIntraday } from '../api.js';
import { fmt, signed, clockTime } from '../format.js';
import QuoteHeader from './QuoteHeader.jsx';
import PriceBox from './PriceBox.jsx';
import ForecastBox from './ForecastBox.jsx';
import TechnicalBox from './TechnicalBox.jsx';
import FundamentalBox from './FundamentalBox.jsx';
import PredictionBox from './PredictionBox.jsx';
import KeyFigures from './KeyFigures.jsx';

const REFRESH_SECONDS = 20;

export default function IntradayView({ symbol }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(true);
  const [left, setLeft] = useState(REFRESH_SECONDS);
  const dead = useRef(false);

  const load = useCallback(async () => {
    setBusy(true);
    try { const x = await getIntraday(symbol); if (!dead.current) { setD(x); setErr(null); } }
    catch (e) { if (!dead.current) setErr(e.message); }
    finally { if (!dead.current) setBusy(false); }
  }, [symbol]);

  useEffect(() => { dead.current = false; load(); return () => { dead.current = true; }; }, [load]);

  // 20-second countdown; fires a refresh at zero (skipped while the tab is hidden)
  useEffect(() => {
    if (!auto) return undefined;
    const id = setInterval(() => setLeft((l) => l - 1), 1000);
    return () => clearInterval(id);
  }, [auto]);
  useEffect(() => {
    if (left > 0) return;
    if (!document.hidden) load();
    setLeft(REFRESH_SECONDS);
  }, [left, load]);

  const refreshNow = () => { setLeft(REFRESH_SECONDS); load(); };

  if (!d) {
    return err
      ? <div className="state error">Could not analyse {symbol}: {err}</div>
      : <div className="state"><span className="spinner" />Reading the live chart and running 10,000 simulations for {symbol}...</div>;
  }
  const o = d.ohlc;
  const gap = ((o.open - o.prevClose) / o.prevClose) * 100;

  const actions = (
    <>
      <button type="button" role="switch" aria-checked={auto} className={`switch ${auto ? 'on' : ''}`} onClick={() => { setAuto((a) => !a); setLeft(REFRESH_SECONDS); }}>
        <i /><span>Refresh every {REFRESH_SECONDS} sec{auto ? ` · ${left}s` : ' · off'}</span>
      </button>
      <button type="button" className="ghost-btn" onClick={refreshNow} disabled={busy}>{busy ? 'Updating...' : 'Refresh now'}</button>
    </>
  );

  return (
    <div className="dash">
      <QuoteHeader mode="intraday" data={d} price={o.close} change={o.change} changePct={o.changePct} actions={actions} />
      {err && <div className="notice">Showing the last good data. The latest refresh failed: {err}</div>}
      {d.stale && <div className="notice">The exchange quote has not updated for over 20 minutes. Prices shown may be stale.</div>}

      <section className="card ohlc-card" aria-label="Session summary">
        <div className="ohlc">
          {[['Previous close', o.prevClose], ['Open', o.open], ['High', o.high], ['Low', o.low], ['Close / last', o.close]].map(([k, v]) => (
            <div key={k} className="cell"><span>{k}</span><b>{fmt(v)}</b></div>
          ))}
          <div className="cell"><span>VWAP</span><b>{fmt(o.vwap)}</b></div>
          <div className="cell"><span>Volume</span><b>{o.volume?.toLocaleString('en-IN')}</b></div>
          <div className="cell"><span>52-week range</span><b>{fmt(o.fiftyTwoWeekLow, 0)} - {fmt(o.fiftyTwoWeekHigh, 0)}</b></div>
        </div>
        <p className="statement">
          {d.name} closed the previous session at {fmt(o.prevClose)} and opened at {fmt(o.open)} ({signed(gap)}% gap). Today it has ranged from {fmt(o.low)} to {fmt(o.high)} and is at {fmt(o.close)},
          {o.changePct >= 0 ? ' up ' : ' down '}{Math.abs(o.changePct).toFixed(2)}% on the day. Updated {clockTime(d.asOf)}.
        </p>
      </section>

      <KeyFigures symbol={symbol} extraChecks={d.checks} />

      <div className="dash-grid">
        <div className="stack">
          <PriceBox mode="intraday" data={d} />
          <ForecastBox mode="intraday" data={d} />
          <TechnicalBox mode="intraday" data={d} />
          <FundamentalBox fund={d.fundamental} currency={d.fundamental?.financialCurrency ?? d.currency} />
        </div>
        <aside><PredictionBox mode="intraday" data={d} /></aside>
      </div>
    </div>
  );
}
