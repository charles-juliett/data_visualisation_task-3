import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";

const MARGIN = { top: 12, right: 16, bottom: 40, left: 56 };
const HEIGHT = 340;

// Weekly gold return (x) against weekly Bitcoin return (y), with a trend line.
export default function ScatterChart({ points, fit, color }) {
  const wrapRef = useRef(null);
  const svgRef = useRef(null);
  const [width, setWidth] = useState(600);

  useEffect(() => {
    const el = wrapRef.current;
    const observer = new ResizeObserver(entries => setWidth(Math.max(300, entries[0].contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();
    if (points.length === 0) return;

    const innerW = width - MARGIN.left - MARGIN.right;
    const innerH = HEIGHT - MARGIN.top - MARGIN.bottom;
    const g = svg.append("g").attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

    const xe = d3.extent(points, p => p.x);
    const ye = d3.extent(points, p => p.y);
    const x = d3.scaleLinear().domain([Math.min(xe[0], 0) * 1.1, Math.max(xe[1], 0) * 1.1]).range([0, innerW]);
    const y = d3.scaleLinear().domain([Math.min(ye[0], 0) * 1.1, Math.max(ye[1], 0) * 1.1]).range([innerH, 0]);
    const pctFmt = d3.format(".0%");

    g.append("g").attr("class", "grid").call(d3.axisLeft(y).ticks(6).tickSize(-innerW).tickFormat(pctFmt)).call(a => a.select(".domain").remove());
    g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x).ticks(6).tickFormat(pctFmt));
    g.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", 0).attr("y2", innerH).attr("stroke", "#9aa6b0");
    g.append("line").attr("x1", 0).attr("x2", innerW).attr("y1", y(0)).attr("y2", y(0)).attr("stroke", "#9aa6b0");

    g.append("text").attr("class", "axis-title").attr("x", innerW / 2).attr("y", innerH + 34).attr("text-anchor", "middle").text("Gold weekly return");
    g.append("text").attr("class", "axis-title").attr("transform", "rotate(-90)").attr("x", -innerH / 2).attr("y", -42).attr("text-anchor", "middle").text("Bitcoin weekly return");

    const tip = d3.select(wrapRef.current).select(".scatter-tip");
    g.selectAll("circle").data(points).join("circle")
      .attr("cx", p => x(p.x)).attr("cy", p => y(p.y)).attr("r", 3.5)
      .attr("fill", color).attr("fill-opacity", 0.45)
      .on("mouseenter", (event, p) => {
        tip.style("display", "block").text(`${d3.timeFormat("%d %b %Y")(p.date)}: gold ${d3.format("+.1%")(p.x)}, Bitcoin ${d3.format("+.1%")(p.y)}`);
      })
      .on("mouseleave", () => tip.style("display", "none"));

    // trend line
    const [x0, x1] = x.domain();
    g.append("line")
      .attr("x1", x(x0)).attr("y1", y(fit.slope * x0 + fit.intercept))
      .attr("x2", x(x1)).attr("y2", y(fit.slope * x1 + fit.intercept))
      .attr("stroke", "#17222b").attr("stroke-width", 2).attr("stroke-dasharray", "6 4");
  }, [points, fit, color, width]);

  return (
    <div ref={wrapRef} className="chart-wrap">
      <div className="scatter-tip" />
      <svg ref={svgRef} width={width} height={HEIGHT} role="img" aria-label="Scatter plot of weekly gold returns against weekly Bitcoin returns" />
    </div>
  );
}
