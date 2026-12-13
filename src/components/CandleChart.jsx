import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";

const MARGIN = { top: 34, right: 84, bottom: 28, left: 8 };
const UP = "#26a69a";
const DOWN = "#ef5350";

// Candlestick chart in the style of TradingView and MetaTrader: dark background, price axis on the right,
// last price line, crosshair, and an Open / High / Low / Close readout.
export default function CandleChart({ candles, interval, height = 420 }) {
  const wrapRef = useRef(null);
  const svgRef = useRef(null);
  const [width, setWidth] = useState(800);

  useEffect(() => {
    const el = wrapRef.current;
    const observer = new ResizeObserver(entries => setWidth(Math.max(300, entries[0].contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();
    if (!candles || candles.length === 0) return;

    const innerW = width - MARGIN.left - MARGIN.right;
    const innerH = height - MARGIN.top - MARGIN.bottom;

    // show as many recent candles as fit
    const count = Math.max(30, Math.floor(innerW / 9));
    const data = candles.slice(-count);
    const step = innerW / data.length;
    const bodyW = Math.max(1, step * 0.7);
    const px = i => i * step + step / 2;

    const lo = d3.min(data, d => d.low);
    const hi = d3.max(data, d => d.high);
    const pad = (hi - lo) * 0.06 || 1;
    const y = d3.scaleLinear().domain([lo - pad, hi + pad]).range([innerH, 0]);
    const f = d3.format(",.2f");

    svg.append("rect").attr("width", width).attr("height", height).attr("fill", "#131722").attr("rx", 8);
    const g = svg.append("g").attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

    // grid and price axis (right side)
    g.append("g").attr("class", "grid")
      .call(d3.axisLeft(y).ticks(8).tickSize(-innerW).tickFormat(""))
      .call(a => a.select(".domain").remove());
    g.append("g").attr("class", "axis").attr("transform", `translate(${innerW},0)`)
      .call(d3.axisRight(y).ticks(8).tickSize(0).tickPadding(8).tickFormat(d3.format(",.2f")))
      .call(a => a.select(".domain").remove());

    // time labels
    const fmtTime = interval === "1h" || interval === "4h" ? d3.timeFormat("%d %b %H:%M") : d3.timeFormat("%d %b %Y");
    const every = Math.ceil(130 / step);
    data.forEach((d, i) => {
      if (i % every === 0) {
        g.append("text").attr("class", "tlabel").attr("x", px(i)).attr("y", innerH + 20).attr("text-anchor", "middle").text(fmtTime(d.time));
      }
    });

    // candles
    data.forEach((d, i) => {
      const color = d.close >= d.open ? UP : DOWN;
      g.append("line").attr("x1", px(i)).attr("x2", px(i)).attr("y1", y(d.high)).attr("y2", y(d.low)).attr("stroke", color).attr("stroke-width", 1);
      g.append("rect")
        .attr("x", px(i) - bodyW / 2).attr("y", y(Math.max(d.open, d.close)))
        .attr("width", bodyW).attr("height", Math.max(1, Math.abs(y(d.open) - y(d.close))))
        .attr("fill", color);
    });

    // last price line and label
    const last = data[data.length - 1];
    const lastColor = last.close >= last.open ? UP : DOWN;
    g.append("line").attr("x1", 0).attr("x2", innerW).attr("y1", y(last.close)).attr("y2", y(last.close))
      .attr("stroke", lastColor).attr("stroke-dasharray", "4 4");
    g.append("rect").attr("x", innerW + 2).attr("y", y(last.close) - 11).attr("width", MARGIN.right - 6).attr("height", 22).attr("rx", 3).attr("fill", lastColor);
    g.append("text").attr("x", innerW + 8).attr("y", y(last.close) + 5).attr("fill", "#ffffff").attr("font-size", 12).attr("font-weight", 700).text(f(last.close));

    // Open / High / Low / Close readout, like MT5
    const readout = g.append("text").attr("x", 4).attr("y", -12).attr("font-size", 13);
    const showReadout = d => {
      const c = d.close >= d.open ? UP : DOWN;
      readout.selectAll("tspan").remove();
      readout.append("tspan").attr("fill", "#9aa4b5").text(d3.timeFormat("%d %b %Y %H:%M")(d.time) + "   ");
      for (const [k, v] of [["O", d.open], ["H", d.high], ["L", d.low], ["C", d.close]]) {
        readout.append("tspan").attr("fill", "#9aa4b5").text(k + " ");
        readout.append("tspan").attr("fill", c).text(f(v) + "   ");
      }
    };
    showReadout(last);

    // crosshair
    const cross = g.append("g").style("display", "none");
    const vLine = cross.append("line").attr("y1", 0).attr("y2", innerH).attr("stroke", "#787b86").attr("stroke-dasharray", "3 3");
    const hLine = cross.append("line").attr("x1", 0).attr("x2", innerW).attr("stroke", "#787b86").attr("stroke-dasharray", "3 3");
    const yBox = cross.append("rect").attr("x", innerW + 2).attr("width", MARGIN.right - 6).attr("height", 22).attr("rx", 3).attr("fill", "#434651");
    const yText = cross.append("text").attr("x", innerW + 8).attr("fill", "#ffffff").attr("font-size", 12);

    g.append("rect").attr("width", innerW).attr("height", innerH).attr("fill", "none").attr("pointer-events", "all")
      .on("mouseenter", () => cross.style("display", null))
      .on("mouseleave", () => { cross.style("display", "none"); showReadout(last); })
      .on("mousemove", event => {
        const [mx, my] = d3.pointer(event);
        const i = Math.max(0, Math.min(data.length - 1, Math.floor(mx / step)));
        vLine.attr("x1", px(i)).attr("x2", px(i));
        hLine.attr("y1", my).attr("y2", my);
        yBox.attr("y", my - 11);
        yText.attr("y", my + 5).text(f(y.invert(my)));
        showReadout(data[i]);
      });
  }, [candles, interval, width, height]);

  return (
    <div ref={wrapRef} className="chart-wrap candle-chart">
      <svg ref={svgRef} width={width} height={height} role="img" aria-label="Candlestick chart" />
    </div>
  );
}
