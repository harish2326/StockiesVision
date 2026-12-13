import PDFDocument from 'pdfkit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fmtBig, fmtNum, pct, cur } from '../util/format.js';

const LOGO = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/logo-mark.png');
const INK = '#101413', MUTE = '#5E6B64', PRO = '#0BA85A', CON = '#E0342B', LINE = '#DDE3DE', AMBER = '#B7791F', ZEBRA = '#F3F6F3';
const CAUTION = 'FOR EDUCATIONAL PURPOSES ONLY. This report is generated from public market data by simple statistical rules. It is not investment advice or a recommendation to buy or sell any security. Markets carry risk, data can be delayed or inaccurate, and you can lose money. Verify with official filings and consult a SEBI-registered advisor before investing.';

function start(res, title, kind) {
  const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true, info: { Title: title, Author: 'StockiesVision' } });
  doc.pipe(res);
  const W = doc.page.width - 80;
  const need = (h) => { if (doc.y + h > doc.page.height - 56) doc.addPage(); doc.x = 40; };
  const h2 = (t) => {
    need(46); doc.x = 40; doc.moveDown(0.8);
    doc.font('Helvetica-Bold').fontSize(12.5).fillColor(INK).text(t);
    doc.moveTo(40, doc.y + 2).lineTo(40 + W, doc.y + 2).lineWidth(1.2).strokeColor(PRO).stroke().lineWidth(1);
    doc.moveDown(0.6);
  };
  // branded header
  doc.image(LOGO, 40, 34, { height: 50 });
  doc.font('Helvetica-Bold').fontSize(24).fillColor(INK).text('Stockies', 100, 40, { continued: true }).fillColor(PRO).text('Vision');
  doc.font('Helvetica').fontSize(9.5).fillColor(MUTE).text(kind, 100, 68);
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTE).text(`Generated ${new Date().toLocaleString('en-IN')}`, 40, 42, { width: W, align: 'right' });
  // caution banner
  doc.rect(40, 96, W, 50).fill('#FFF4E0');
  doc.rect(40, 96, 4, 50).fill(AMBER);
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#7A4B00').text(CAUTION, 54, 102, { width: W - 24, lineGap: 1 });
  doc.y = 160; doc.x = 40;
  return { doc, W, need, h2 };
}

function finish(doc, W) {
  const n = doc.bufferedPageRange().count;
  for (let i = 0; i < n; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0; // allows writing in the footer without triggering a new page
    doc.moveTo(40, doc.page.height - 38).lineTo(40 + W, doc.page.height - 38).lineWidth(0.5).strokeColor(LINE).stroke();
    doc.font('Helvetica').fontSize(7.5).fillColor(MUTE)
      .text('StockiesVision  |  For educational purposes only. Not investment advice.', 40, doc.page.height - 30, { width: W - 80, align: 'left', lineBreak: false })
      .text(`Page ${i + 1} of ${n}`, 40, doc.page.height - 30, { width: W, align: 'right', lineBreak: false });
  }
  doc.end();
}

function kvGrid(doc, W, pairs) {
  let y = doc.y;
  pairs.forEach(([k, v], i) => {
    const left = i % 2 === 0;
    if (left && i > 0) y += 15;
    if (y > doc.page.height - 70) { doc.addPage(); y = 40; }
    const cx = left ? 40 : 40 + W / 2 + 8, cw = W / 2 - 8;
    doc.font('Helvetica').fontSize(8.5).fillColor(MUTE).text(k, cx, y, { width: cw * 0.58, lineBreak: false });
    doc.font('Helvetica-Bold').fillColor(INK).text(String(v), cx + cw * 0.58, y, { width: cw * 0.42, align: 'right', lineBreak: false });
  });
  doc.y = y + 20; doc.x = 40;
}

