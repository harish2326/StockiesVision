export function Card({ title, sub, actions, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      <header className="card-head">
        <div>
          <h3>{title}</h3>
          {sub && <p className="card-sub">{sub}</p>}
        </div>
        {actions && <div className="card-actions">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

export function Segmented({ value, onChange, options, label }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const GRAPH_TABLE = [{ value: 'graph', label: 'Graph' }, { value: 'table', label: 'Table' }];

export function ViewToggle({ value, onChange }) {
  return <Segmented value={value} onChange={onChange} options={GRAPH_TABLE} label="Show as graph or table" />;
}

export function ExpandButton({ tall, onClick }) {
  return <button type="button" className="ghost-btn" onClick={onClick} aria-pressed={tall}>{tall ? 'Shrink' : 'Expand'}</button>;
}

export const leanName = (b) => (b > 0 ? 'Bullish' : b < 0 ? 'Bearish' : 'Neutral');
export const leanClass = (b) => (b > 0 ? 'up' : b < 0 ? 'down' : 'flat');
export const biasClass = (label) => (label === 'Bullish' ? 'up' : label === 'Bearish' ? 'down' : 'flat');

export function Meter({ value, tone }) {
  return <div className={`meter ${tone || ''}`}><i style={{ width: `${Math.max(0, Math.min(1, value ?? 0)) * 100}%` }} /></div>;
}
