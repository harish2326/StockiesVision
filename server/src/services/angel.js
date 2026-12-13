/**
 * Angel One SmartAPI client (real-time NSE quotes and candles).
 * Optional: if the ANGEL_* variables are not set, every function here reports "not enabled" and the app uses Yahoo Finance.
 * Only market data is used. No order endpoints are called anywhere in this app.
 */
import crypto from 'node:crypto';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.ANGEL_BASE_URL || 'https://apiconnect.angelone.in';
const SCRIP_URL = 'https://margincalculator.angelbroking.com/OpenAPI_File/files/OpenAPIScripMaster.json';
const CACHE_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../.cache/angel-scrips.json');
const IST_MS = 19800e3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (x) => { const n = Number(x); return Number.isFinite(n) ? n : null; };

const cfg = () => ({
  apiKey: process.env.ANGEL_API_KEY, histKey: process.env.ANGEL_HIST_API_KEY || process.env.ANGEL_API_KEY,
  clientCode: process.env.ANGEL_CLIENT_CODE, mpin: process.env.ANGEL_MPIN, totpSecret: process.env.ANGEL_TOTP_SECRET,
});
export const isEnabled = () => {
  const c = cfg();
  return process.env.DATA_SOURCE !== 'yahoo' && !!(c.apiKey && c.clientCode && c.mpin && c.totpSecret);
};
/** Angel One is used for NSE equities (Yahoo symbols ending in .NS). Everything else stays on Yahoo. */
export const supports = (symbol) => isEnabled() && /\.NS$/i.test(symbol);

// ---------------- TOTP (RFC 6238, SHA-1, 6 digits, 30 s) ----------------
function base32Decode(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of s.replace(/[\s=-]/g, '').toUpperCase()) {
    const v = A.indexOf(ch);
    if (v < 0) throw new Error('ANGEL_TOTP_SECRET must be the text key shown under the QR code (letters A-Z and digits 2-7 only).');
    bits += v.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}
export function totp(secret, now = Date.now()) {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(Math.floor(now / 30000)));
  const h = crypto.createHmac('sha1', base32Decode(secret)).update(buf).digest();
  const o = h[h.length - 1] & 15;
  const code = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(code % 1e6).padStart(6, '0');
}

// ---------------- session ----------------
function localNetwork() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list || []) if (i.family === 'IPv4' && !i.internal) return { ip: i.address, mac: i.mac && i.mac !== '00:00:00:00:00:00' ? i.mac : '02:00:00:00:00:00' };
  }
  return { ip: '127.0.0.1', mac: '02:00:00:00:00:00' };
}

class Session {
  constructor(apiKey) { this.apiKey = apiKey; this.jwt = null; this.jwtAt = 0; this.blockedUntil = 0; this.last = 0; this.chain = Promise.resolve(); this.loginP = null; }

  headers(withAuth) {
    const net = localNetwork(), c = cfg();
    const h = {
      'Content-Type': 'application/json', Accept: 'application/json', 'X-UserType': 'USER', 'X-SourceID': 'WEB',
      'X-ClientLocalIP': net.ip, 'X-ClientPublicIP': process.env.ANGEL_PUBLIC_IP || net.ip, 'X-MACAddress': net.mac, 'X-PrivateKey': this.apiKey,
    };
    if (withAuth) h.Authorization = `Bearer ${this.jwt}`;
    void c;
    return h;
  }

  throttle() {
    // Angel One limits requests per second; keep every call at least 350 ms apart.
    const run = this.chain.then(() => sleep(Math.max(0, this.last + 350 - Date.now()))).then(() => { this.last = Date.now(); });
    this.chain = run.catch(() => {});
    return run;
  }