function prosCons(doc, W, need, pros, cons) {
  const colW = (W - 14) / 2, x1 = 40, x2 = 40 + colW + 14;
  need(40);
  const yHead = doc.y;
  doc.font('Helvetica-Bold').fontSize(11).fillColor(PRO).text(`PROS (${pros.length})`, x1, yHead, { width: colW });
  doc.fillColor(CON).text(`CONS (${cons.length})`, x2, yHead, { width: colW });
  doc.y = yHead + 20;
  const block = (it, x, color) => {
    doc.font('Helvetica-Bold').fontSize(9.5);
    const th = doc.heightOfString(it.title, { width: colW - 10 });
    doc.font('Helvetica').fontSize(8.5);
    const eh = doc.heightOfString(it.evidence, { width: colW - 10 });
    return { h: th + eh + 12, draw: (y) => {
      doc.rect(x, y, 2.5, th + eh + 5).fill(color);
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor(INK).text(it.title, x + 8, y, { width: colW - 10 });
      doc.font('Helvetica').fontSize(8.5).fillColor(MUTE).text(it.evidence, x + 8, y + th + 2, { width: colW - 10 });
    } };
  };
  const rows = Math.max(pros.length, cons.length);
  for (let i = 0; i < rows; i++) {
    const a = pros[i] && block(pros[i], x1, PRO), b = cons[i] && block(cons[i], x2, CON);
    const h = Math.max(a?.h ?? 0, b?.h ?? 0);
    need(h);
    const y = doc.y;
    a?.draw(y); b?.draw(y);
    doc.y = y + h;
  }
  doc.x = 40;
}

function signalTable(doc, W, need, signals) {
  const cw = [150, 100, 60, W - 310];
  need(24);
  let y = doc.y;
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(MUTE);
  ['Signal', 'Reading', 'Leans', 'Why it matters'].forEach((h, i) => doc.text(h, 40 + cw.slice(0, i).reduce((a, b) => a + b, 0), y, { width: cw[i] - 6, lineBreak: false }));
  y += 15;
  signals.forEach((s, idx) => {
    doc.font('Helvetica').fontSize(8);
    const h = Math.max(14, doc.heightOfString(s.detail || '', { width: cw[3] - 6 }) + 5, doc.heightOfString(String(s.value), { width: cw[1] - 6 }) + 5);
    if (y + h > doc.page.height - 56) { doc.addPage(); y = 40; }
    if (idx % 2 === 0) doc.rect(40, y - 2, W, h).fill(ZEBRA);
    const lean = s.bias > 0 ? 'Bullish' : s.bias < 0 ? 'Bearish' : 'Neutral';
    doc.fillColor(INK).font('Helvetica-Bold').text(s.name, 44, y, { width: cw[0] - 8 });
    doc.font('Helvetica').text(String(s.value), 40 + cw[0], y, { width: cw[1] - 6 });
    doc.font('Helvetica-Bold').fillColor(s.bias > 0 ? PRO : s.bias < 0 ? CON : AMBER).text(lean, 40 + cw[0] + cw[1], y, { width: cw[2] - 6 });
    doc.font('Helvetica').fillColor(MUTE).text(s.detail || '', 40 + cw[0] + cw[1] + cw[2], y, { width: cw[3] - 6 });
    y += h;
  });
  doc.y = y + 4; doc.x = 40;
}

