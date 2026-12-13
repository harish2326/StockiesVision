import { useEffect, useRef, useState } from 'react';
import { searchCompanies } from '../api.js';

const MODES = [{ value: 'intraday', label: 'Intraday' }, { value: 'longterm', label: 'Long term' }];

export default function SearchConsole({ mode, onMode, onResearch, compact }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState([]);
  const [picked, setPicked] = useState(null);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (picked || q.trim().length < 2) { setItems([]); return undefined; }
    setBusy(true);
    let stale = false;
    const id = setTimeout(async () => {
      try { const r = await searchCompanies(q.trim()); if (!stale) { setItems(r); setActive(0); setOpen(true); } }
      catch { if (!stale) setItems([]); }
      finally { if (!stale) setBusy(false); }
    }, 250);
    return () => { stale = true; clearTimeout(id); };
  }, [q, picked]);

  useEffect(() => {
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const choose = (c) => { setPicked(c); setQ(c.name); setOpen(false); setItems([]); };
  const research = (c) => {
    const target = c ?? picked ?? items[active] ?? (q.trim() ? { symbol: q.trim().toUpperCase().replace(/\s+/g, ''), name: q.trim() } : null);
    if (!target) return;
    if (!picked) choose(target);
    onResearch(target);
  };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(items.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); research(open && items[active] ? items[active] : undefined); }
    else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div className={compact ? 'console compact' : 'console'}>
      <div className="mode-toggle" data-mode={mode} role="radiogroup" aria-label="Analysis type">
        <i className="thumb" aria-hidden="true" />
        {MODES.map((m) => (
          <button key={m.value} type="button" role="radio" aria-checked={mode === m.value} onClick={() => onMode(m.value)}>{m.label}</button>
        ))}
      </div>

      <div className="search" ref={box}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M13 13l4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setPicked(null); }}
          onFocus={() => items.length && setOpen(true)}
          onKeyDown={onKey}
          placeholder="Search a company, e.g. Reliance, TCS, Infosys, Apple"
          aria-label="Company name"
          aria-autocomplete="list"
          autoComplete="off"
        />
        {busy && <span className="search-busy">Searching...</span>}
        {open && items.length > 0 && (
          <ul className="search-list" role="listbox">
            {items.map((c, i) => (
              <li key={c.symbol} role="option" aria-selected={i === active} className={i === active ? 'on' : ''} onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); choose(c); }}>
                <span className="s-name">{c.name}</span>
                <span className="s-meta"><b>{c.symbol}</b>{c.exchange}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <button type="button" className="research" onClick={() => research()} disabled={!q.trim()}>Research</button>
    </div>
  );
}
