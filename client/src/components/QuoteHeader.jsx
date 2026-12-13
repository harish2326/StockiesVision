import { pdfUrl } from '../api.js';
import { money, signed, clockTime } from '../format.js';

export default function QuoteHeader({ mode, data, price, change, changePct, actions }) {
  const up = (changePct ?? 0) >= 0;
  const delayed = data.dataDelayMin > 0;
  const live = mode === 'intraday' && data.isLive && !delayed && !data.stale;
  const status = data.stale ? 'Quote looks stale' : delayed ? `Delayed ~${data.dataDelayMin} min` : live ? 'Live' : `Market ${String(data.marketState ?? 'closed').toLowerCase()}`;
  const src = data.source === 'angel' ? 'Angel One SmartAPI (exchange real-time)' : 'Yahoo Finance (free feed)';
  return (
    <section className="card quote">
      <div className="quote-main">
        <div>
          <h2>{data.name}</h2>
          <p className="sub">{data.symbol} · {data.exchange} · {data.currency}</p>
          <p className="sub"><span className={`pill ${live ? 'live' : data.stale || delayed ? 'warn' : ''}`}><i />{status}</span>
            {data.quoteTime && <> Quote time {clockTime(data.quoteTime)}</>} · Source: {src}</p>
        </div>
        <div className="quote-price">
          <div className="price">{money(price, data.currency)}</div>
          <div className={`chg ${up ? 'up' : 'down'}`}>{change != null && <>{signed(change)} </>}({signed(changePct)}%)</div>
        </div>
      </div>
      <div className="quote-actions">
        {actions}
        <a className="btn" href={pdfUrl(mode, data.symbol)} download>Download PDF</a>
      </div>
    </section>
  );
}
