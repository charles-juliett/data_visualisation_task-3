import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";
import { fetchCandles, fetchTicker } from "../api.js";
import { BTC_SYMBOL, GOLD_SYMBOL, LIVE_REFRESH_MS } from "../config.js";
import { DEFAULT_CONFIG, backtest, equityOf, newAccount, signals, step } from "../bot/engine.js";
import TimeSeriesChart from "./TimeSeriesChart.jsx";

const ASSETS = {
  btc: { label: "Bitcoin", symbol: BTC_SYMBOL },
  gold: { label: "Gold (PAX Gold)", symbol: GOLD_SYMBOL }
};
const INTERVALS = ["1m", "5m", "15m", "1h", "4h", "1d"];
const KEY = "paper-bot-v1";
const INITIAL_BOT = { running: false, account: null, lastProcessed: "", price: null };

const usd = x => x.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const pctSigned = x => (x >= 0 ? "+" : "") + (x * 100).toFixed(2) + "%";
const fmtTime = t => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved) return { cfg: { ...DEFAULT_CONFIG, ...saved.cfg }, bot: { ...INITIAL_BOT, ...saved.bot } };
  } catch (e) { /* ignore */ }
  return { cfg: DEFAULT_CONFIG, bot: INITIAL_BOT };
}

function Num({ label, value, onChange, step = "any", min = 0, disabled }) {
  return (
    <label className="bot-field">
      {label}
      <input type="number" value={value} step={step} min={min} disabled={disabled}
        onChange={e => onChange(e.target.value === "" ? "" : Number(e.target.value))} />
    </label>
  );
}

