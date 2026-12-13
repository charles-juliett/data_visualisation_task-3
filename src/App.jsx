import { useEffect, useMemo, useState } from "react";
import * as d3 from "d3";
import { loadBitcoin, loadGold } from "./api.js";
import { BTC_SYMBOL, GOLD_SYMBOL } from "./config.js";
import {
  alignSeries, stats, pct, pctPlain,
  rollingVolatility, rollingCorrelation, drawdownSeries, weeklyReturns, linearFit
} from "./utils.js";
import MarketPanel from "./components/MarketPanel.jsx";
import TimeSeriesChart from "./components/TimeSeriesChart.jsx";
import ScatterChart from "./components/ScatterChart.jsx";
import Calculator from "./components/Calculator.jsx";
import BotPanel from "./components/BotPanel.jsx";

const COLORS = { btc: "#2f4fd0", gold: "#c99a1b" };
const WINDOWS = [30, 60, 90];
const TIMEFRAMES = [["1H", "1h"], ["4H", "4h"], ["1D", "1d"], ["1W", "1w"]];
const PERIODS = [["3 months", 90], ["6 months", 180], ["1 year", 365], ["2 years", 730], ["All data", 0]];
const fmtPct0 = d3.format(".0%");
const fmtCorr = d3.format("+.2f");
const CORR_DOMAIN = [-1, 1];

function StatCard({ label, color, value, note }) {
  return (
    <div className="stat" style={{ borderTopColor: color }}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {note && <div className="stat-note">{note}</div>}
    </div>
  );
}

function Section({ title, caption, children }) {
  return (
    <section className="block">
      <h2>{title}</h2>
      {caption && <p className="caption">{caption}</p>}
      <div className="card">{children}</div>
    </section>
  );
}

