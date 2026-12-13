import { useMemo, useState } from "react";
import { money, pct } from "../utils.js";

const iso = d => d.toISOString().slice(0, 10);

// "What if I invested" calculator: value today of an amount invested on a chosen date.
export default function Calculator({ rows, colors }) {
  const firstDay = iso(rows[0].date);
  const lastDay = iso(rows[rows.length - 1].date);
  const [amount, setAmount] = useState(1000);
  const [start, setStart] = useState(firstDay);

  const result = useMemo(() => {
    const a = Number(amount);
    if (!(a > 0) || !start) return null;
    const row = rows.find(r => iso(r.date) >= start);
    if (!row) return null;
    const last = rows[rows.length - 1];
    return {
      day: iso(row.date),
      btc: (a * last.btc) / row.btc,
      gold: (a * last.gold) / row.gold,
      a
    };
  }, [amount, start, rows]);

  return (
    <div>
      <div className="calc-inputs">
        <label>
          Amount in US dollars
          <input type="number" min="1" step="100" value={amount} onChange={e => setAmount(e.target.value)} />
        </label>
        <label>
          Invested on
          <input type="date" min={firstDay} max={lastDay} value={start} onChange={e => setStart(e.target.value)} />
        </label>
      </div>

      {result ? (
        <div className="calc-results">
          <div className="stat" style={{ borderTopColor: colors.btc }}>
            <div className="stat-label">In Bitcoin it would be worth</div>
            <div className="stat-value">{money(result.btc)}</div>
            <div className="stat-note">{pct(result.btc / result.a - 1)}</div>
          </div>
          <div className="stat" style={{ borderTopColor: colors.gold }}>
            <div className="stat-label">In gold it would be worth</div>
            <div className="stat-value">{money(result.gold)}</div>
            <div className="stat-note">{pct(result.gold / result.a - 1)}</div>
          </div>
        </div>
      ) : (
        <p className="message">Enter an amount above 0 and a date between {firstDay} and {lastDay}.</p>
      )}
      <p className="disclaimer">Past performance does not predict future results. This is a visualisation exercise, not financial advice.</p>
    </div>
  );
}
