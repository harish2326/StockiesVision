// ASCII-only output on purpose: the PDF uses the built-in Helvetica font.
export const cur = (c) => ({ INR: 'Rs.', USD: '$', EUR: 'EUR ', GBP: 'GBP ' }[c] ?? (c ? c + ' ' : ''));

export function fmtNum(n, d = 2) {
  if (n == null || !Number.isFinite(n)) return 'n/a';
  return n.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
}
export const pct = (n, d = 1) => (n == null || !Number.isFinite(n) ? 'n/a' : `${(n * 100).toFixed(d)}%`);

/** Big money values: Crore/Lakh for INR, B/M for everything else. */
export function fmtBig(n, currency) {
  if (n == null || !Number.isFinite(n)) return 'n/a';
  const a = Math.abs(n);
  const s = n < 0 ? '-' : '';
  const c = cur(currency);
  if (currency === 'INR') {
    if (a >= 1e7) return `${s}${c}${(a / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 2 })} Cr`;
    if (a >= 1e5) return `${s}${c}${(a / 1e5).toFixed(2)} L`;
    return `${s}${c}${a.toFixed(0)}`;
  }
  if (a >= 1e12) return `${s}${c}${(a / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `${s}${c}${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${s}${c}${(a / 1e6).toFixed(2)}M`;
  return `${s}${c}${a.toFixed(0)}`;
}

export const toIso = (v) => (v == null ? null : new Date(v instanceof Date ? v : v < 1e12 ? v * 1000 : v).toISOString());