// Paper trading bot: trades with pretend money at real market prices.
export default function BotPanel() {
  const saved = useRef(load()).current;
  const [cfg, setCfg] = useState(saved.cfg);
  const [bot, setBot] = useState(saved.bot);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const stateRef = useRef({ cfg, bot });
  stateRef.current = { cfg, bot };
  const ticking = useRef(false);

  const set = (key, value) => setCfg(c => ({ ...c, [key]: value }));
  const symbol = ASSETS[cfg.asset].symbol;

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ cfg, bot })); } catch (e) { /* ignore */ }
  }, [cfg, bot]);

  function validate() {
    if (!(cfg.startCash > 0)) return "Starting balance must be above 0.";
    if (cfg.feePct < 0 || cfg.stopLossPct < 0) return "Fee and stop-loss cannot be negative.";
    if (cfg.strategy === "sma" && !(cfg.fast >= 2 && cfg.slow > cfg.fast)) return "The slow average must be longer than the fast one (fast at least 2).";
    if (cfg.strategy === "rsi" && !(cfg.rsiPeriod >= 2 && cfg.rsiLow < cfg.rsiHigh)) return "RSI buy level must be below the sell level.";
    return "";
  }

  async function runBacktest() {
    const problem = validate();
    if (problem) return setError(problem);
    setError(""); setBusy(true);
    try {
      const candles = await fetchCandles(symbol, cfg.interval, 1000);
      setResult(backtest(candles, cfg));
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  async function start() {
    const problem = validate();
    if (problem) return setError(problem);
    setError(""); setBusy(true);
    try {
      const candles = await fetchCandles(symbol, cfg.interval, 50);
      const closed = candles.slice(0, -1);
      // the bot only reacts to candles that close after it starts
      setBot({ running: true, account: newAccount(cfg.startCash), lastProcessed: closed[closed.length - 1].time.toISOString(), price: null });
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  const stop = () => setBot(b => ({ ...b, running: false }));
  const reset = () => setBot(INITIAL_BOT);

  // One check of the market: stop-loss on the live price, and the strategy on each newly closed candle
  async function tick() {
    const { cfg, bot } = stateRef.current;
    if (!bot.running || ticking.current) return;
    ticking.current = true;
    try {
      const sym = ASSETS[cfg.asset].symbol;
      const [ticker, candles] = await Promise.all([fetchTicker(sym), fetchCandles(sym, cfg.interval, 300)]);
      const price = ticker.price;
      let acc = step(bot.account, { signal: null, price, time: new Date().toISOString() }, cfg);
      let lastProcessed = bot.lastProcessed;
      const closed = candles.slice(0, -1);
      const lastClosed = closed[closed.length - 1];
      if (lastClosed && lastClosed.time.toISOString() > lastProcessed) {
        const sig = signals(cfg, closed.map(c => c.close));
        acc = step(acc, { signal: sig[sig.length - 1], price, time: new Date().toISOString() }, cfg);
        lastProcessed = lastClosed.time.toISOString();
      }
      setBot(b => (b.running ? { ...b, account: acc, lastProcessed, price } : b));
      setError("");
    } catch (e) {
      setError(e.message);
    }
    ticking.current = false;
  }

  useEffect(() => {
    if (!bot.running) return;
    tick();
    const timer = setInterval(tick, LIVE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [bot.running]); // eslint-disable-line react-hooks/exhaustive-deps

  const acc = bot.account;
  const equity = acc && bot.price ? equityOf(acc, bot.price) : acc ? acc.cash : null;
  const profit = equity !== null ? equity / cfg.startCash - 1 : null;
  const locked = bot.running;

  return (
    <div>
      <p className="bot-warning">Paper trading only. The bot uses pretend money at real market prices. No exchange account or API key is needed, and no real money is at risk. Results from the past do not predict the future.</p>

      <div className="bot-form">
        <label className="bot-field">Market
          <select value={cfg.asset} disabled={locked} onChange={e => set("asset", e.target.value)}>
            {Object.entries(ASSETS).map(([k, a]) => <option key={k} value={k}>{a.label}</option>)}
          </select>
        </label>
        <label className="bot-field">Candle size
          <select value={cfg.interval} disabled={locked} onChange={e => set("interval", e.target.value)}>
            {INTERVALS.map(i => <option key={i} value={i}>{i}</option>)}
          </select>
        </label>
        <label className="bot-field">Strategy
          <select value={cfg.strategy} disabled={locked} onChange={e => set("strategy", e.target.value)}>
            <option value="sma">Moving average crossover</option>
            <option value="rsi">RSI (oversold and overbought)</option>
          </select>
        </label>
        {cfg.strategy === "sma" ? (
          <>
            <Num label="Fast average (candles)" value={cfg.fast} min={2} step={1} disabled={locked} onChange={v => set("fast", v)} />
            <Num label="Slow average (candles)" value={cfg.slow} min={3} step={1} disabled={locked} onChange={v => set("slow", v)} />
          </>
        ) : (
          <>
            <Num label="RSI period" value={cfg.rsiPeriod} min={2} step={1} disabled={locked} onChange={v => set("rsiPeriod", v)} />
            <Num label="Buy below RSI" value={cfg.rsiLow} min={1} step={1} disabled={locked} onChange={v => set("rsiLow", v)} />
            <Num label="Sell above RSI" value={cfg.rsiHigh} min={1} step={1} disabled={locked} onChange={v => set("rsiHigh", v)} />
          </>
        )}
        <Num label="Starting balance (USD)" value={cfg.startCash} min={1} step={100} disabled={locked} onChange={v => set("startCash", v)} />
        <Num label="Fee per trade (%)" value={cfg.feePct} disabled={locked} onChange={v => set("feePct", v)} />
        <Num label="Stop-loss (%, 0 = off)" value={cfg.stopLossPct} disabled={locked} onChange={v => set("stopLossPct", v)} />
      </div>

      <div className="bot-actions">
        <button type="button" className="tf" onClick={runBacktest} disabled={busy}>Run backtest</button>
        {!bot.running
          ? <button type="button" className="tf active" onClick={start} disabled={busy}>Start bot</button>
          : <button type="button" className="tf stopbtn" onClick={stop}>Stop bot</button>}
        <button type="button" className="tf" onClick={reset} disabled={bot.running}>Reset bot</button>
      </div>

      {error && <p className="message error" role="alert">{error}</p>}

      {acc && (
        <div className="bot-live">
          <div className="bot-status">
            <span className={bot.running ? "pill on" : "pill"}>{bot.running ? "Bot running" : "Bot stopped"}</span>
            <span>{ASSETS[cfg.asset].label} · {cfg.interval} · {cfg.strategy === "sma" ? `SMA ${cfg.fast}/${cfg.slow}` : `RSI ${cfg.rsiPeriod}`}</span>
          </div>
          <div className="stats">
            <div className="stat"><div className="stat-label">Account value</div><div className="stat-value">{equity !== null ? usd(equity) : "–"}</div></div>
            <div className="stat"><div className="stat-label">Profit or loss</div><div className="stat-value">{profit !== null ? pctSigned(profit) : "–"}</div></div>
            <div className="stat"><div className="stat-label">Position</div><div className="stat-value small">{acc.units > 0 ? `Holding ${acc.units.toFixed(5)}` : "In cash"}</div></div>
            <div className="stat"><div className="stat-label">Current price</div><div className="stat-value small">{bot.price ? usd(bot.price) : "waiting…"}</div></div>
          </div>
          {bot.running && <p className="caption">The bot checks the market every {LIVE_REFRESH_MS / 1000} seconds and acts when a candle closes with a signal, or when the stop-loss is hit. Keep this page open while it runs.</p>}

          <h3 className="trades-title">Trades</h3>
          {acc.trades.length === 0
            ? <p className="message">No trades yet.</p>
            : (
              <div className="trades">
                <div className="trow head"><span>Time</span><span>Side</span><span>Price</span><span>Profit or loss</span></div>
                {[...acc.trades].reverse().slice(0, 20).map((t, i) => (
                  <div className="trow" key={i}>
                    <span>{fmtTime(t.time)}</span>
                    <span className={t.side === "BUY" ? "up" : "down"}>{t.side}{t.reason === "Stop-loss" ? " (stop-loss)" : ""}</span>
                    <span>{usd(t.price)}</span>
                    <span>{t.pnl === null ? "–" : usd(t.pnl)}</span>
                  </div>
                ))}
              </div>
            )}
        </div>
      )}

      {result && (
        <div className="bot-live">
          <h3 className="trades-title">Backtest: the same rules on the last {result.equity.length} candles</h3>
          <div className="stats">
            <div className="stat"><div className="stat-label">Bot return</div><div className="stat-value">{pctSigned(result.botReturn)}</div></div>
            <div className="stat"><div className="stat-label">Buy and hold return</div><div className="stat-value">{pctSigned(result.holdReturn)}</div></div>
            <div className="stat"><div className="stat-label">Trades</div><div className="stat-value">{result.tradeCount}</div></div>
            <div className="stat"><div className="stat-label">Winning sales</div><div className="stat-value">{result.winRate === null ? "–" : (result.winRate * 100).toFixed(0) + "%"}</div></div>
            <div className="stat"><div className="stat-label">Biggest drop</div><div className="stat-value">{(result.maxDrawdown * 100).toFixed(1)}%</div></div>
            <div className="stat"><div className="stat-label">Final value</div><div className="stat-value small">{usd(result.finalValue)}</div></div>
          </div>
          <TimeSeriesChart
            series={[
              { key: "bot", label: "Bot", color: "#2f4fd0", values: result.equity },
              { key: "hold", label: "Buy and hold", color: "#c99a1b", values: result.hold }
            ]}
            yFormat={d3.format("$,.0f")}
            ariaLabel="Account value of the bot compared with buy and hold"
          />
          <p className="caption">Blue is the bot, amber is simply buying at the start and holding. Fees and the stop-loss are included.</p>
        </div>
      )}
    </div>
  );
}
