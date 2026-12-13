import { useEffect, useState } from 'react';
import { getLongTerm } from '../api.js';
import QuoteHeader from './QuoteHeader.jsx';
import PriceBox from './PriceBox.jsx';
import ForecastBox from './ForecastBox.jsx';
import TechnicalBox from './TechnicalBox.jsx';
import FundamentalBox from './FundamentalBox.jsx';
import PredictionBox from './PredictionBox.jsx';
import KeyFigures from './KeyFigures.jsx';
import { Card } from './ui.jsx';

export default function LongTermView({ symbol }) {
  const [r, setR] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    let dead = false;
    setR(null); setErr(null);
    getLongTerm(symbol).then((x) => !dead && setR(x)).catch((e) => !dead && setErr(e.message));
    return () => { dead = true; };
  }, [symbol]);

  if (err) return <div className="state error">Could not analyse {symbol}: {err}</div>;
  if (!r) return <div className="state"><span className="spinner" />Reading financial statements, price history and running 10,000 simulations for {symbol}...</div>;

  return (
    <div className="dash">
      <QuoteHeader mode="longterm" data={r} price={r.price} changePct={r.change} />
      <KeyFigures symbol={symbol} />

      <div className="dash-grid">
        <div className="stack">
          <PriceBox mode="longterm" data={r} />
          <ForecastBox mode="longterm" data={r} />
          <TechnicalBox mode="longterm" data={r} />
          <FundamentalBox fund={r} currency={r.financialCurrency ?? r.currency} />
          <Card title="AI summary" sub="Written by Gemini from the numbers above">
            {r.aiSummary ? <p className="ai">{r.aiSummary}</p> : (
              <p className="muted">{r.aiEnabled ? 'The Gemini request did not return a summary; check the server log.' : 'Optional. Add GEMINI_API_KEY to server/.env to get a plain-English summary.'}</p>
            )}
          </Card>
        </div>
        <aside><PredictionBox mode="longterm" data={r} /></aside>
      </div>
    </div>
  );
}
