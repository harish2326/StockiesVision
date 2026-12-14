# StockiesVision

Search a company, flip between **Intraday** and **Long term**, press **Research**.

Every result is split into separate boxes: **Price graph**, **Future simulation graph**, **Technical analysis**, **Fundamental analysis**, plus a **Prediction and proof** panel. Each graph has a small **Graph / Table** switch (table = the same chart in numbers), a chart-type switch and an Expand button.

- **Intraday**: live 5-minute candles, previous close / open / high / low / close, an auto-refresh switch (every 20 seconds, with countdown and a Refresh-now button), and a forecast from 10,000 simulated paths for the rest of the session.
- **Long term**: price history with 50/200-day averages (1M to 5Y), a 10,000-path one-year outlook, pros and cons with the numbers behind each, profit and loss, cash flow and balance-sheet statements.
- **PDF**: both modes have a **Download PDF** button. Reports carry the StockiesVision name and logo, and an "educational purposes only" warning on the first page and in every page footer.

Stack: React (Vite) + Express, Yahoo Finance data (no key), PDFKit, optional Gemini summary.

## Run it (Node 20+)

```bash
npm run install:all
cp server/.env.example server/.env     # optional: paste GEMINI_API_KEY
npm run dev:server                     # terminal 1
npm run dev:client                     # terminal 2
```

Open [http://stockiesVision.com](https://stockies-vision.vercel.app/) Names or tickers work: `Reliance`, `TCS`, `INFY.NS`, `TCS.BO`, `AAPL`.

## Key figures and data accuracy

A **Key figures** panel sits under the price header in both modes and refreshes every 20 seconds:

- **LIVE values** are recomputed from the current price on every refresh: market cap, trailing and forward P/E, P/B, price/sales, EV/EBITDA, dividend and earnings yield, position in the 52-week range. Changed tiles flash green or red.
- **Filing values** (revenue, gross/operating/other/net income, EBITDA, total assets, liabilities, equity, debt, cash, operating/investing/financing/free cash flow, capex) use the **trailing 12 months** and the **latest quarter**, each labelled with its period. These can only change when a company publishes a new report; no site updates them in real time.
- **AUM / NAV** appear for funds and ETFs. Operating companies show "Not applicable".
- Long-term ratios (margins, ROE, debt/equity, cash conversion, other-income share) now use TTM and latest-quarter data instead of only the last fiscal year.

**Data checks** (button on the panel and a section in the PDF) cross-verify the feed: quote freshness, exchange delay, quote vs chart price, previous close vs the last daily bar, OHLC consistency, live P/E vs the provider's P/E, market cap vs price x shares, balance-sheet identity, currency mismatch (e.g. US-listed companies reporting in another currency), and how old the latest filing is.

## About "real-time" accuracy

Prices come from Yahoo Finance's free feed. The app shows what that feed reports (Live, or "Delayed ~N min" using the exchange delay flag, plus the quote timestamp) and warns if a quote is more than 20 minutes old while the market is open. The forming 5-minute candle is aligned to the live quote so chart and headline price agree. A free feed cannot guarantee tick-by-tick exchange accuracy. For that, plug a broker API (Zerodha Kite Connect, Upstox, Angel One SmartAPI) into `server/src/services/market.js`; the rest of the app does not change.

## Angel One setup (optional, exchange real-time NSE prices)

With Angel One configured, **NSE stocks (symbols ending `.NS`) use Angel One for the live price, open/high/low, previous close, volume and 5-minute candles**. Yahoo still supplies fundamentals, daily history, and every non-NSE symbol. If Angel One is off or fails, the app falls back to Yahoo automatically. Only market data is requested; the app never places orders.

1. **Angel One account.** You need an Angel One trading/demat account (free to open). Note your **client code** (login ID, e.g. `A123456`) and your **MPIN** (the PIN you use in the app).
2. **SmartAPI sign-up.** Go to https://smartapi.angelone.in, click Sign up, and use your email and client ID. Verify the email.
3. **Create an app.** Log in, open *My Profile -> Create an App*. Type: **Trading APIs**. Name: `StockiesVision`. Redirect URL and postback URL: `https://127.0.0.1`. Enter your client code and create it. Copy the **API key** (the secret key is not needed).
4. **Enable TOTP.** Open https://smartapi.angelone.in/enable-totp, enter client ID, MPIN and the OTP sent to you. A QR code and a **text key** appear. Copy the text key (letters and digits under the QR). It is *not* the API secret. Optionally scan the QR in Google Authenticator too.
5. **Fill `server/.env`:**
   ```
   ANGEL_API_KEY=your_api_key
   ANGEL_CLIENT_CODE=A123456
   ANGEL_MPIN=1234
   ANGEL_TOTP_SECRET=the_text_key_under_the_QR
   ```
6. **Test it:** `cd server && npm run angel:test`. It prints OK or FAIL for login, instrument token, real-time quote and candles. Fix any FAIL before continuing.
7. **Run the app.** The server log says `Angel One on`, and the header of each result shows `Source: Angel One SmartAPI (exchange real-time)`. The Key figures > Data checks list also compares Angel One with Yahoo as a second-source check.

Troubleshooting: *Invalid TOTP* means a wrong secret (use the key under the QR) or a wrong PC clock (turn on automatic time). *Invalid password/login failed* usually means the MPIN, not the web password. A candles error mentioning access can mean your key lacks historical access: create a second app of type **Historical Data** and put its key in `ANGEL_HIST_API_KEY`. After a failed login the app waits 5 minutes before trying again, to avoid locking your account. Keep `server/.env` private and never commit it. Set `DATA_SOURCE=yahoo` to switch Angel One off.

## How the 10,000 simulations work

Each run draws its own look-back window, volatility model, indicator settings, drift model and shock distribution, forms a bullish/bearish/neutral reading and simulates a price path. The UI shows percentile bands, sample paths, the vote count and outcome probabilities. Proof = indicator values, simulation statistics and a backtest of the daily rules. Nothing here can guarantee a price.

## Gemini

Optional. Adds a plain-English summary to long-term results. Free key: https://aistudio.google.com/apikey (separate from the Gemini app subscription).

## Layout

```
client/public/            logo files
client/src/components/    SearchConsole, PriceBox, ForecastBox, TechnicalBox, FundamentalBox, PredictionBox, views
server/src/analysis/      indicators, 10,000-run simulation, backtest, intraday + long-term builders
server/src/services/      market.js (data source), pdf.js (reports), gemini.js
server/assets/            logo used in PDFs
```

For education only. Not investment advice.