/** Fan chart: past closes then the 50% / 90% bands and median of the simulated paths. */
function fan(doc, W, need, past, bands, note) {
  need(170);
  const x = 40, y = doc.y + 4, w = W, h = 130, n = past.length, m = bands.p50.length, total = n + m;
  const lo = Math.min(...past, ...bands.p5), hi = Math.max(...past, ...bands.p95);
  const X = (i) => x + (i / (total - 1)) * w, Y = (v) => y + h - ((v - lo) / (hi - lo || 1)) * h;
  doc.rect(x, y, w, h).lineWidth(0.5).strokeColor(LINE).stroke();
  const poly = (low, high, color, op) => {
    doc.save().fillColor(color).fillOpacity(op).moveTo(X(n - 1), Y(past[n - 1]));
    high.forEach((v, k) => doc.lineTo(X(n + k), Y(v)));
    for (let k = low.length - 1; k >= 0; k--) doc.lineTo(X(n + k), Y(low[k]));
    doc.closePath().fill().restore();
  };
  poly(bands.p5, bands.p95, PRO, 0.13);
  poly(bands.p25, bands.p75, PRO, 0.25);
  doc.moveTo(X(0), Y(past[0]));
  past.forEach((v, i) => doc.lineTo(X(i), Y(v)));
  doc.lineWidth(1).strokeColor(INK).stroke();
  doc.moveTo(X(n - 1), Y(past[n - 1]));
  bands.p50.forEach((v, k) => doc.lineTo(X(n + k), Y(v)));
  doc.dash(3, { space: 2 }).strokeColor(PRO).lineWidth(1.2).stroke().undash().lineWidth(1);
  doc.moveTo(X(n - 1), y).lineTo(X(n - 1), y + h).strokeColor('#9AA6A0').lineWidth(0.5).stroke().lineWidth(1);
  doc.font('Helvetica').fontSize(7.5).fillColor(MUTE).text(fmtNum(hi), x + 4, y + 3, { lineBreak: false }).text(fmtNum(lo), x + 4, y + h - 10, { lineBreak: false });
  doc.fontSize(8).fillColor(MUTE).text(note, x, y + h + 5, { width: w });
  doc.y = y + h + 28; doc.x = 40;
}

const statementRows = [
  ['Revenue', 'revenue'], ['Gross profit', 'grossProfit'], ['Operating income', 'operatingIncome'], ['Other income / expense', 'otherIncome'],
  ['Pre-tax income', 'pretaxIncome'], ['Net income', 'netIncome'], ['EPS (diluted)', 'eps', 'plain'],
  ['Operating cash flow', 'operatingCashFlow'], ['Investing cash flow', 'investingCashFlow'], ['Financing cash flow', 'financingCashFlow'], ['Free cash flow', 'freeCashFlow'],
  ['Total assets', 'totalAssets'], ['Total debt', 'totalDebt'], ['Shareholder equity', 'equity'], ['Cash', 'cash'],
];
function statements(doc, W, need, annual, currency) {
  if (!annual?.length) { doc.font('Helvetica').fontSize(9.5).fillColor(MUTE).text('Detailed statements were not available from the data provider for this symbol.', 40, doc.y, { width: W }); return; }
  const lw = 150, cw = (W - lw) / annual.length;
  need(16 * (statementRows.length + 1));
  let y = doc.y;
  doc.font('Helvetica-Bold').fontSize(9).fillColor(INK).text('Fiscal year', 40, y, { width: lw });
  annual.forEach((a, i) => doc.text(String(a.year), 40 + lw + i * cw, y, { width: cw - 4, align: 'right' }));
  y += 16;
  statementRows.forEach(([label, key, kind], idx) => {
    if (idx % 2 === 0) doc.rect(40, y - 2, W, 15).fill(ZEBRA);
    doc.font('Helvetica').fontSize(8.5).fillColor(INK).text(label, 44, y, { width: lw - 4 });
    annual.forEach((a, i) => doc.fillColor(a[key] != null && a[key] < 0 ? CON : INK).text(kind === 'plain' ? fmtNum(a[key]) : fmtBig(a[key], currency), 40 + lw + i * cw, y, { width: cw - 4, align: 'right' }));
    y += 15;
  });
  doc.y = y; doc.x = 40;
}

const ratioPairs = (m) => [
  ['Revenue CAGR', pct(m.revenueCagr)], ['Net profit CAGR', pct(m.netIncomeCagr)], ['Net margin', pct(m.netMargin)], ['ROE', pct(m.roe)],
  ['Debt / Equity', fmtNum(m.debtToEquity)], ['Current ratio', fmtNum(m.currentRatio)], ['Interest cover', m.interestCoverage == null ? 'n/a' : `${fmtNum(m.interestCoverage, 1)}x`],
  ['Op. cash flow / Net income', m.ocfToNetIncome == null ? 'n/a' : `${fmtNum(m.ocfToNetIncome)}x`], ['Other income / pre-tax', m.otherIncomeShare == null ? 'n/a' : pct(m.otherIncomeShare, 0)],
  ['P/E (trailing)', fmtNum(m.pe, 1)], ['P/B', fmtNum(m.pb)], ['PEG', fmtNum(m.peg)], ['Dividend yield', pct(m.dividendYield)], ['Beta', fmtNum(m.beta)],
];

