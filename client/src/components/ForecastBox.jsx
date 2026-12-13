import { useMemo, useState } from 'react';
import { ResponsiveContainer, ComposedChart, CartesianGrid, XAxis, YAxis, Tooltip, Area, Line, Bar, ReferenceLine } from 'recharts';
import { Card, ViewToggle, ExpandButton } from './ui.jsx';
import { Candle, axisTick, GRID, INK, UP, MUTE } from './charts.jsx';
import { fmt, shortDate } from '../format.js';

const TEAL = '#0B8F4D';

function Tip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload;
  return (
    <div className="tip">
      <strong>{r.label}</strong>
      {r.future ? (
        <>
          <div>Median {fmt(r.median)}</div>
          <div>Middle 50%: {fmt(r.p50[0])} to {fmt(r.p50[1])}</div>
          <div>Middle 90%: {fmt(r.p90[0])} to {fmt(r.p90[1])}</div>
        </>
      ) : <div>{r.o != null ? `O ${fmt(r.o)} · H ${fmt(r.h)} · L ${fmt(r.l)} · C ${fmt(r.c)}` : `Close ${fmt(r.c)}`}</div>}
    </div>
  );
}

export default function ForecastBox({ mode, data }) {
  const intraday = mode === 'intraday';
  const f = data.forecast;
  const [view, setView] = useState('graph');
  const [tall, setTall] = useState(false);

  const built = useMemo(() => {
    if (!f) return null;
    const past = intraday
      ? data.candles.map((c) => ({ label: c.label, o: c.o, h: c.h, l: c.l, c: c.c }))
      : data.chart.slice(-90).map((b) => ({ label: shortDate(b.t), c: b.c }));
    const rows = past.map((p, i) => ({ ...p, i, range: p.o != null ? [p.l, p.h] : undefined }));
    const n = rows.length, lastC = rows[n - 1].c;
    const keys = f.samples.map((_, j) => `s${j}`);
    Object.assign(rows[n - 1], { p90: [lastC, lastC], p50: [lastC, lastC], median: lastC, ...Object.fromEntries(keys.map((k) => [k, lastC])) });
    f.labels.forEach((label, k) => rows.push({
      i: n + k, label, future: true,
      p90: [f.bands.p5[k], f.bands.p95[k]], p50: [f.bands.p25[k], f.bands.p75[k]], median: f.bands.p50[k],
      ...Object.fromEntries(f.samples.map((s, j) => [`s${j}`, s[k]])),
    }));
    const lows = [...past.map((p) => p.l ?? p.c), ...f.bands.p5], highs = [...past.map((p) => p.h ?? p.c), ...f.bands.p95];
    const lo = Math.min(...lows), hi = Math.max(...highs), pad = (hi - lo) * 0.05;
    return { rows, n, keys, domain: [lo - pad, hi + pad] };
  }, [data, f, intraday]);

  if (!f || !built) return <Card title="Future simulation graph"><p className="muted">There was not enough price history to run the simulation for this symbol.</p></Card>;
  const { rows, n, keys, domain } = built;
  const horizon = intraday ? `rest of the session (${f.steps} five-minute steps)` : 'next 12 months (252 trading days)';

  return (
    <Card
      title="Future simulation graph"
      sub={`${f.runs.toLocaleString('en-IN')} simulated paths for the ${horizon}`}
      actions={<><ViewToggle value={view} onChange={setView} /><ExpandButton tall={tall} onClick={() => setTall((t) => !t)} /></>}
    >
      {view === 'graph' ? (
        <>
          <ResponsiveContainer width="100%" height={tall ? 640 : 400}>
            <ComposedChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap={1}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="i" tickFormatter={(i) => rows[i]?.label ?? ''} minTickGap={44} tick={axisTick} stroke="#C9D2CC" />
              <YAxis orientation="right" domain={domain} allowDataOverflow tickFormatter={(v) => fmt(v)} tick={axisTick} stroke="#C9D2CC" width={66} />
              <Tooltip content={<Tip />} isAnimationActive={false} />
              <Area dataKey="p90" stroke="none" fill={TEAL} fillOpacity={0.11} isAnimationActive={false} activeDot={false} />
              <Area dataKey="p50" stroke="none" fill={TEAL} fillOpacity={0.24} isAnimationActive={false} activeDot={false} />
              {keys.map((k) => <Line key={k} dataKey={k} stroke={TEAL} strokeOpacity={0.26} strokeWidth={1} dot={false} activeDot={false} isAnimationActive={false} />)}
              <Line dataKey="median" stroke={TEAL} strokeWidth={2.2} strokeDasharray="6 3" dot={false} activeDot={false} isAnimationActive={false} />
              {intraday ? <Bar dataKey="range" shape={<Candle />} isAnimationActive={false} /> : <Line dataKey="c" stroke={INK} strokeWidth={1.8} dot={false} isAnimationActive={false} />}
              {intraday && <ReferenceLine y={data.ohlc.prevClose} stroke={MUTE} strokeDasharray="3 4" label={{ value: 'Prev close', position: 'insideTopLeft', fontSize: 10, fill: MUTE }} />}
              <ReferenceLine x={n - 1} stroke={INK} strokeOpacity={0.4} label={{ value: intraday && data.isLive ? 'Now' : 'Last price', position: 'insideTopRight', fontSize: 10, fill: INK }} />
            </ComposedChart>
          </ResponsiveContainer>
          <p className="chart-key">
            Left of the vertical line is real price history. Right of it: the dark band holds the middle 50% and the light band the middle 90% of the simulated paths,
            the dashed line is the median path, and the thin lines are {f.samples.length} individual paths. {intraday ? '' : 'Long-range paths are a spread of possibilities from past volatility, not a forecast. '}
            {intraday && !data.isLive && 'The market is closed, so this covers the next session.'}
          </p>
        </>
      ) : (
        <div className={`table-wrap ${tall ? 'tall' : ''}`}>
          <table className="tbl">
            <thead><tr><th>{intraday ? 'Time' : 'Date'}</th><th className="num">Low (5%)</th><th className="num">25%</th><th className="num">Median</th><th className="num">75%</th><th className="num">High (95%)</th></tr></thead>
            <tbody>
              {f.labels.map((label, k) => (
                <tr key={k}>
                  <td>{label}</td><td className="num">{fmt(f.bands.p5[k])}</td><td className="num">{fmt(f.bands.p25[k])}</td>
                  <td className="num strong">{fmt(f.bands.p50[k])}</td><td className="num">{fmt(f.bands.p75[k])}</td><td className="num">{fmt(f.bands.p95[k])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
