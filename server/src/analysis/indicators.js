export const last = (a) => a[a.length - 1];
export const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
export function stdev(a) {
  if (a.length < 2) return 0;
  const m = avg(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length);
}
const nulls = (n) => new Array(n).fill(null);

export function sma(v, p) {
  const out = nulls(v.length);
  let s = 0;
  for (let i = 0; i < v.length; i++) {
    s += v[i];
    if (i >= p) s -= v[i - p];
    if (i >= p - 1) out[i] = s / p;
  }
  return out;
}

export function ema(v, p) {
  const out = nulls(v.length);
  if (v.length < p) return out;
  const k = 2 / (p + 1);
  let e = avg(v.slice(0, p));
  out[p - 1] = e;
  for (let i = p; i < v.length; i++) {
    e = v[i] * k + e * (1 - k);
    out[i] = e;
  }
  return out;
}

/** Wilder RSI */
export function rsi(v, p = 14) {
  const out = nulls(v.length);
  if (v.length <= p) return out;
  let g = 0, l = 0;
  for (let i = 1; i <= p; i++) {
    const d = v[i] - v[i - 1];
    if (d >= 0) g += d; else l -= d;
  }
  g /= p; l /= p;
  out[p] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  for (let i = p + 1; i < v.length; i++) {
    const d = v[i] - v[i - 1];
    g = (g * (p - 1) + Math.max(d, 0)) / p;
    l = (l * (p - 1) + Math.max(-d, 0)) / p;
    out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }
  return out;
}

export function macd(v, fast = 12, slow = 26, sig = 9) {
  const ef = ema(v, fast), es = ema(v, slow);
  const line = v.map((_, i) => (ef[i] != null && es[i] != null ? ef[i] - es[i] : null));
  const start = line.findIndex((x) => x != null);
  const signal = nulls(v.length);
  if (start >= 0) ema(line.slice(start), sig).forEach((x, i) => (signal[start + i] = x));
  const hist = line.map((x, i) => (x != null && signal[i] != null ? x - signal[i] : null));
  return { line, signal, hist };
}

export function bollinger(v, p = 20, k = 2) {
  const mid = sma(v, p);
  const upper = nulls(v.length), lower = nulls(v.length);
  for (let i = p - 1; i < v.length; i++) {
    const sd = stdev(v.slice(i - p + 1, i + 1));
    upper[i] = mid[i] + k * sd;
    lower[i] = mid[i] - k * sd;
  }
  return { mid, upper, lower };
}

export function atr(h, l, c, p = 14) {
  const out = nulls(c.length);
  if (c.length <= p) return out;
  const tr = c.map((_, i) => (i === 0 ? h[0] - l[0] : Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]))));
  let a = avg(tr.slice(1, p + 1));
  out[p] = a;
  for (let i = p + 1; i < c.length; i++) {
    a = (a * (p - 1) + tr[i]) / p;
    out[i] = a;
  }
  return out;
}

export function stochastic(h, l, c, p = 14, d = 3) {
  const k = nulls(c.length);
  for (let i = p - 1; i < c.length; i++) {
    const hh = Math.max(...h.slice(i - p + 1, i + 1));
    const ll = Math.min(...l.slice(i - p + 1, i + 1));
    k[i] = hh === ll ? 50 : ((c[i] - ll) / (hh - ll)) * 100;
  }
  const dArr = nulls(c.length);
  for (let i = p - 1 + d - 1; i < c.length; i++) dArr[i] = avg(k.slice(i - d + 1, i + 1));
  return { k, d: dArr };
}

export function vwap(bars) {
  let pv = 0, vol = 0;
  for (const b of bars) {
    const tp = (b.h + b.l + b.c) / 3;
    pv += tp * b.v;
    vol += b.v;
  }
  return vol > 0 ? pv / vol : null;
}

export function maxDrawdown(c) {
  let peak = -Infinity, dd = 0;
  for (const x of c) {
    peak = Math.max(peak, x);
    dd = Math.min(dd, x / peak - 1);
  }
  return dd;
}

export function pivots(h, l, c) {
  const P = (h + l + c) / 3;
  return { P, R1: 2 * P - l, S1: 2 * P - h, R2: P + (h - l), S2: P - (h - l) };
}
