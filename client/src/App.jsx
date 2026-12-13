import { useState } from 'react';
import SearchConsole from './components/SearchConsole.jsx';
import IntradayView from './components/IntradayView.jsx';
import LongTermView from './components/LongTermView.jsx';

// Decorative candles for the hero (fixed values so it never shifts between renders)
const ART = [[40, 70, 52, 62, 1], [55, 85, 60, 78, 1], [48, 80, 70, 54, 0], [38, 66, 44, 60, 1], [30, 62, 58, 36, 0], [42, 78, 50, 72, 1], [58, 92, 66, 86, 1], [52, 90, 84, 60, 0], [36, 70, 42, 64, 1], [26, 60, 52, 32, 0], [34, 72, 40, 66, 1], [46, 88, 54, 82, 1], [60, 100, 70, 94, 1]];
function HeroArt() {
  return (
    <svg className="hero-art" viewBox="0 0 390 130" aria-hidden="true" preserveAspectRatio="xMaxYMid meet">
      {ART.map(([lo, hi, a, b, up], i) => {
        const x = 14 + i * 29, top = 130 - Math.max(a, b), h = Math.abs(a - b) + 4;
        return (
          <g key={i} stroke={up ? '#0BA85A' : '#E0342B'} fill={up ? '#0BA85A' : '#E0342B'}>
            <line x1={x} x2={x} y1={130 - hi} y2={130 - lo} strokeWidth="2" />
            <rect x={x - 7} y={top} width="14" height={h} rx="1.5" />
          </g>
        );
      })}
    </svg>
  );
}

export default function App() {
  const [mode, setMode] = useState('intraday');
  const [target, setTarget] = useState(null);

  return (
    <>
      <header className="nav">
        <div className="nav-in">
          <a className="brand" href="/" aria-label="StockiesVision home">
            <img src="/logo-mark.png" alt="" width="40" height="41" />
            <span>Stockies<b>Vision</b></span>
          </a>
          <span className="nav-note">For educational purposes only</span>
        </div>
      </header>

      <main className="app">
        <section className={target ? 'hero compact' : 'hero'}>
          {!target && <HeroArt />}
          {!target && (
            <div className="hero-copy">
              <h1>See the whole stock before you invest.</h1>
              <p>Live price, a 10,000-path forecast, technical signals and fundamentals for NSE, BSE and global shares. One search, one report you can download.</p>
            </div>
          )}
          <SearchConsole mode={mode} onMode={setMode} onResearch={setTarget} compact={!!target} />
        </section>

        {target && mode === 'intraday' && <IntradayView key={`i-${target.symbol}`} symbol={target.symbol} />}
        {target && mode === 'longterm' && <LongTermView key={`l-${target.symbol}`} symbol={target.symbol} />}

        <footer className="foot">
          <b>StockiesVision</b> is built for learning. Nothing here is investment advice or a recommendation to buy or sell. Data comes from a free public source and may be delayed or incomplete.
          Markets carry risk; verify with official filings and speak to a SEBI-registered advisor before investing.
        </footer>
      </main>
    </>
  );
}
