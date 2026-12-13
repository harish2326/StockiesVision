import { Card, Meter, biasClass } from './ui.jsx';
import { fmt, pct } from '../format.js';

function Prob({ label, value }) {
  return (
    <div className="prob">
      <div className="prob-row"><span>{label}</span><b>{(value * 100).toFixed(0)}%</b></div>
      <Meter value={value} />
    </div>
  );
}

export default function PredictionBox({ mode, data }) {
  if (mode === 'longterm') {
    const p = data.prediction, v = data.verdict;
    const tone = v.score == null ? 'flat' : v.score >= 0.65 ? 'up' : v.score >= 0.45 ? 'flat' : 'down';
    return (
      <Card title="Verdict and outlook" className="predict">
        <div className={`big-bias ${tone}`}>{v.label}</div>
        <p className="muted">{v.pros} strengths and {v.cons} weaknesses. A rule-based reading of fundamentals and technicals, not a recommendation to buy or sell.</p>
        <dl className="kv">
          <div><dt>Fundamentals</dt><dd>{v.fundamentalLabel}</dd></div>
          <div><dt>Technicals</dt><dd>{data.techSummary.bias}</dd></div>
        </dl>
        {p ? (
          <>
            <h4>One-year outlook, 10,000 paths</h4>
            <dl className="kv">
              <div><dt>Median value in 1 year</dt><dd>{fmt(p.median)}</dd></div>
              <div><dt>Middle 50% of paths</dt><dd>{fmt(p.range50[0])} to {fmt(p.range50[1])}</dd></div>
              <div><dt>90% of paths</dt><dd>{fmt(p.range90[0])} to {fmt(p.range90[1])}</dd></div>
            </dl>
            <Prob label="Finishes above today's price" value={p.probabilities.probAboveLast} />
            <Prob label="Gains 10% or more" value={p.probabilities.probUp10} />
            <Prob label="Loses 10% or more" value={p.probabilities.probDown10} />
            <p className="muted pad">{p.summary}</p>
          </>
        ) : <p className="muted">One-year simulation unavailable for this symbol.</p>}
        <p className="fine">{data.disclaimer}</p>
      </Card>
    );
  }

  const p = data.prediction, f = data.forecast, it = f.interpretation, total = it.bullish + it.bearish + it.neutral;
  return (
    <Card title="Prediction and proof" className="predict">
      <div className={`big-bias ${p.direction === 'up' ? 'up' : p.direction === 'down' ? 'down' : 'flat'}`}>{p.bias}</div>
      <p className="muted">Agreement between the simulations and the indicators: {p.agreement}%. This measures how aligned the evidence is, not the chance of profit.</p>
      <dl className="kv">
        <div><dt>Median close</dt><dd>{fmt(p.expectedClose)}</dd></div>
        <div><dt>Middle 50% of outcomes</dt><dd>{fmt(p.range50[0])} to {fmt(p.range50[1])}</dd></div>
        <div><dt>90% of outcomes</dt><dd>{fmt(p.range90[0])} to {fmt(p.range90[1])}</dd></div>
        <div><dt>Expected day high</dt><dd>{fmt(p.expectedHigh)}</dd></div>
        <div><dt>Expected day low</dt><dd>{fmt(p.expectedLow)}</dd></div>
      </dl>
      <Prob label="Closes above current price" value={p.probabilities.probAboveLast} />
      <Prob label="Closes above previous close" value={p.probabilities.probAbovePrevClose} />
      <Prob label="Closes above today's open" value={p.probabilities.probAboveOpen} />
      <Prob label="Makes a new day high" value={p.probabilities.probNewDayHigh} />
      <Prob label="Makes a new day low" value={p.probabilities.probNewDayLow} />
      <h4>How the {total.toLocaleString('en-IN')} chart readings voted</h4>
      <div className="vote"><i className="up" style={{ flex: it.bullish }} /><i className="flat" style={{ flex: it.neutral }} /><i className="down" style={{ flex: it.bearish }} /></div>
      <p className="muted">
        {it.bullish.toLocaleString('en-IN')} bullish · {it.neutral.toLocaleString('en-IN')} neutral · {it.bearish.toLocaleString('en-IN')} bearish. Each reading draws its own look-back window,
        indicator settings, volatility model, drift and shock distribution.
      </p>
      {data.backtest && <><h4>Track record of the rules</h4><p className="muted">Next-day direction was right {pct(data.backtest.hitRate)} of the time over {data.backtest.days} past days. Near 50% means no edge.</p></>}
      <p className="fine">{data.disclaimer}</p>
    </Card>
  );
}
