# 📈 StockiesVision

**Search any stock. See the story behind the price.**

StockiesVision turns a company name into a full research page: live-style charts, 10,000-path price simulations, technical signals, financial statements and plain-English pros and cons, all with the numbers shown so you can check the proof yourself.

🔗 **Live demo:** [stockies-vision.app](https://stockies-vision.vercel.app)

> The backend runs on a free Render instance, so the very first search after a quiet period can take a few seconds to wake up.

---

## ✨ What you get

Type a company or ticker, flip between **Intraday** and **Long term**, and press **Research**.

Every result is split into its own box: **Price graph**, **Future simulation graph**, **Technical analysis**, **Fundamental analysis** and a **Prediction and proof** panel. Each graph has a **Graph / Table** switch (the same chart, in numbers), a chart-type switch and an Expand button.

### ⚡ Intraday mode
- Live 5-minute candles with previous close, open, high, low and close
- Auto-refresh every 20 seconds, with a countdown and a Refresh-now button
- A forecast built from **10,000 simulated paths** for the rest of the session

### 🏔️ Long-term mode
- Price history with 50 and 200-day averages (1M to 5Y)
- A **10,000-path one-year outlook**
- Pros and cons, each with the numbers behind it
- Profit and loss, cash flow and balance-sheet statements

### 📄 PDF reports
Both modes have a **Download PDF** button. Reports carry the StockiesVision name and logo, plus an "educational purposes only" warning on the first page and in every page footer.

---

## 🧮 Calculated, not just fetched

Free market-data feeds often block ratio endpoints when an app runs on a cloud host. So StockiesVision doesn't depend on them. When a ratio isn't supplied, the app **works it out itself** from company filings and price history:

| Figure | How it's calculated |
|---|---|
| Market cap | live price × shares outstanding |
| EPS (trailing) | trailing-12-month net income ÷ shares |
| P/E | live price ÷ EPS |
| Book value and P/B | equity ÷ shares, then price ÷ book value |
| Price / Sales | market cap ÷ trailing-12-month revenue |
| EV / EBITDA | (market cap + debt − cash) ÷ EBITDA |
| Dividend yield | dividends paid in the last 12 months ÷ live price |
| Earnings yield | EPS ÷ live price |
| Beta | stock vs. Nifty 50 daily returns over about two years (Indian symbols) |

If the data provider does return a figure, that figure is used. Anything that genuinely can't be calculated, such as **forward P/E and PEG** (they need analyst estimates), is shown as **n/a**. Nothing is guessed or made up.

---

## 🔍 Key figures and data accuracy

A **Key figures** panel sits under the price header in both modes and refreshes every 20 seconds.

- **LIVE values** are recomputed from the current price on every refresh: market cap, P/E, P/B, price/sales, EV/EBITDA, dividend and earnings yield, and position in the 52-week range. Changed tiles flash green or red.
- **Filing values** (revenue, income, EBITDA, assets, liabilities, equity, debt, cash and cash flows) use the **trailing 12 months** and the **latest quarter**, each labelled with its period. They only change when a company publishes a new report. No site updates them in real time.
- **AUM / NAV** appear for funds and ETFs. Operating companies show "Not applicable".

### ✅ Data checks
A built-in checklist (also included in the PDF) cross-verifies the feed: quote freshness, exchange delay, previous close vs. the last daily bar, OHLC consistency, live P/E vs. the provider's P/E, market cap vs. price × shares, balance-sheet identity, currency mismatches and the age of the latest filing.

### ⏱️ About "real-time"
Prices come from Yahoo Finance's free feed. The app shows exactly what the feed reports (Live, or "Delayed ~N min", plus the quote timestamp) and warns if a quote is more than 20 minutes old while the market is open. The forming 5-minute candle is aligned to the live quote so the chart and headline price agree. A free feed cannot promise tick-by-tick exchange accuracy. To change the data source, edit `server/src/services/market.js`; the rest of the app stays the same.

---

## 🎲 How the 10,000 simulations work

Each run picks its own look-back window, volatility model, indicator settings, drift model and shock distribution. It forms a bullish, bearish or neutral reading, then simulates a price path. The UI shows percentile bands, sample paths, the vote count and outcome probabilities.

**The proof** is the indicator values, the simulation statistics and a backtest of the daily rules. Nothing here can guarantee a price.

---

## 🛠️ Tech stack

| Layer | Technology |
|---|---|
| Frontend | React + Vite |
| Backend | Node.js + Express |
| Market data | Yahoo Finance (no key needed) |
| Reports | PDFKit |
| AI summary (optional) | Google Gemini |
| Hosting | Vercel (frontend) + Render (backend) |

---

## 🚀 Run it locally (Node 20+)

```bash
npm run install:all
cp server/.env.example server/.env     # optional: paste GEMINI_API_KEY
npm run dev:server                     # terminal 1
npm run dev:client                     # terminal 2
```

Open [http://StockiesVision.app](http://localhost:5173). Names and tickers both work: `Reliance`, `TCS`, `INFY.NS`, `TCS.BO`, `AAPL`.

---

## ☁️ Deploy it

| Part | Platform | Settings |
|---|---|---|
| Frontend | Vercel | Framework: Vite, root directory: `client` |
| Backend | Render | Root directory: `server`, build: `npm ci`, start: `npm start` |

Environment variables for the Render backend:

```
FRONTEND_URL=https://your-app.vercel.app
GEMINI_API_KEY=your_key        # optional
```

`FRONTEND_URL` must match your Vercel address exactly, or the browser will block requests (CORS). Keep `.env` files private and never commit them.

---

## 🤖 Gemini (optional)

Adds a plain-English summary to long-term results. Get a free key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey). It is separate from the Gemini app subscription.

---

## 🗂️ Project layout

```
client/public/            logo files
client/src/components/    SearchConsole, PriceBox, ForecastBox, TechnicalBox, FundamentalBox, PredictionBox, views
server/src/analysis/      indicators, 10,000-run simulation, backtest, intraday + long-term builders
server/src/services/      market.js (data source + manual calculations), pdf.js (reports), gemini.js
server/assets/            logo used in PDFs
```

---

⚠️ **For education only. Not investment advice.** Markets can move against any model. Verify numbers with company filings and talk to a SEBI-registered advisor before investing.
