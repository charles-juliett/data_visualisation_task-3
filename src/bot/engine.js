// Trading logic shared by the backtest and the live paper bot.
// Long only: the bot buys with all of its cash, and sells everything. No real money is ever used.

export const DEFAULT_CONFIG = {
  asset: "btc",          // "btc" or "gold"
  interval: "1h",        // candle size the strategy looks at
  strategy: "sma",       // "sma" or "rsi"
  fast: 10, slow: 30,    // moving average lengths
  rsiPeriod: 14, rsiLow: 30, rsiHigh: 70,
  startCash: 10000,      // starting balance in US dollars
  feePct: 0.1,           // fee per trade, in percent
  stopLossPct: 2         // sell if the price falls this much below the buy price (0 = off)
};

/* ---------- Indicators ---------- */
export function sma(values, n) {
  const out = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= n) sum -= values[i - n];
    out.push(i >= n - 1 ? sum / n : null);
  }
  return out;
}

// Relative Strength Index with Wilder smoothing
export function rsi(values, n) {
  const out = Array(values.length).fill(null);
  if (values.length <= n) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = values[i] - values[i - 1];
    if (d >= 0) gain += d; else loss -= d;
  }
  gain /= n; loss /= n;
  out[n] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = n + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    gain = (gain * (n - 1) + Math.max(d, 0)) / n;
    loss = (loss * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

/* ---------- Signals ---------- */
// One entry per candle: "buy", "sell" or null
export function signals(cfg, closes) {
  const out = Array(closes.length).fill(null);
  if (cfg.strategy === "rsi") {
    const r = rsi(closes, cfg.rsiPeriod);
    for (let i = 0; i < closes.length; i++) {
      if (r[i] === null) continue;
      if (r[i] < cfg.rsiLow) out[i] = "buy";
      else if (r[i] > cfg.rsiHigh) out[i] = "sell";
    }
    return out;
  }
  // moving average crossover: buy when the fast average crosses above the slow one, sell when it crosses below
  const f = sma(closes, cfg.fast);
  const s = sma(closes, cfg.slow);
  for (let i = 1; i < closes.length; i++) {
    if (f[i] === null || s[i] === null || f[i - 1] === null || s[i - 1] === null) continue;
    if (f[i - 1] <= s[i - 1] && f[i] > s[i]) out[i] = "buy";
    else if (f[i - 1] >= s[i - 1] && f[i] < s[i]) out[i] = "sell";
  }
  return out;
}

/* ---------- Paper account ---------- */
export const newAccount = cash => ({ cash, units: 0, entry: null, cost: 0, trades: [] });
export const equityOf = (acc, price) => acc.cash + acc.units * price;

function sellAll(acc, price, time, reason, fee) {
  const proceeds = acc.units * price * (1 - fee);
  const trade = { time, side: "SELL", price, qty: acc.units, pnl: proceeds - acc.cost, reason };
  return { cash: proceeds, units: 0, entry: null, cost: 0, trades: [...acc.trades, trade] };
}

// Apply one decision. `low` is the candle low (backtest only); live trading passes the current price.
export function step(acc, { signal, price, low, time }, cfg) {
  const fee = cfg.feePct / 100;
  if (acc.units > 0 && cfg.stopLossPct > 0) {
    const stop = acc.entry * (1 - cfg.stopLossPct / 100);
    if ((low ?? price) <= stop) return sellAll(acc, low === undefined ? price : stop, time, "Stop-loss", fee);
  }
  if (signal === "buy" && acc.units === 0 && acc.cash > 0) {
    const qty = (acc.cash * (1 - fee)) / price;
    const trade = { time, side: "BUY", price, qty, pnl: null, reason: "Signal" };
    return { cash: 0, units: qty, entry: price, cost: acc.cash, trades: [...acc.trades, trade] };
  }
  if (signal === "sell" && acc.units > 0) return sellAll(acc, price, time, "Signal", fee);
  return acc;
}

/* ---------- Backtest on past candles ---------- */
export function backtest(candles, cfg) {
  const closes = candles.map(c => c.close);
  const sig = signals(cfg, closes);
  let acc = newAccount(cfg.startCash);
  const equity = [], hold = [];
  let peak = cfg.startCash, maxDrawdown = 0;
  candles.forEach((c, i) => {
    acc = step(acc, { signal: sig[i], price: c.close, low: c.low, time: c.time }, cfg);
    const value = equityOf(acc, c.close);
    equity.push({ date: c.time, value });
    hold.push({ date: c.time, value: (cfg.startCash / candles[0].close) * c.close });
    peak = Math.max(peak, value);
    maxDrawdown = Math.min(maxDrawdown, value / peak - 1);
  });
  const closed = acc.trades.filter(t => t.side === "SELL");
  const wins = closed.filter(t => t.pnl > 0).length;
  const finalValue = equity[equity.length - 1].value;
  return {
    equity, hold, trades: acc.trades,
    finalValue,
    botReturn: finalValue / cfg.startCash - 1,
    holdReturn: hold[hold.length - 1].value / cfg.startCash - 1,
    tradeCount: acc.trades.length,
    winRate: closed.length ? wins / closed.length : null,
    maxDrawdown
  };
}