const mon = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : 'n/a');
function figuresSection(doc, W, need, h2, fg) {
  if (!fg) return;
  const v = fg.valuation, fc = fg.financialCurrency, pc = fg.currency, i = fg.income, b = fg.balance, c = fg.cashflow;
  h2('Key figures');
  const sub = (t) => { need(40); doc.font('Helvetica-Bold').fontSize(9.5).fillColor(PRO).text(t, 40, doc.y + 4, { width: W }); doc.y += 4; doc.x = 40; };
  sub(`Valuation - recomputed from the price at ${new Date(fg.asOf).toLocaleTimeString('en-IN')}`);
  kvGrid(doc, W, [['Market cap', fmtBig(v.marketCap, pc)], ['P/E (trailing)', v.pe == null ? (v.peNote ?? 'n/a') : fmtNum(v.pe)], ['Forward P/E', fmtNum(v.forwardPe)], ['P/B', fmtNum(v.pb)],
    ['Price / Sales', fmtNum(v.ps)], ['EV / EBITDA', fmtNum(v.evEbitda)], ['EPS (trailing)', fmtNum(v.eps)], ['Book value / share', fmtNum(v.bookValue)],
    ['Dividend yield', pct(v.dividendYield)], ['Earnings yield', pct(v.earningsYield)]]);
  sub(`Income - ${i.period}, to ${mon(i.asOf)}`);
  kvGrid(doc, W, [['Revenue', fmtBig(i.revenue, fc)], ['Gross profit', fmtBig(i.grossProfit, fc)], ['Operating income', fmtBig(i.operatingIncome, fc)], ['Other income / expense', fmtBig(i.otherIncome, fc)],
    ['Pre-tax income', fmtBig(i.pretaxIncome, fc)], ['Net income', fmtBig(i.netIncome, fc)], ['EBITDA', fmtBig(i.ebitda, fc)], ['Net margin', pct(i.netMargin)]]);
  sub(`Balance sheet - ${b.period}, ended ${mon(b.asOf)}`);
  kvGrid(doc, W, [['Total assets', fmtBig(b.totalAssets, fc)], ['Total liabilities', fmtBig(b.totalLiabilities, fc)], ['Shareholder equity', fmtBig(b.equity, fc)], ['Total debt', fmtBig(b.totalDebt, fc)],
    ['Cash', fmtBig(b.cash, fc)], ['Net debt', fmtBig(b.netDebt, fc)], ['Current ratio', fmtNum(b.currentRatio)], ['Debt / Equity', fmtNum(b.debtToEquity)]]);
  sub(`Cash flow - ${c.period}, to ${mon(c.asOf)}`);
  kvGrid(doc, W, [['Operating cash flow', fmtBig(c.operatingCashFlow, fc)], ['Investing cash flow', fmtBig(c.investingCashFlow, fc)], ['Financing cash flow', fmtBig(c.financingCashFlow, fc)], ['Free cash flow', fmtBig(c.freeCashFlow, fc)], ['Capital expenditure', fmtBig(c.capex, fc)]]);
  if (fg.fund.isFund) { sub('Fund data'); kvGrid(doc, W, [['AUM / net assets', fmtBig(fg.fund.aum, pc)], ['NAV', fmtNum(fg.fund.nav)], ['Yield', pct(fg.fund.yield)]]); }
  else doc.font('Helvetica').fontSize(8.5).fillColor(MUTE).text('AUM applies to funds and ETFs only; it is not reported for operating companies.', 40, doc.y, { width: W });
  const warns = fg.checks.filter((x) => x.status === 'warn'), oks = fg.checks.filter((x) => x.status === 'ok').length;
  doc.moveDown(0.4).font('Helvetica').fontSize(8.5).fillColor(MUTE).text(`Data checks: ${oks} passed, ${warns.length} to review.`, 40, doc.y, { width: W });
  warns.forEach((x) => doc.fillColor('#8A5A00').text(`- ${x.name}: ${x.detail}`, 40, doc.y, { width: W }));
  doc.x = 40;
}

