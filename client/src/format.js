export const fmt = (n, d = 2) =>
  n == null || !Number.isFinite(n) ? 'n/a' : n.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (n, d = 1) => (n == null || !Number.isFinite(n) ? 'n/a' : `${(n * 100).toFixed(d)}%`);
export const signed = (n, d = 2) => (n == null ? 'n/a' : `${n >= 0 ? '+' : ''}${fmt(n, d)}`);

export function big(n, currency) {
  if (n == null || !Number.isFinite(n)) return 'n/a';
  const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (currency === 'INR') {
    if (a >= 1e7) return `${s}₹${(a / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 2 })} Cr`;
    if (a >= 1e5) return `${s}₹${(a / 1e5).toFixed(2)} L`;
    return `${s}₹${a.toFixed(0)}`;
  }
  const sym = currency === 'USD' ? '$' : currency ? `${currency} ` : '';
  if (a >= 1e12) return `${s}${sym}${(a / 1e12).toFixed(2)}T`;
  if (a >= 1e9) return `${s}${sym}${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${s}${sym}${(a / 1e6).toFixed(2)}M`;
  return `${s}${sym}${a.toFixed(0)}`;
}
export const money = (n, currency) => (currency === 'INR' ? '₹' : currency === 'USD' ? '$' : '') + fmt(n);
export const shortDate = (t) => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' });
export const clockTime = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-IN') : '');
export const mon = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : 'n/a');
