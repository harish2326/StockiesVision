export const UP = '#0BA85A', DOWN = '#E0342B', INK = '#101413', MUTE = '#5E6B64', GRID = '#E6EBE7', AMBER = '#B7791F';
export const axisTick = { fontSize: 11, fill: MUTE };

/** Candlestick shape for a Bar whose dataKey is [low, high]. */
export function Candle({ x, y, width, height, payload }) {
  if (!payload || payload.o == null || !Number.isFinite(y) || !Number.isFinite(height)) return null;
  const { o, c, h, l } = payload;
  const color = c >= o ? UP : DOWN;
  const k = h === l ? 0 : height / (h - l);
  const top = y + (h - Math.max(o, c)) * k;
  const bodyH = Math.max(1.2, Math.abs(o - c) * k);
  const cx = x + width / 2;
  return (
    <g>
      <line x1={cx} x2={cx} y1={y} y2={y + height} stroke={color} strokeWidth={1.2} />
      <rect x={x + 0.5} y={top} width={Math.max(1.5, width - 1)} height={bodyH} fill={color} />
    </g>
  );
}
