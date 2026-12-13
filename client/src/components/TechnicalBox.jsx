import { Card, Meter, biasClass, leanClass, leanName } from './ui.jsx';
import { fmt, pct } from '../format.js';

export default function TechnicalBox({ data, mode }) {
  const { signals, techSummary: s } = data;
  const bull = signals.filter((x) => x.bias > 0).length, bear = signals.filter((x) => x.bias < 0).length, neu = signals.length - bull - bear;
  return (
    <Card title="Technical analysis" sub={mode === 'intraday' ? '11 intraday and daily indicators, each with its reading' : '9 trend, momentum and risk indicators on daily prices'}>
      <div className="summary-row">
        <div>
          <div className={`big-bias ${biasClass(s.bias)}`}>{s.bias}</div>
          <p className="muted">{bull} bullish · {neu} neutral · {bear} bearish</p>
        </div>
        <div className="grow"><Meter value={(s.score + 1) / 2} tone={biasClass(s.bias)} /><div className="meter-legend"><span>Bearish</span><span>Bullish</span></div></div>
      </div>
      <div className="table-wrap">
        <table className="tbl">
          <thead><tr><th>Indicator</th><th>Reading</th><th>Leans</th></tr></thead>
          <tbody>
            {signals.map((x) => (
              <tr key={x.name}>
                <td>{x.name}<small>{x.detail}</small></td>
                <td className="num">{x.value}</td>
                <td><span className={`tag ${leanClass(x.bias)}`}>{leanName(x.bias)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {mode === 'intraday' && data.pivots && (
        <p className="muted pad">Pivot levels from the previous session: support {fmt(data.pivots.S2)} / {fmt(data.pivots.S1)}, pivot {fmt(data.pivots.P)}, resistance {fmt(data.pivots.R1)} / {fmt(data.pivots.R2)}.</p>
      )}
      {data.backtest && (
        <p className="muted pad">Track record: replaying the daily trend and momentum rules on {data.backtest.days} past trading days, the next-day direction was right {pct(data.backtest.hitRate)} of the time ({data.backtest.calls} calls). Around 50% means little edge, so use technicals as supporting evidence only.</p>
      )}
    </Card>
  );
}
