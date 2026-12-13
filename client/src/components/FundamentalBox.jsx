import { useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { Card, Meter, ViewToggle, biasClass } from './ui.jsx';
import { axisTick, GRID, INK, UP, DOWN, AMBER } from './charts.jsx';
import { fmt, pct, big, mon } from '../format.js';

const ROWS = [
  ['Revenue', 'revenue'], ['Gross profit', 'grossProfit'], ['Operating income', 'operatingIncome'], ['Other income / expense', 'otherIncome'],
  ['Pre-tax income', 'pretaxIncome'], ['Net income', 'netIncome'], ['EPS (diluted)', 'eps', true],
  ['Operating cash flow', 'operatingCashFlow'], ['Investing cash flow', 'investingCashFlow'], ['Financing cash flow', 'financingCashFlow'], ['Free cash flow', 'freeCashFlow'],
  ['Total assets', 'totalAssets'], ['Total debt', 'totalDebt'], ['Shareholder equity', 'equity'], ['Cash', 'cash'],
];

function Points({ title, items, side }) {
  return (
    <div className={`points ${side}`}>
      <h4>{title} <span className="count">{items.length}</span></h4>
      {items.length === 0 && <p className="muted">Nothing met the rule thresholds.</p>}
      <ul>
        {items.map((x, i) => (
          <li key={i}><b>{x.title}</b><span className="proof">{x.evidence}</span><small>{x.area}</small></li>
        ))}
      </ul>
    </div>
  );
}

export default function FundamentalBox({ fund, currency }) {
  const [view, setView] = useState('graph');
  if (!fund) return <Card title="Fundamental analysis"><p className="muted">Fundamental data could not be loaded for this symbol right now.</p></Card>;

  const { verdict: v, metrics: m, annual } = fund;
  const pros = fund.pros.filter((x) => x.area !== 'Technical'), cons = fund.cons.filter((x) => x.area !== 'Technical');
  const tone = v.fundamentalScore == null ? 'flat' : v.fundamentalScore >= 0.65 ? 'up' : v.fundamentalScore >= 0.45 ? 'flat' : 'down';
  const tiles = [
    ['Revenue CAGR', pct(m.revenueCagr)], ['Net profit CAGR', pct(m.netIncomeCagr)], ['Net margin', pct(m.netMargin)], ['ROE', pct(m.roe)],
    ['Debt / Equity', fmt(m.debtToEquity)], ['Current ratio', fmt(m.currentRatio)], ['Interest cover', m.interestCoverage == null ? 'n/a' : `${fmt(m.interestCoverage, 1)}x`],
    ['Cash flow / Net income', m.ocfToNetIncome == null ? 'n/a' : `${fmt(m.ocfToNetIncome)}x`], ['Other income / pre-tax', m.otherIncomeShare == null ? 'n/a' : pct(m.otherIncomeShare, 0)],
    ['P/E (trailing)', fmt(m.pe, 1)], ['P/B', fmt(m.pb)], ['PEG', fmt(m.peg)], ['Dividend yield', pct(m.dividendYield)], ['Beta', fmt(m.beta)],
  ];
  const chartData = annual.map((a) => ({ year: `FY${String(a.year).slice(2)}`, Revenue: a.revenue, 'Net income': a.netIncome, 'Operating cash flow': a.operatingCashFlow, 'Free cash flow': a.freeCashFlow }));

  return (
    <Card title="Fundamental analysis" sub={fund.basis ? `Ratios use ${fund.basis.income.toLowerCase()} to ${mon(fund.basis.incomeAsOf)} and the ${fund.basis.balance.toLowerCase()} balance sheet (${mon(fund.basis.balanceAsOf)})` : [fund.sector, fund.industry].filter(Boolean).join(' · ')}>
      <div className="summary-row">
        <div>
          <div className={`big-bias ${tone}`}>{v.fundamentalLabel}</div>
          <p className="muted">{pros.length} strengths · {cons.length} weaknesses found by the rules</p>
        </div>
        <div className="grow"><Meter value={v.fundamentalScore} tone={biasClass(tone === 'up' ? 'Bullish' : tone === 'down' ? 'Bearish' : '')} /><div className="meter-legend"><span>Weak</span><span>Strong</span></div></div>
      </div>

      <div className="tiles">{tiles.map(([k, val]) => <div key={k} className="tile"><span>{k}</span><b>{val}</b></div>)}</div>

      <div className="split-2">
        <Points title="Pros" items={pros} side="pro" />
        <Points title="Cons" items={cons} side="con" />
      </div>

      <div className="subhead">
        <h4>Profit and loss, cash flow, balance sheet</h4>
        {annual.length > 0 && <ViewToggle value={view} onChange={setView} />}
      </div>
      {annual.length === 0 ? (
        <p className="muted">The data provider returned no annual statements for this symbol, so the points above use summary ratios only.</p>
      ) : view === 'graph' ? (
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={chartData} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="year" tick={axisTick} stroke="#C9D2CC" />
            <YAxis orientation="right" tickFormatter={(x) => big(x, currency)} tick={axisTick} stroke="#C9D2CC" width={86} />
            <Tooltip formatter={(x) => big(x, currency)} />
            <Legend />
            <Bar dataKey="Revenue" fill={INK} isAnimationActive={false} />
            <Bar dataKey="Net income" fill={UP} isAnimationActive={false} />
            <Bar dataKey="Operating cash flow" fill={AMBER} isAnimationActive={false} />
            <Bar dataKey="Free cash flow" fill={DOWN} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <div className="table-wrap">
          <table className="tbl fin">
            <thead><tr><th>Annual</th>{annual.map((a) => <th key={a.year} className="num">FY {a.year}</th>)}</tr></thead>
            <tbody>
              {ROWS.map(([label, key, plain]) => (
                <tr key={key}><td>{label}</td>{annual.map((a) => <td key={a.year} className={`num ${a[key] < 0 ? 'neg' : ''}`}>{plain ? fmt(a[key]) : big(a[key], currency)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
