import { PASS_FRACTION, pct } from "@/lib/shared";
import type { DashboardStats } from "@/lib/stats";

/** Daily accuracy over your most recent active days. Static SVG, no client JS. */
export function TrendChart({ points }: { points: DashboardStats["trend"] }) {
  if (points.length < 2) return null;
  const W = 640;
  const H = 220;
  const m = { t: 14, r: 16, b: 34, l: 42 };
  const iw = W - m.l - m.r;
  const ih = H - m.t - m.b;
  const x = (i: number) => m.l + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
  const y = (v: number) => m.t + (1 - v) * ih;
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.accuracy).toFixed(1)}`).join(" ");
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const labelEvery = Math.ceil(points.length / 7);
  const summary = `Daily accuracy for the last ${points.length} days you practised: ${points.map((p) => `${p.label} ${pct(p.accuracy)}`).join(", ")}.`;

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} preserveAspectRatio="xMidYMid meet">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} className="chart__grid" />
            <text x={m.l - 8} y={y(t)} className="chart__tick" textAnchor="end" dominantBaseline="middle">
              {Math.round(t * 100)}%
            </text>
          </g>
        ))}
        <line x1={m.l} x2={W - m.r} y1={y(PASS_FRACTION)} y2={y(PASS_FRACTION)} className="chart__pass" />
        <text x={W - m.r} y={y(PASS_FRACTION) - 6} className="chart__passlabel" textAnchor="end">
          pass line ≈ {Math.round(PASS_FRACTION * 100)}%
        </text>
        <path d={path} className="chart__line" />
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.accuracy)} r={4.5} className="chart__dot">
              <title>
                {p.label}: {pct(p.accuracy)} from {p.answered} {p.answered === 1 ? "answer" : "answers"}
              </title>
            </circle>
            {i % labelEvery === 0 || i === points.length - 1 ? (
              <text x={x(i)} y={H - 10} className="chart__tick" textAnchor="middle">
                {p.label}
              </text>
            ) : null}
          </g>
        ))}
      </svg>
      <figcaption className="faint">Each point is one day of practice. Hover a point for the number of answers behind it.</figcaption>
    </figure>
  );
}