  async login() {
    if (this.loginP) return this.loginP;
    this.loginP = (async () => {
      const c = cfg();
      const res = await fetch(`${BASE}/rest/auth/angelbroking/user/v1/loginByPassword`, {
        method: 'POST', headers: this.headers(false), signal: AbortSignal.timeout(12000),
        body: JSON.stringify({ clientcode: c.clientCode, password: c.mpin, totp: totp(c.totpSecret) }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j || j.status === false || j.status === 'false' || !j.data?.jwtToken) {
        this.blockedUntil = Date.now() + 5 * 60 * 1000; // never hammer a failing login: wrong attempts can lock the account
        throw new Error(`Angel One login failed: ${j?.message || res.status} (${j?.errorcode || 'no code'})`);
      }
      this.jwt = j.data.jwtToken; this.jwtAt = Date.now();
    })().finally(() => { this.loginP = null; });
    return this.loginP;
  }

  async call(urlPath, body, retry = true) {
    if (Date.now() < this.blockedUntil) throw new Error('Angel One temporarily paused after an error; using Yahoo Finance meanwhile.');
    if (!this.jwt || Date.now() - this.jwtAt > 6 * 3600e3) await this.login();
    await this.throttle();
    const res = await fetch(`${BASE}${urlPath}`, { method: 'POST', headers: this.headers(true), body: JSON.stringify(body), signal: AbortSignal.timeout(12000) });
    const j = await res.json().catch(() => null);
    const authError = res.status === 401 || ['AG8001', 'AG8002', 'AG8003', 'AB8050', 'AB8051'].includes(j?.errorcode);
    if (authError && retry) { this.jwt = null; return this.call(urlPath, body, false); }
    if (!res.ok || !j || j.status === false || j.status === 'false') {
      this.blockedUntil = Date.now() + 30 * 1000;
      throw new Error(`Angel One ${urlPath.split('/').filter(Boolean).pop()} failed: ${j?.message || res.status} (${j?.errorcode || res.status})`);
    }
    return j;
  }
}

let mainSession, histSession;
const sessions = () => {
  const c = cfg();
  mainSession ??= new Session(c.apiKey);
  histSession ??= c.histKey === c.apiKey ? mainSession : new Session(c.histKey);
  return { main: mainSession, hist: histSession };
};
export const testLogin = async () => { const { main } = sessions(); await main.login(); return true; };

// ---------------- instrument tokens ----------------
let scrips = null, scripsDay = null;
const today = () => new Date().toISOString().slice(0, 10);
async function loadScrips() {
  if (scrips && scripsDay === today()) return scrips;
  try {
    const cached = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    if (cached.day === today()) { scrips = new Map(cached.items); scripsDay = cached.day; return scrips; }
  } catch { /* no usable cache */ }
  const res = await fetch(SCRIP_URL, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new Error(`Angel One instrument list download failed (${res.status})`);
  const all = await res.json();
  const items = all.filter((i) => i.exch_seg === 'NSE' && /-(EQ|BE|SM|BZ)$/.test(i.symbol)).map((i) => [i.symbol, i.token]);
  scrips = new Map(items); scripsDay = today();
  try { fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true }); fs.writeFileSync(CACHE_FILE, JSON.stringify({ day: scripsDay, items })); } catch { /* cache is optional */ }
  return scrips;
}
export async function tokenFor(yahooSymbol) {
  const base = yahooSymbol.replace(/\.NS$/i, '').toUpperCase();
  const map = await loadScrips();
  for (const series of ['EQ', 'BE', 'SM', 'BZ']) {
    const t = map.get(`${base}-${series}`);
    if (t) return { token: t, tradingSymbol: `${base}-${series}` };
  }
  return null;
}

// ---------------- time helpers ----------------
/** Parses Angel One timestamps such as "09 Dec 2026 15:29:59" or "09-Dec-2026 15:29:59" as IST. */
function parseIst(s) {
  if (!s) return null;
  if (/[+-]\d\d:?\d\d$|Z$/.test(s)) { const t = Date.parse(s); return Number.isFinite(t) ? t : null; }
  const t = Date.parse(`${String(s).replace(/-/g, ' ')} GMT+0530`);
  return Number.isFinite(t) ? t : null;
}
const istParts = (ms) => { const d = new Date(ms + IST_MS); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), dow: d.getUTCDay(), mins: d.getUTCHours() * 60 + d.getUTCMinutes() }; };
const istStamp = (ms) => new Date(ms + IST_MS).toISOString().slice(0, 16).replace('T', ' ');

// ---------------- market data ----------------
/** Real-time quote, shaped like the Yahoo quote fields the rest of the app already uses. Returns null if the symbol is unsupported. */
export async function quote(yahooSymbol) {
  if (!supports(yahooSymbol)) return null;
  const inst = await tokenFor(yahooSymbol);
  if (!inst) return null;
  const j = await sessions().main.call('/rest/secure/angelbroking/market/v1/quote/', { mode: 'FULL', exchangeTokens: { NSE: [inst.token] } });
  const q = j.data?.fetched?.[0];
  if (!q) throw new Error(`Angel One returned no quote for ${inst.tradingSymbol}`);
  const t = parseIst(q.exchTradeTime) ?? Date.now();
  const p = istParts(Date.now());
  const inHours = p.dow >= 1 && p.dow <= 5 && p.mins >= 9 * 60 + 15 && p.mins <= 15 * 60 + 30;
  const pos = (x) => { const n = num(x); return n != null && n > 0 ? n : undefined; };
  const out = {
    regularMarketPrice: pos(q.ltp), regularMarketOpen: pos(q.open), regularMarketDayHigh: pos(q.high), regularMarketDayLow: pos(q.low),
    regularMarketPreviousClose: pos(q.close), regularMarketVolume: num(q.tradeVolume) ?? undefined, regularMarketTime: new Date(t),
    fiftyTwoWeekHigh: pos(q['52WeekHigh']), fiftyTwoWeekLow: pos(q['52WeekLow']),
    regularMarketChangePercent: num(q.percentChange) ?? undefined,
    exchangeDataDelayedBy: 0, marketState: inHours && Date.now() - t < 30 * 60e3 ? 'REGULAR' : 'CLOSED', _source: 'angel',
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}

/** 5-minute candles straight from the exchange feed, returned like the Yahoo helper: { meta, bars: [{t,o,h,l,c,v}] }. */
export async function candles(yahooSymbol, interval = 'FIVE_MINUTE', days = 8) {
  const inst = await tokenFor(yahooSymbol);
  if (!inst) throw new Error('Symbol not found in the Angel One instrument list');
  const now = Date.now();
  const j = await sessions().hist.call('/rest/secure/angelbroking/historical/v1/getCandleData', {
    exchange: 'NSE', symboltoken: inst.token, interval,
    fromdate: `${istStamp(now - days * 864e5).slice(0, 10)} 09:15`, todate: istStamp(now),
  });
  const bars = (j.data || []).map((r) => ({ t: Date.parse(r[0]), o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] || 0 }))
    .filter((b) => Number.isFinite(b.t) && b.c > 0 && b.h >= b.l).sort((a, b) => a.t - b.t);
  const p = istParts(now);
  const start = Date.UTC(p.y, p.m, p.d, 9, 15) - IST_MS;
  return { meta: { gmtoffset: 19800, regularMarketPrice: bars.at(-1)?.c, currentTradingPeriod: { regular: { start: new Date(start), end: new Date(start + 375 * 60e3) } } }, bars };
}
