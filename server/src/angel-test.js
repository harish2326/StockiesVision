// Run: npm run angel:test   (from the server folder). Checks each Angel One step and tells you which one failed.
import 'dotenv/config';
import { isEnabled, testLogin, tokenFor, quote, candles } from './services/angel.js';

const step = async (name, fn) => {
  try { const r = await fn(); console.log(`OK    ${name}`, r ?? ''); return true; }
  catch (e) { console.log(`FAIL  ${name}: ${e.message}`); return false; }
};

if (!isEnabled()) {
  console.log('Angel One is not enabled. Fill ANGEL_API_KEY, ANGEL_CLIENT_CODE, ANGEL_MPIN and ANGEL_TOTP_SECRET in server/.env (and do not set DATA_SOURCE=yahoo).');
  process.exit(1);
}
const sym = process.argv[2] || 'TCS.NS';
if (await step('Login (client code + MPIN + TOTP)', () => testLogin())) {
  await step(`Instrument token for ${sym}`, async () => JSON.stringify(await tokenFor(sym)));
  await step(`Real-time quote for ${sym}`, async () => { const q = await quote(sym); return `price ${q.regularMarketPrice}, prev close ${q.regularMarketPreviousClose}, day ${q.regularMarketDayLow}-${q.regularMarketDayHigh}, volume ${q.regularMarketVolume}`; });
  await step(`5-minute candles for ${sym}`, async () => { const r = await candles(sym); const b = r.bars.at(-1); return `${r.bars.length} bars, latest ${new Date(b.t).toISOString()} close ${b.c}`; });
}