export default function App() {
  const [timeframe, setTimeframe] = useState("1d");
  const [raw, setRaw] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState("");
  const [days, setDays] = useState(365); // analysis period in days, 0 = all
  const [win, setWin] = useState(30);

  useEffect(() => {
    Promise.all([loadBitcoin(), loadGold()])
      .then(([btc, gold]) => {
        const rows = alignSeries(btc, gold);
        if (rows.length < 10) throw new Error("Not enough overlapping data for both assets.");
        setRaw(rows);
        setStatus("ready");
      })
      .catch(err => {
        setError(err.message || "Could not load the data.");
        setStatus("error");
      });
  }, []);

  const selected = useMemo(() => (days === 0 ? raw : raw.slice(-days)), [raw, days]);

  const btcStats = useMemo(() => stats(selected.map(r => r.btc)), [selected]);
  const goldStats = useMemo(() => stats(selected.map(r => r.gold)), [selected]);

  const longEnough = selected.length > win + 1;

  const volSeries = useMemo(() => {
    if (!longEnough) return [];
    return [
      { key: "btc", label: "Bitcoin", color: COLORS.btc, values: rollingVolatility(selected, "btc", win) },
      { key: "gold", label: "Gold", color: COLORS.gold, values: rollingVolatility(selected, "gold", win) }
    ];
  }, [selected, win, longEnough]);

  const corrSeries = useMemo(() => {
    if (!longEnough) return [];
    return [{ key: "corr", label: "Correlation", color: "#17222b", values: rollingCorrelation(selected, win) }];
  }, [selected, win, longEnough]);

  const ddSeries = useMemo(() => [
    { key: "btc", label: "Bitcoin", color: COLORS.btc, values: drawdownSeries(selected, "btc") },
    { key: "gold", label: "Gold", color: COLORS.gold, values: drawdownSeries(selected, "gold") }
  ], [selected]);

  const weekly = useMemo(() => weeklyReturns(selected), [selected]);
  const scatterPoints = useMemo(() => weekly.map(w => ({ date: w.date, x: w.gold, y: w.btc })), [weekly]);
  const fit = useMemo(() => (scatterPoints.length > 2 ? linearFit(scatterPoints) : null), [scatterPoints]);

  const fmtDate = d => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

  return (
    <main className="page">
      <header>
        <h1>Gold vs Bitcoin</h1>
        <p className="lede">Live market prices as candlesticks, and an analysis of how the two assets compare.</p>
      </header>

      <section className="timeframes" aria-label="Timeframe">
        <span>Timeframe</span>
        {TIMEFRAMES.map(([label, value]) => (
          <button key={value} type="button" className={timeframe === value ? "tf active" : "tf"} onClick={() => setTimeframe(value)}>{label}</button>
        ))}
      </section>

      <MarketPanel title="Bitcoin" symbol={BTC_SYMBOL} interval={timeframe} accent={COLORS.btc} />
      <MarketPanel title="Gold (PAX Gold, price of gold in US dollars)" symbol={GOLD_SYMBOL} interval={timeframe} accent={COLORS.gold} />

      <h2 className="analysis-title">Trading bot</h2>
      <section className="card"><BotPanel /></section>

      <h2 className="analysis-title">Analysis</h2>

      {status === "loading" && <p className="message">Loading prices…</p>}
      {status === "error" && <p className="message error" role="alert">{error} Check your internet connection and reload the page.</p>}

      {status === "ready" && (
        <>
          <section className="timeframes" aria-label="Analysis period">
            <span>Period</span>
            {PERIODS.map(([label, value]) => (
              <button key={label} type="button" className={days === value ? "tf active" : "tf"} onClick={() => setDays(value)}>{label}</button>
            ))}
          </section>

          <p className="period">
            Selected period: {fmtDate(selected[0].date)} to {fmtDate(selected[selected.length - 1].date)} ({selected.length} days)
          </p>

          {btcStats && goldStats && (
            <section className="stats">
              <StatCard label="Bitcoin: total return" color={COLORS.btc} value={pct(btcStats.totalReturn)} />
              <StatCard label="Bitcoin: yearly volatility" color={COLORS.btc} value={pctPlain(btcStats.volatility)} />
              <StatCard label="Bitcoin: biggest drop" color={COLORS.btc} value={pctPlain(btcStats.maxDrawdown)} note="from a previous peak" />
              <StatCard label="Gold: total return" color={COLORS.gold} value={pct(goldStats.totalReturn)} />
              <StatCard label="Gold: yearly volatility" color={COLORS.gold} value={pctPlain(goldStats.volatility)} />
              <StatCard label="Gold: biggest drop" color={COLORS.gold} value={pctPlain(goldStats.maxDrawdown)} note="from a previous peak" />
            </section>
          )}

          <fieldset className="window">
            <legend>Window for volatility and correlation</legend>
            {WINDOWS.map(w => (
              <label key={w}>
                <input type="radio" name="window" checked={win === w} onChange={() => setWin(w)} /> {w} days
              </label>
            ))}
          </fieldset>

          <Section title="Rolling volatility" caption="How much the price swings, as a yearly percentage, calculated over the moving window. Higher means riskier.">
            {longEnough
              ? <TimeSeriesChart series={volSeries} yFormat={fmtPct0} ariaLabel="Rolling volatility of Bitcoin and gold" />
              : <p className="message">Choose a longer period (more than {win + 1} days) to see this chart.</p>}
          </Section>

          <Section title="Drawdown" caption="How far each price is below its highest earlier price. 0% means a new peak.">
            <TimeSeriesChart series={ddSeries} yFormat={fmtPct0} yDomain={[Math.min(-0.05, d3.min(ddSeries.flatMap(s => s.values.map(v => v.value))) * 1.05), 0.02]} zeroLine ariaLabel="Drawdown of Bitcoin and gold" />
          </Section>

          <Section title="Rolling correlation" caption="Do the two move together? +1 means they move the same way, 0 means no link, and -1 means they move in opposite ways.">
            {longEnough
              ? <TimeSeriesChart series={corrSeries} yFormat={fmtCorr} yDomain={CORR_DOMAIN} zeroLine ariaLabel="Rolling correlation between Bitcoin and gold returns" />
              : <p className="message">Choose a longer period (more than {win + 1} days) to see this chart.</p>}
          </Section>

          <Section
            title="Weekly returns"
            caption={fit
              ? `Each dot is one week. The dashed line is the trend: r² = ${fit.r2.toFixed(3)} over ${fit.n} weeks. A value near 0 means gold's weekly move says very little about Bitcoin's.`
              : "Each dot is one week."}
          >
            {fit
              ? <ScatterChart points={scatterPoints} fit={fit} color={COLORS.btc} />
              : <p className="message">Choose a longer period (at least 4 weeks) to see this chart.</p>}
          </Section>

          <Section title="What if I invested?" caption="Pick an amount and a day, and see what it would be worth on the last day of data.">
            <Calculator rows={raw} colors={COLORS} />
          </Section>
        </>
      )}
    </main>
  );
}
