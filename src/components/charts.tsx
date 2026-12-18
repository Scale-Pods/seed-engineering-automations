import type { ReactNode } from "react";

export const PALETTE = ["#2D327E", "#43AADD", "#2B597A", "#F59E62", "#2C7A58", "#9AA08C"];

interface Series { name: string; color?: string; values: number[] }

const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
};
const step = (n: number, target = 8) => Math.max(1, Math.ceil(n / target));

function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <div className="legend" style={{ marginTop: 10 }}>
      {series.map((s, i) => <span key={s.name}><i style={{ background: s.color ?? PALETTE[i % PALETTE.length] }} />{s.name}</span>)}
    </div>
  );
}

export function BarChart({ labels, series, stacked, height = 190, unit = "", ariaLabel }: { labels: string[]; series: Series[]; stacked?: boolean; height?: number; unit?: string; ariaLabel: string }) {
  const max = niceMax(stacked ? Math.max(...labels.map((_, i) => series.reduce((a, s) => a + (s.values[i] ?? 0), 0)), 1) : Math.max(...series.flatMap((s) => s.values), 1));
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((f) => Math.round(max * f * 10) / 10);
  const st = step(labels.length);
  return (
    <figure style={{ margin: 0 }} aria-label={ariaLabel} role="img">
      <div className="bc" style={{ height }}>
        <div className="bc-y">{ticks.map((t) => <span key={t}>{t}{unit}</span>)}</div>
        <div className="bc-plot">
          {ticks.map((t, i) => <i key={t} className="bc-grid" style={{ bottom: `${(i === 4 ? 0 : 100 - i * 25)}%` }} />)}
          <div className="bc-cols" style={{ gap: labels.length > 20 ? 2 : 6 }}>
            {labels.map((l, i) => (
              <div key={l + i} className={`bc-col ${stacked ? "stk" : ""}`}>
                {series.map((s, si) => {
                  const v = s.values[i] ?? 0;
                  return <i key={s.name} className="bc-bar" style={{ height: `${(v / max) * 100}%`, background: s.color ?? PALETTE[si % PALETTE.length] }} title={`${l} · ${s.name}: ${v}${unit}`} />;
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="bc-x">
        <span className="bc-y-pad" />
        <div className="bc-xl">{labels.map((l, i) => <span key={l + i}>{i % st === 0 ? l : ""}</span>)}</div>
      </div>
      <Legend series={series} />
    </figure>
  );
}

export function LineChart({ labels, series, height = 190, unit = "", ariaLabel, area }: { labels: string[]; series: Series[]; height?: number; unit?: string; ariaLabel: string; area?: boolean }) {
  const max = niceMax(Math.max(...series.flatMap((s) => s.values), 1));
  const n = Math.max(labels.length, 2);
  const x = (i: number) => (i / (n - 1)) * 100;
  const y = (v: number) => 100 - (v / max) * 100;
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((f) => Math.round(max * f * 10) / 10);
  const st = step(labels.length);
  return (
    <figure style={{ margin: 0 }} aria-label={ariaLabel} role="img">
      <div className="bc" style={{ height }}>
        <div className="bc-y">{ticks.map((t) => <span key={t}>{t}{unit}</span>)}</div>
        <div className="bc-plot">
          {ticks.map((t, i) => <i key={t} className="bc-grid" style={{ bottom: `${i === 4 ? 0 : 100 - i * 25}%` }} />)}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
            {series.map((s, si) => {
              const c = s.color ?? PALETTE[si % PALETTE.length];
              const pts = s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
              return (
                <g key={s.name}>
                  {area && si === 0 && <polygon points={`0,100 ${pts} 100,100`} fill={c} opacity={0.1} />}
                  <polyline points={pts} fill="none" stroke={c} strokeWidth={2.2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
                </g>
              );
            })}
          </svg>
          {series.map((s, si) => s.values.map((v, i) => (
            <b key={`${s.name}${i}`} className="lc-dot" style={{ left: `${x(i)}%`, top: `${y(v)}%`, background: s.color ?? PALETTE[si % PALETTE.length] }} title={`${labels[i]} · ${s.name}: ${v}${unit}`} />
          )))}
        </div>
      </div>
      <div className="bc-x">
        <span className="bc-y-pad" />
        <div className="bc-xl lc">{labels.map((l, i) => <span key={l + i} style={{ left: `${x(i)}%` }}>{i % st === 0 ? l : ""}</span>)}</div>
      </div>
      <Legend series={series} />
    </figure>
  );
}

export function Donut({ slices, center, sub, size = 150 }: { slices: { label: string; value: number; color?: string }[]; center: ReactNode; sub?: string; size?: number }) {
  const total = slices.reduce((a, s) => a + s.value, 0) || 1;
  const R = 42;
  const C = 2 * Math.PI * R;
  const offsets = slices.map((_, i) => slices.slice(0, i).reduce((a, s) => a + (s.value / total) * C, 0));
  return (
    <div className="donut" style={{ ["--s" as string]: `${size}px` }}>
      <div className="donut-svg">
        <svg viewBox="0 0 100 100" role="img" aria-label={slices.map((s) => `${s.label}: ${s.value}`).join(", ")}>
          <circle cx="50" cy="50" r={R} fill="none" stroke="#eceee4" strokeWidth="13" />
          {slices.map((s, i) => {
            const len = (s.value / total) * C;
            const el = <circle key={s.label} cx="50" cy="50" r={R} fill="none" stroke={s.color ?? PALETTE[i % PALETTE.length]} strokeWidth="13" strokeDasharray={`${Math.max(0, len - 1)} ${C}`} strokeDashoffset={-offsets[i]} transform="rotate(-90 50 50)"><title>{`${s.label}: ${s.value}`}</title></circle>;
            return el;
          })}
        </svg>
        <div className="donut-c"><b>{center}</b>{sub && <span>{sub}</span>}</div>
      </div>
      <ul className="donut-l">
        {slices.map((s, i) => <li key={s.label}><i style={{ background: s.color ?? PALETTE[i % PALETTE.length] }} /><span>{s.label}</span><b>{s.value}</b></li>)}
      </ul>
    </div>
  );
}

export function HBars({ rows, color = "var(--brand)", fmt }: { rows: { label: string; value: number; sub?: string; color?: string }[]; color?: string; fmt?: (n: number) => string }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div>
      {rows.map((r) => (
        <div className="hbar" key={r.label}>
          <span className="truncate" title={r.label}>{r.label}</span>
          <span className="track"><i style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? color }} /></span>
          <b>{fmt ? fmt(r.value) : r.value}{r.sub ? <span className="faint" style={{ fontWeight: 400 }}> {r.sub}</span> : null}</b>
        </div>
      ))}
    </div>
  );
}

export function Spark({ values, color = "#2D327E", w = 84, h = 26 }: { values: number[]; color?: string; w?: number; h?: number }) {
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * w},${h - 2 - (v / max) * (h - 4)}`).join(" ");
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden><polyline points={pts} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" /></svg>;
}
