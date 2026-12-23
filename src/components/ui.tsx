"use client";

import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import type { DeadlineView } from "@/lib/deadline";
import { plural, showDate } from "@/lib/format";
import { DISPUTE_RULES as R } from "@/lib/rules";
import type { Confidence } from "@/lib/types";

export function Field({
  label, hint, ...input
}: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-describedby={hint ? `${id}-h` : undefined} {...input} />
      {hint && <small id={`${id}-h`}>{hint}</small>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="empty">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

const CONFIDENCE: Record<Confidence, string> = {
  high: "Strong evidence",
  medium: "Check before you dispute",
  review: "Act quickly",
};
export const ConfidenceTag = ({ value }: { value: Confidence }) => (
  <span className={`tag ${value}`}>{CONFIDENCE[value]}</span>
);

/** One cell per day: the lender's 21 days, the bureau's 9, then any days of delay. */
export function DayTrack({ view }: { view: DeadlineView }) {
  const extra = Math.min(view.delayDays, 10);
  const cells = Array.from({ length: R.resolutionDays + extra }, (_, i) => i + 1);
  return (
    <div
      className="track"
      role="img"
      aria-label={`Day ${view.day}. Lender deadline day ${R.lenderDays}, resolution limit day ${R.resolutionDays}.${view.delayDays ? ` ${plural(view.delayDays, "day")} over the limit.` : ""}`}
    >
      <div className="cells">
        {cells.map((n) => (
          <i
            key={n}
            className={[
              n <= view.day ? "on" : "",
              n > R.resolutionDays ? "over" : n > R.lenderDays ? "bureau" : "",
              n === R.lenderDays || n === R.resolutionDays ? "edge" : "",
            ].join(" ")}
          />
        ))}
      </div>
      <div className="track-key" aria-hidden>
        <span><b>Lender</b> by {showDate(view.lenderDue)}</span>
        <span><b>Resolved</b> by {showDate(view.resolutionDue)}</span>
      </div>
    </div>
  );
}

export function download(name: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Score over time, as a small line chart with every value labelled. */
export function ScoreChart({ points }: { points: { reportDate: string; score: number }[] }) {
  const list = [...points].sort((a, b) => a.reportDate.localeCompare(b.reportDate)).slice(-12);
  if (list.length < 2) return null;
  const W = 520, H = 150, P = 28;
  const lo = Math.min(...list.map((p) => p.score)) - 15, hi = Math.max(...list.map((p) => p.score)) + 15;
  const x = (i: number) => P + (i * (W - 2 * P)) / (list.length - 1);
  const y = (s: number) => H - P - ((s - lo) / (hi - lo)) * (H - 2 * P);
  const month = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", month: "short" });
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Score history: ${list.map((p) => `${month(p.reportDate)} ${p.score}`).join(", ")}`}>
      <line className="grid-l" x1={P} x2={W - P} y1={H - P} y2={H - P} />
      <polyline className="line" points={list.map((p, i) => `${x(i)},${y(p.score)}`).join(" ")} />
      {list.map((p, i) => (
        <g key={p.reportDate}>
          <circle className="pt" cx={x(i)} cy={y(p.score)} r={4.5} />
          <text className="val" x={x(i)} y={y(p.score) - 11} textAnchor="middle">{p.score}</text>
          <text x={x(i)} y={H - 8} textAnchor="middle">{month(p.reportDate)}</text>
        </g>
      ))}
    </svg>
  );
}
