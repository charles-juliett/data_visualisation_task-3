// Where the data comes from.
// Gold source options:
//   "paxg"         PAX Gold (PAXG/USDT) from Binance. A token backed by physical gold, so its price
//                  follows the gold price. Same API as Bitcoin, trades every day. Works out of the box.
//   "freegoldapi"  Open gold price dataset (CSV with columns date,price,currency).
//                  Check the exact file URL on https://freegoldapi.com and put it in FREEGOLD_CSV_URL.
export const GOLD_SOURCE = "paxg";

export const BINANCE_KLINES = "https://data-api.binance.vision/api/v3/klines";
export const FREEGOLD_CSV_URL = "https://freegoldapi.com/data/latest.csv";

// First day to load (UTC)
export const START_DATE = Date.UTC(2020, 0, 1);

// Live market view (candlesticks and current price). Always Binance, even if GOLD_SOURCE is "freegoldapi",
// because candlesticks need open, high, low and close values.
export const BINANCE_TICKER = "https://data-api.binance.vision/api/v3/ticker/24hr";
export const BTC_SYMBOL = "BTCUSDT";
export const GOLD_SYMBOL = "PAXGUSDT";
export const LIVE_REFRESH_MS = 10000;
