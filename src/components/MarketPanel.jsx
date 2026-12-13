import { useEffect, useState } from "react";
import { fetchCandles, fetchTicker } from "../api.js";
import { LIVE_REFRESH_MS } from "../config.js";
import CandleChart from "./CandleChart.jsx";

const price = x => x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// One market: header with the current price, and a candlestick chart that refreshes every few seconds.
export default function MarketPanel({ title, symbol, interval, accent }) {
  const [candles, setCandles] = useState([]);
  const [ticker, setTicker] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    setCandles([]);
    setError("");

    fetchCandles(symbol, interval)
      .then(c => alive && setCandles(c))
      .catch(e => alive && setError(e.message));

    const refresh = () =>
      fetchTicker(symbol)
        .then(t => {
          if (!alive) return;
          setTicker(t);
          // keep the forming candle in step with the live price
          setCandles(prev => {
            if (prev.length === 0) return prev;
            const last = prev[prev.length - 1];
            const updated = { ...last, close: t.price, high: Math.max(last.high, t.price), low: Math.min(last.low, t.price) };
            return [...prev.slice(0, -1), updated];
          });
        })
        .catch(e => alive && setError(e.message));

    refresh();
    const timer = setInterval(refresh, LIVE_REFRESH_MS);
    return () => { alive = false; clearInterval(timer); };
  }, [symbol, interval]);

  const up = ticker ? ticker.change >= 0 : true;

  return (
    <section className="market">
      <div className="market-head" style={{ borderLeftColor: accent }}>
        <div>
          <div className="market-title">{title}</div>
          <div className="market-symbol">{symbol} · {interval.toUpperCase()}</div>
        </div>
        {ticker && (
          <div className="market-price">
            <span className="price-now">{price(ticker.price)}</span>
            <span className={up ? "chg up" : "chg down"}>{(up ? "+" : "") + (ticker.change * 100).toFixed(2)}% (24h)</span>
          </div>
        )}
        {ticker && (
          <div className="market-range">
            <span>24h high {price(ticker.high)}</span>
            <span>24h low {price(ticker.low)}</span>
          </div>
        )}
      </div>
      {error && <p className="message error" role="alert">{error}</p>}
      {!error && candles.length === 0 && <p className="message">Loading prices…</p>}
      {candles.length > 0 && <CandleChart candles={candles} interval={interval} />}
    </section>
  );
}
