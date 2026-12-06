# Gold vs Bitcoin

Starter for the data visualisation project: an interactive comparison of gold and Bitcoin.
React (Vite) and D3.js.

## Run

```
npm install
npm run dev
```

Open the address that Vite prints (usually http://localhost:5173).

## What it shows

- Live candlestick charts (TradingView and MetaTrader style) of Bitcoin and gold at their real market prices,
  with timeframes 1H, 4H, 1D and 1W, a crosshair with open, high, low and close, the current price,
  the 24 hour change, and an automatic refresh every 10 seconds
- Paper trading bot: moving average crossover or RSI strategy, backtest on the last 1000 candles compared with buy and hold, and a live bot that trades with pretend money at real prices (stop-loss, fees, trade log)
- Analysis period buttons (3 months to all data); every chart and number below follows the choice
- Summary cards: total return, yearly volatility, biggest drop
- Rolling volatility (30, 60 or 90 day window)
- Drawdown chart
- Rolling correlation of daily returns
- Weekly returns scatter plot with a trend line and r squared
- "What if I invested" calculator

## Data

- Bitcoin: Binance public market data API (BTC/USDT daily candles)
- Candlesticks and live prices always come from Binance (BTC/USDT and PAXG/USDT).
- Gold for the analysis charts: PAX Gold (PAXG/USDT) from Binance, a token backed by physical gold, by default.
  To use an open gold price dataset instead, set `GOLD_SOURCE` to "freegoldapi" in `src/config.js`
  and check the CSV address in `FREEGOLD_CSV_URL`.

## Deploy

`npm run build` creates the `dist` folder, which can be published with GitHub Pages.

## Trading bot

The bot is a paper trader: it never connects to an exchange account and never needs an API key.
It checks the live price every 10 seconds, acts when a candle closes with a signal, and keeps its state in the browser,
so the page must stay open while it runs. To trade real money later, the order code would need to run on a server
(never put exchange keys in a browser app) and should be tested first on the exchange's test network.
