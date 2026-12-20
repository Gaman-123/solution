"use client";

import Link from "next/link";
import { useStore } from "@/components/store";
import { DayTrack, Empty } from "@/components/ui";
import { deadline } from "@/lib/deadline";
import { plural, rupees } from "@/lib/format";

export default function Disputes() {
  const { state, today } = useStore();
  if (!state.disputes.length)
    return (
      <Empty title="No disputes yet">
        <p>When you find an error, prepare a dispute and track its deadline here.</p>
        <Link className="btn" href="/issues">Look for errors</Link>
      </Empty>
    );
  return (
    <>
      <h1>Disputes</h1>
      {state.disputes.map((d) => {
        const v = deadline(d, today);
        const status = d.resolvedOn ? "Resolved"
          : !v ? "Not filed yet"
          : v.delayDays ? `${plural(v.delayDays, "day")} late, ${rupees(v.compensation)} may be owed`
          : `${plural(v.daysLeft, "day")} left`;
        return (
          <Link className="dispute-card" key={d.id} href={`/disputes/${d.id}`}>
            <span className="split"><strong>{d.finding.accountLabel}</strong><span>{status}</span></span>
            <span className="muted">{d.finding.title}</span>
            {v && !d.resolvedOn && <DayTrack view={v} />}
          </Link>
        );
      })}
    </>
  );
}
