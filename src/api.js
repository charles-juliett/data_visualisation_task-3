import { BINANCE_KLINES, FREEGOLD_CSV_URL, GOLD_SOURCE, START_DATE } from "./config.js";

// Daily closing prices from Binance. One request returns at most 1000 candles, so we page through.
async function fetchBinanceDaily(symbol) {
  const points = [];
  let start = START_DATE;
  for (;;) {
    const url = `${BINANCE_KLINES}?symbol=${symbol}&interval=1d&limit=1000&startTime=${start}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not load ${symbol} (HTTP ${res.status}).`);
    const rows = await res.json();
    if (rows.length === 0) break;
    for (const r of rows) {
      // r[0] = open time (ms), r[4] = close price
      points.push({ date: new Date(r[0]).toISOString().slice(0, 10), close: Number(r[4]) });
    }
    if (rows.length < 1000) break;
    start = rows[rows.length - 1][0] + 1;
  }
  return points;
}

// CSV with the columns: date,price,currency
async function fetchFreeGoldCsv() {
  const res = await fetch(FREEGOLD_CSV_URL);
  if (!res.ok) throw new Error(`Could not load the gold CSV (HTTP ${res.status}).`);
  const text = await res.text();
  const startISO = new Date(START_DATE).toISOString().slice(0, 10);
  return text
    .trim()
    .split("\n")
    .slice(1)
    .map(line => line.split(","))
    .filter(([date, price]) => date >= startISO && Number.isFinite(Number(price)))
    .map(([date, price]) => ({ date, close: Number(price) }));
}

// Small cache so the data is downloaded once per day
function cached(key, loader) {
  return async () => {
    const today = new Date().toISOString().slice(0, 10);
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved && saved.day === today) return saved.data;
    } catch (e) { /* ignore */ }
    const data = await loader();
    try { localStorage.setItem(key, JSON.stringify({ day: today, data })); } catch (e) { /* ignore */ }
    return data;
  };
}

export const loadBitcoin = cached("btc-daily", () => fetchBinanceDaily("BTCUSDT"));
export const loadGold = cached(`gold-daily-${GOLD_SOURCE}`, () =>
  GOLD_SOURCE === "freegoldapi" ? fetchFreeGoldCsv() : fetchBinanceDaily("PAXGUSDT")
);

/* ---------- Candlesticks and live price ---------- */
import { BINANCE_TICKER } from "./config.js";

// Latest candles for a timeframe (1h, 4h, 1d, 1w). The last candle is still forming.
export async function fetchCandles(symbol, interval, limit = 300) {
  const res = await fetch(`${BINANCE_KLINES}?symbol=${symbol}&interval=${interval}&limit=${limit}`);
  if (!res.ok) throw new Error(`Could not load ${symbol} candles (HTTP ${res.status}).`);
  const rows = await res.json();
  return rows.map(r => ({
    time: new Date(r[0]),
    open: Number(r[1]), high: Number(r[2]), low: Number(r[3]), close: Number(r[4])
  }));
}

// Current price and 24 hour statistics
export async function fetchTicker(symbol) {
  const res = await fetch(`${BINANCE_TICKER}?symbol=${symbol}`);
  if (!res.ok) throw new Error(`Could not load the ${symbol} price (HTTP ${res.status}).`);
  const t = await res.json();
  return {
    price: Number(t.lastPrice),
    change: Number(t.priceChangePercent) / 100,
    high: Number(t.highPrice),
    low: Number(t.lowPrice)
  };
}
