import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";

const MARGIN = { top: 12, right: 16, bottom: 26, left: 52 };

// Generic line chart for several series that share the same dates.
// series: [{ key, label, color, values: [{ date, value }] }]
export default function TimeSeriesChart({ series, yFormat = d3.format(",.0f"), yDomain, height = 260, zeroLine = false, ariaLabel }) {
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
    const first = series[0]?.values;
    if (!first || first.length === 0) return;

    const innerW = width - MARGIN.left - MARGIN.right;
    const innerH = height - MARGIN.top - MARGIN.bottom;
    const g = svg.append("g").attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

    const all = series.flatMap(s => s.values.map(v => v.value));
    const lo = yDomain ? yDomain[0] : d3.min(all);
    const hi = yDomain ? yDomain[1] : d3.max(all);
    const pad = yDomain ? 0 : (hi - lo) * 0.08 || 1;
    const x = d3.scaleTime().domain(d3.extent(first, d => d.date)).range([0, innerW]);
    const y = d3.scaleLinear().domain([lo - pad, hi + pad]).range([innerH, 0]);

    g.append("g").attr("class", "grid")
      .call(d3.axisLeft(y).ticks(5).tickSize(-innerW).tickFormat(yFormat))
      .call(a => a.select(".domain").remove());
    g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`)
      .call(d3.axisBottom(x).ticks(Math.max(3, Math.floor(innerW / 110))));
    if (zeroLine) {
      g.append("line").attr("x1", 0).attr("x2", innerW).attr("y1", y(0)).attr("y2", y(0)).attr("stroke", "#5d6b77");
    }

    for (const s of series) {
      g.append("path").datum(s.values).attr("fill", "none").attr("stroke", s.color).attr("stroke-width", 2)
        .attr("d", d3.line().x(d => x(d.date)).y(d => y(d.value)));
    }

    // hover
    const focus = g.append("g").style("display", "none");
    focus.append("line").attr("y1", 0).attr("y2", innerH).attr("stroke", "#5d6b77").attr("stroke-dasharray", "3 3");
    const dots = series.map(s => focus.append("circle").attr("r", 4).attr("fill", s.color));
    const tip = focus.append("g");
    const tipBg = tip.append("rect").attr("rx", 4).attr("fill", "#17222b").attr("opacity", 0.92);
    const tipText = tip.append("text").attr("fill", "#fff").attr("font-size", 12);
    const bisect = d3.bisector(d => d.date).center;
    const fmtDate = d3.timeFormat("%d %b %Y");

    g.append("rect").attr("width", innerW).attr("height", innerH).attr("fill", "none").attr("pointer-events", "all")
      .on("mouseenter", () => focus.style("display", null))
      .on("mouseleave", () => focus.style("display", "none"))
      .on("mousemove", event => {
        const [mx] = d3.pointer(event);
        const i = bisect(first, x.invert(mx));
        const px = x(first[i].date);
        focus.select("line").attr("x1", px).attr("x2", px);
        tipText.selectAll("tspan").remove();
        tipText.append("tspan").attr("x", 8).attr("dy", 16).text(fmtDate(first[i].date));
        series.forEach((s, k) => {
          const v = s.values[i];
          dots[k].attr("cx", px).attr("cy", y(v.value));
          tipText.append("tspan").attr("x", 8).attr("dy", 16).text(`${s.label}: ${yFormat(v.value)}`);
        });
        const box = tipText.node().getBBox();
        tipBg.attr("width", box.width + 16).attr("height", box.height + 10).attr("y", 2);
        const left = px + 14 + box.width + 16 > innerW ? px - box.width - 30 : px + 14;
        tip.attr("transform", `translate(${left},8)`);
      });
  }, [series, yFormat, yDomain, height, zeroLine, width]);

  return (
    <div ref={wrapRef} className="chart-wrap">
      <svg ref={svgRef} width={width} height={height} role="img" aria-label={ariaLabel} />
    </div>
  );
}
