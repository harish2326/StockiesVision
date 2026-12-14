import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { searchCompanies } from './services/market.js';
import { buildLongTerm } from './analysis/longterm.js';
import { buildIntraday } from './analysis/intraday.js';
import { aiSummary } from './services/gemini.js';
import { streamLongTermReport, streamIntradayReport } from './services/pdf.js';
import { cached } from './util/cache.js';
import { isEnabled as angelEnabled } from './services/angel.js';
import { getFigures } from './analysis/figures.js';

const app = express();

const allowedOrigins = new Set([
  'http://localhost:5173',
  process.env.FRONTEND_URL
].filter(Boolean));

app.use(cors({
  origin(origin, callback) {
    if (
      !origin ||
      allowedOrigins.has(origin) ||
      /^https:\/\/stockiesvision(?:-[a-z0-9-]+)*\.vercel\.app$/i.test(origin)
    ) {
      return callback(null, true);
    }

    return callback(new Error(`CORS blocked: ${origin}`));
  }
}));

const ah = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const SYMBOL = /^[A-Za-z0-9.\-^=&]{1,24}$/;
const sym = (req) => {
  const s = String(req.params.symbol || '').toUpperCase();
  if (!SYMBOL.test(s)) throw Object.assign(new Error('Invalid symbol'), { status: 400 });
  return s;
};

const baseLongTerm = (s) => cached(`ltb:${s}`, 10 * 60 * 1000, () => buildLongTerm(s));

async function longTermReport(s) {
  return cached(`lt:${s}`, 10 * 60 * 1000, async () => {
    const report = { ...(await baseLongTerm(s)) };
    try { report.aiSummary = await aiSummary(report); } catch (e) { console.warn('Gemini skipped:', e.message); report.aiSummary = null; }
    report.aiEnabled = !!process.env.GEMINI_API_KEY;
    return report;
  });
}

async function intradayReport(s) {
  const [id, lt] = await Promise.all([
    cached(`id:${s}`, 10 * 1000, () => buildIntraday(s)),
    baseLongTerm(s).catch((e) => { console.warn('Fundamentals skipped:', e.message); return null; }),
  ]);
  const fundamental = lt && {
    verdict: lt.verdict, pros: lt.pros, cons: lt.cons, metrics: lt.metrics, annual: lt.annual,
    statementsAvailable: lt.statementsAvailable, sector: lt.sector, industry: lt.industry, currency: lt.currency, financialCurrency: lt.financialCurrency, marketCap: lt.marketCap, basis: lt.basis,
  };
  return { ...id, fundamental };
}

app.get('/api/health', (_req, res) => res.json({ ok: true, gemini: !!process.env.GEMINI_API_KEY, angelOne: angelEnabled() }));

app.get('/api/search', ah(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json([]);
  res.json(await cached(`s:${q.toLowerCase()}`, 60 * 60 * 1000, () => searchCompanies(q)));
}));

app.get('/api/figures/:symbol', ah(async (req, res) => res.json(await getFigures(sym(req)))));
app.get('/api/longterm/:symbol', ah(async (req, res) => res.json(await longTermReport(sym(req)))));
app.get('/api/intraday/:symbol', ah(async (req, res) => res.json(await intradayReport(sym(req)))));

const sendPdf = (res, filename, stream) => {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  stream(res);
};
app.get('/api/longterm/:symbol/pdf', ah(async (req, res) => {
  const s = sym(req);
  const r = { ...(await longTermReport(s)), figures: await getFigures(s).catch(() => null) };
  sendPdf(res, `StockiesVision-${r.symbol}-long-term.pdf`, (out) => streamLongTermReport(r, out));
}));
app.get('/api/intraday/:symbol/pdf', ah(async (req, res) => {
  const s = sym(req);
  const r = { ...(await intradayReport(s)), figures: await getFigures(s).catch(() => null) };
  sendPdf(res, `StockiesVision-${r.symbol}-intraday.pdf`, (out) => streamIntradayReport(r, out));
}));
app.get('/api/debug/fundamentals/:symbol', ah(async (req, res) => {
  const f = await getFundamentals(sym(req));
  res.json({ annual: f.annual, quarterly: f.quarterly, trailing: f.trailing });
}));

app.use((err, _req, res, _next) => {
  console.error(err.message);
  res.status(err.status || 500).json({ error: err.message || 'Something went wrong' });
});

const port = process.env.PORT || 4000;

app.listen(port, '0.0.0.0', () => {
  console.log(
    `StockiesVision API ready on port ${port}`
  );
});