import { useMemo, useState } from 'react';
import { ResponsiveContainer, ComposedChart, CartesianGrid, XAxis, YAxis, Tooltip, Line, Bar, ReferenceLine } from 'recharts';
import { Card, Segmented, ViewToggle, ExpandButton } from './ui.jsx';
import { Candle, axisTick, GRID, INK, UP, AMBER, DOWN, MUTE } from './charts.jsx';
import { fmt, shortDate } from '../format.js';

const RANGES = [['1M', 21], ['3M', 63], ['6M', 126], ['1Y', 252], ['3Y', 756], ['5Y', 99999]];

function Tip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload;
  return (
    <div className="tip">
      <strong>{r.label}</strong>
      <div>Open {fmt(r.o)} · High {fmt(r.h)}</div>
      <div>Low {fmt(r.l)} · Close {fmt(r.c)}</div>
      {r.v != null && <div>Volume {r.v.toLocaleString('en-IN')}</div>}
      {r.sma50 != null && <div>SMA 50 {fmt(r.sma50)} · SMA 200 {fmt(r.sma200)}</div>}
    </div>
  );
}

export default function PriceBox({ mode, data }) {
  const intraday = mode === 'intraday';
  const [view, setView] = useState('graph');
  const [type, setType] = useState(intraday ? 'candle' : 'line');
  const [range, setRange] = useState('1Y');
  const [tall, setTall] = useState(false);

  const rows = useMemo(() => {
    if (intraday) return data.candles.map((c, i) => ({ ...c, i, range: [c.l, c.h] }));
    const n = RANGES.find((r) => r[0] === range)[1];
    return data.chart.slice(-n).map((b, i) => ({ ...b, i, label: shortDate(b.t), range: [b.l, b.h] }));
  }, [data, intraday, range]);

  const domain = useMemo(() => {
    const lo = Math.min(...rows.map((r) => (type === 'candle' ? r.l : r.c)));
    const hi = Math.max(...rows.map((r) => (type === 'candle' ? r.h : r.c)));
    const pad = (hi - lo) * 0.06 || 1;
    return [lo - pad, hi + pad];
  }, [rows, type]);

  const actions = (
    <>
      {!intraday && <Segmented value={range} onChange={setRange} label="Date range" options={RANGES.map(([k]) => ({ value: k, label: k }))} />}
      {view === 'graph' && <Segmented value={type} onChange={setType} label="Chart type" options={[{ value: 'candle', label: 'Candles' }, { value: 'line', label: 'Line' }]} />}
      <ViewToggle value={view} onChange={setView} />
      <ExpandButton tall={tall} onClick={() => setTall((t) => !t)} />
    </>
  );

  return (
    <Card
      title={intraday ? "Today's price graph" : 'Price graph'}
      sub={intraday ? `5-minute candles for the latest session · ${rows.length} bars` : `Daily prices with 50 and 200-day averages · ${rows.length} sessions`}
      actions={actions}
    >
      {view === 'graph' ? (
        <ResponsiveContainer width="100%" height={tall ? 640 : 380}>
          <ComposedChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap={intraday ? 2 : 0}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="i" tickFormatter={(i) => rows[i]?.label ?? ''} minTickGap={40} tick={axisTick} stroke="#C9D2CC" />
            <YAxis orientation="right" domain={domain} allowDataOverflow tickFormatter={(v) => fmt(v)} tick={axisTick} stroke="#C9D2CC" width={66} />
            <Tooltip content={<Tip />} isAnimationActive={false} />
            {type === 'candle' ? <Bar dataKey="range" shape={<Candle />} isAnimationActive={false} /> : <Line dataKey="c" stroke={INK} strokeWidth={1.8} dot={false} isAnimationActive={false} />}
            {!intraday && <Line dataKey="sma50" stroke={AMBER} strokeWidth={1.3} dot={false} connectNulls isAnimationActive={false} />}
            {!intraday && <Line dataKey="sma200" stroke={DOWN} strokeWidth={1.3} dot={false} connectNulls isAnimationActive={false} />}
            {intraday && <ReferenceLine y={data.ohlc.prevClose} stroke={MUTE} strokeDasharray="3 4" label={{ value: 'Prev close', position: 'insideTopLeft', fontSize: 10, fill: MUTE }} />}
            {intraday && data.ohlc.vwap && <ReferenceLine y={data.ohlc.vwap} stroke={UP} strokeDasharray="5 3" label={{ value: 'VWAP', position: 'insideBottomLeft', fontSize: 10, fill: UP }} />}
          </ComposedChart>
        </ResponsiveContainer>
      ) : (
        <div className={`table-wrap ${tall ? 'tall' : ''}`}>
          <table className="tbl">
            <thead>
              <tr>
                <th>{intraday ? 'Time' : 'Date'}</th><th className="num">Open</th><th className="num">High</th><th className="num">Low</th><th className="num">Close</th><th className="num">Volume</th>
                {!intraday && <><th className="num">SMA 50</th><th className="num">SMA 200</th></>}
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr key={r.i}>
                  <td>{r.label}</td>
                  <td className="num">{fmt(r.o)}</td><td className="num">{fmt(r.h)}</td><td className="num">{fmt(r.l)}</td>
                  <td className={`num ${r.c >= r.o ? 'up' : 'down'}`}>{fmt(r.c)}</td>
                  <td className="num">{r.v?.toLocaleString('en-IN')}</td>
                  {!intraday && <><td className="num">{fmt(r.sma50)}</td><td className="num">{fmt(r.sma200)}</td></>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {view === 'graph' && !intraday && <p className="chart-key"><i className="k" style={{ background: AMBER }} /> SMA 50 <i className="k" style={{ background: DOWN }} /> SMA 200</p>}
      {view === 'graph' && intraday && <p className="chart-key">Green candles closed higher than they opened, red lower. Dotted line: previous close. Green dashed line: session VWAP.</p>}
    </Card>
  );
}