function titleBlock(doc, W, r, extra) {
  doc.font('Helvetica-Bold').fontSize(19).fillColor(INK).text(r.name, 40, doc.y, { width: W });
  doc.font('Helvetica').fontSize(9.5).fillColor(MUTE).text(`${r.symbol}  |  ${r.exchange ?? ''}  |  ${[r.sector, r.industry].filter(Boolean).join(' / ') || r.currency}`);
  doc.text(extra);
}

export function streamLongTermReport(r, res) {
  const { doc, W, need, h2 } = start(res, `${r.name} - Long-term report`, 'Long-term research report');
  titleBlock(doc, W, r, `Price: ${cur(r.currency)}${fmtNum(r.price)}   Market cap: ${fmtBig(r.marketCap, r.currency)}   Data as of ${new Date(r.asOf).toLocaleString('en-IN')}${r.dataDelayMin ? `   (exchange data delayed ~${r.dataDelayMin} min)` : ''}`);

  h2('Overall read');
  doc.font('Helvetica-Bold').fontSize(14).fillColor(INK).text(r.verdict.label);
  doc.font('Helvetica').fontSize(9.5).fillColor(MUTE).text(`${r.verdict.pros} strengths vs ${r.verdict.cons} weaknesses. Fundamental score ${r.verdict.fundamentalScore == null ? 'n/a' : pct(r.verdict.fundamentalScore, 0)}, technical score ${r.verdict.technicalScore == null ? 'n/a' : pct(r.verdict.technicalScore, 0)}. Technical bias: ${r.techSummary.bias}.`, 40, doc.y, { width: W });

  figuresSection(doc, W, need, h2, r.figures);

  if (r.forecast && r.prediction) {
    h2('One-year outlook (10,000 simulated paths)');
    const p = r.prediction, f = p.probabilities;
    kvGrid(doc, W, [
      ['Median value in 1 year', fmtNum(p.median)], ['Middle 50% of paths', `${fmtNum(p.range50[0])} - ${fmtNum(p.range50[1])}`],
      ['90% of paths', `${fmtNum(p.range90[0])} - ${fmtNum(p.range90[1])}`], ['Chance of finishing above today', pct(f.probAboveLast, 0)],
      ['Chance of gaining 10% or more', pct(f.probUp10, 0)], ['Chance of losing 10% or more', pct(f.probDown10, 0)],
    ]);
    fan(doc, W, need, r.chart.slice(-120).map((b) => b.c), r.forecast.bands, 'Black line: last 120 sessions. Shaded: middle 50% and 90% of simulated paths. Dashed: median path. A range of possibilities from past volatility, not a prediction.');
  }

  h2('Technical analysis');
  signalTable(doc, W, need, r.signals);
  if (r.backtest) doc.font('Helvetica').fontSize(8.5).fillColor(MUTE).text(`Track record: the daily trend/momentum rules called the next day's direction correctly ${pct(r.backtest.hitRate, 1)} of the time over ${r.backtest.days} past days (${r.backtest.calls} calls). Near 50% means little edge.`, 40, doc.y + 4, { width: W });

  h2('Pros and cons, with proof');
  prosCons(doc, W, need, r.pros, r.cons);

  h2('Profit & loss, cash flow, balance sheet (annual)');
  statements(doc, W, need, r.annual, r.financialCurrency ?? r.currency);

  h2('Key ratios');
  kvGrid(doc, W, ratioPairs(r.metrics));

  if (r.aiSummary) { h2('AI summary (Gemini)'); doc.font('Helvetica').fontSize(9.5).fillColor(INK).text(r.aiSummary, 40, doc.y, { width: W }); }

  h2('Disclaimer');
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTE).text(`${CAUTION} Financial thresholds are generic and not adjusted for sector.`, 40, doc.y, { width: W });
  finish(doc, W);
}

