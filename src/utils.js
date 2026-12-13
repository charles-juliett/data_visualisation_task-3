// Keep only the dates that exist in both series
export function alignSeries(btc, gold) {
  const goldByDate = new Map(gold.map(p => [p.date, p.close]));
  return btc
    .filter(p => goldByDate.has(p.date))
    .map(p => ({ date: new Date(p.date), btc: p.close, gold: goldByDate.get(p.date) }));
}

// Express both prices as 100 at the first row so they can share one axis
export function rebase(rows) {
  if (rows.length === 0) return [];
  const first = rows[0];
  return rows.map(r => ({
    date: r.date,
    btc: (r.btc / first.btc) * 100,
    gold: (r.gold / first.gold) * 100
  }));
}

// Total return, yearly volatility and maximum drawdown of a list of prices
export function stats(prices) {
  if (prices.length < 3) return null;
  const totalReturn = prices[prices.length - 1] / prices[0] - 1;

  const logReturns = [];
  for (let i = 1; i < prices.length; i++) logReturns.push(Math.log(prices[i] / prices[i - 1]));
  const mean = logReturns.reduce((a, b) => a + b, 0) / logReturns.length;
  const variance = logReturns.reduce((a, b) => a + (b - mean) ** 2, 0) / (logReturns.length - 1);
  const volatility = Math.sqrt(variance) * Math.sqrt(365); // both assets have a price for every day

  let peak = prices[0];
  let maxDrawdown = 0;
  for (const p of prices) {
    if (p > peak) peak = p;
    maxDrawdown = Math.min(maxDrawdown, p / peak - 1);
  }
  return { totalReturn, volatility, maxDrawdown };
}

export const pct = x => (x >= 0 ? "+" : "") + (x * 100).toFixed(1) + "%";
export const pctPlain = x => (x * 100).toFixed(1) + "%";

/* ---------- Extra calculations for the other charts ---------- */
export function logReturns(prices) {
  const r = [];
  for (let i = 1; i < prices.length; i++) r.push(Math.log(prices[i] / prices[i - 1]));
  return r;
}

const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
const std = a => {
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
};
function correlation(a, b) {
  const ma = mean(a), mb = mean(b);
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da === 0 || db === 0 ? 0 : num / Math.sqrt(da * db);
}

// Yearly volatility over a moving window of w days
export function rollingVolatility(rows, key, w) {
  const r = logReturns(rows.map(d => d[key]));
  const out = [];
  for (let i = w; i <= r.length; i++) {
    out.push({ date: rows[i].date, value: std(r.slice(i - w, i)) * Math.sqrt(365) });
  }
  return out;
}

// Correlation of daily returns of Bitcoin and gold over a moving window of w days
export function rollingCorrelation(rows, w) {
  const rb = logReturns(rows.map(d => d.btc));
  const rg = logReturns(rows.map(d => d.gold));
  const out = [];
  for (let i = w; i <= rb.length; i++) {
    out.push({ date: rows[i].date, value: correlation(rb.slice(i - w, i), rg.slice(i - w, i)) });
  }
  return out;
}

// How far the price is below its previous peak (0 at a new peak, -0.5 means 50% below)
export function drawdownSeries(rows, key) {
  let peak = -Infinity;
  return rows.map(r => {
    peak = Math.max(peak, r[key]);
    return { date: r.date, value: r[key] / peak - 1 };
  });
}

// Weekly returns: one price per 7 days
export function weeklyReturns(rows) {
  const wk = rows.filter((_, i) => i % 7 === 0);
  const out = [];
  for (let i = 1; i < wk.length; i++) {
    out.push({ date: wk[i].date, btc: wk[i].btc / wk[i - 1].btc - 1, gold: wk[i].gold / wk[i - 1].gold - 1 });
  }
  return out;
}

// Least squares line y = slope * x + intercept, with r squared
export function linearFit(points) {
  const n = points.length;
  const mx = mean(points.map(p => p.x));
  const my = mean(points.map(p => p.y));
  let sxy = 0, sxx = 0, syy = 0;
  for (const p of points) {
    sxy += (p.x - mx) * (p.y - my);
    sxx += (p.x - mx) ** 2;
    syy += (p.y - my) ** 2;
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const r2 = sxx === 0 || syy === 0 ? 0 : (sxy * sxy) / (sxx * syy);
  return { slope, intercept: my - slope * mx, r2, n };
}

export const money = x => "$" + Math.round(x).toLocaleString("en-US");