export function streamIntradayReport(r, res) {
  const { doc, W, need, h2 } = start(res, `${r.name} - Intraday report`, 'Intraday research report');
  const o = r.ohlc;
  titleBlock(doc, W, r, `Last: ${cur(r.currency)}${fmtNum(o.close)}  (${o.change >= 0 ? '+' : ''}${fmtNum(o.change)}, ${o.changePct >= 0 ? '+' : ''}${fmtNum(o.changePct)}%)   Market: ${String(r.marketState).toLowerCase()}   ${r.dataDelayMin ? `Exchange data delayed ~${r.dataDelayMin} min` : 'Real-time per data provider'}`);

  h2('Session summary');
  kvGrid(doc, W, [
    ['Previous close', fmtNum(o.prevClose)], ['Open', fmtNum(o.open)], ['High', fmtNum(o.high)], ['Low', fmtNum(o.low)], ['Close / last', fmtNum(o.close)],
    ['VWAP', fmtNum(o.vwap)], ['Volume', o.volume?.toLocaleString('en-IN') ?? 'n/a'], ['ATR (5 min)', fmtNum(o.atr)],
  ]);

  figuresSection(doc, W, need, h2, r.figures);

  h2('Prediction and proof');
  const p = r.prediction, f = p.probabilities;
  doc.font('Helvetica-Bold').fontSize(14).fillColor(p.direction === 'up' ? PRO : p.direction === 'down' ? CON : AMBER).text(p.bias);
  doc.font('Helvetica').fontSize(9).fillColor(MUTE).text(p.summary, 40, doc.y, { width: W });
  doc.moveDown(0.4);
  kvGrid(doc, W, [
    ['Median close', fmtNum(p.expectedClose)], ['Middle 50% of outcomes', `${fmtNum(p.range50[0])} - ${fmtNum(p.range50[1])}`],
    ['90% of outcomes', `${fmtNum(p.range90[0])} - ${fmtNum(p.range90[1])}`], ['Expected day high / low', `${fmtNum(p.expectedHigh)} / ${fmtNum(p.expectedLow)}`],
    ['Closes above current price', pct(f.probAboveLast, 0)], ['Closes above previous close', pct(f.probAbovePrevClose, 0)],
    ['Closes above open', pct(f.probAboveOpen, 0)], ['New day high / new day low', `${pct(f.probNewDayHigh, 0)} / ${pct(f.probNewDayLow, 0)}`],
  ]);
  fan(doc, W, need, r.candles.map((c) => c.c), r.forecast.bands, `Black line: today's 5-minute closes. Shaded: middle 50% and 90% of ${r.forecast.runs.toLocaleString('en-IN')} simulated paths. Dashed: median path.`);
  if (r.backtest) doc.font('Helvetica').fontSize(8.5).fillColor(MUTE).text(`Track record: the daily trend/momentum rules called the next day's direction correctly ${pct(r.backtest.hitRate, 1)} of the time over ${r.backtest.days} past days. Near 50% means little edge.`, 40, doc.y, { width: W });

  h2('Technical analysis');
  signalTable(doc, W, need, r.signals);
  if (r.pivots) doc.font('Helvetica').fontSize(8.5).fillColor(MUTE).text(`Pivot levels: S2 ${fmtNum(r.pivots.S2)}, S1 ${fmtNum(r.pivots.S1)}, P ${fmtNum(r.pivots.P)}, R1 ${fmtNum(r.pivots.R1)}, R2 ${fmtNum(r.pivots.R2)}`, 40, doc.y + 4, { width: W });

  if (r.fundamental) {
    const fu = r.fundamental;
    h2('Fundamental analysis');
    doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(`${fu.verdict.fundamentalLabel}`, 40, doc.y, { width: W });
    doc.moveDown(0.3);
    kvGrid(doc, W, ratioPairs(fu.metrics));
    prosCons(doc, W, need, fu.pros.filter((x) => x.area !== 'Technical'), fu.cons.filter((x) => x.area !== 'Technical'));
  }

  h2('Disclaimer');
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTE).text(`${CAUTION} ${r.disclaimer}`, 40, doc.y, { width: W });
  finish(doc, W);
}
