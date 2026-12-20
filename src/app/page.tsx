"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "@/components/store";
import { DayTrack } from "@/components/ui";
import { deadline } from "@/lib/deadline";
import { plural, rupees, showDate } from "@/lib/format";
import { sample } from "@/lib/sample";

export default function Overview() {
  const { state, today, findings, update } = useStore();
  const router = useRouter();

  if (!state.report && !state.disputes.length)
    return (
      <div className="intro">
        <h1>Find the errors on your credit report. Get them fixed.</h1>
        <p className="lead">
          We compare your report with your bank statement, write the dispute, and track the 30-day limit. After that, you may be owed
          ₹100 a day.
        </p>
        <div className="actions">
          <Link className="btn" href="/report">Add my report</Link>
          <button
            className="btn quiet"
            onClick={() => {
              update((s) => ({ ...s, ...sample(today), isSample: true }));
              router.push("/issues");
            }}
          >
            Try with sample data
          </button>
        </div>
      </div>
    );

  const disputed = new Set(state.disputes.map((d) => d.finding.key));
  const open = findings.filter((f) => !disputed.has(f.key) && !state.dismissed.includes(f.key));
  const active = state.disputes.filter((d) => !d.resolvedOn);
  const r = state.report;

  return (
    <>
      <h1>Overview</h1>
      {r && (
        <p className="lead">
          {r.bureau} report, {showDate(r.reportDate)}
          {r.score ? <>. Score <strong>{r.score}</strong></> : null}
        </p>
      )}
      {r && !r.reviewed && (
        <p className="note">
          Check the details we read from your PDF before we look for errors. <Link href="/report">Check my report</Link>
        </p>
      )}
      {r?.reviewed && (
        <section className={`callout ${open.length ? "hot" : ""}`}>
          <h2>{open.length ? `${plural(open.length, "possible error")} to look at` : "No new errors to look at"}</h2>
          {open.length > 0 ? (
            <>
              <ul className="plain">
                {open.map((f) => (
                  <li key={f.key}><strong>{f.title}</strong><br />{f.accountLabel}</li>
                ))}
              </ul>
              <Link className="btn" href="/issues">Review the evidence</Link>
            </>
          ) : (
            <p>See what we checked on the <Link href="/issues">Issues page</Link>.</p>
          )}
        </section>
      )}
      {active.length > 0 && (
        <section>
          <h2>Open disputes</h2>
          {active.map((d) => {
            const v = deadline(d, today);
            return (
              <Link className="dispute-card" key={d.id} href={`/disputes/${d.id}`}>
                <span className="split">
                  <strong>{d.finding.accountLabel}</strong>
                  <span>
                    {!v ? "Not filed yet" : v.delayDays ? `${rupees(v.compensation)} may be owed` : `${plural(v.daysLeft, "day")} left`}
                  </span>
                </span>
                {v && <DayTrack view={v} />}
              </Link>
            );
          })}
        </section>
      )}
      <section>
        <h2>Paying a home loan?</h2>
        <p>
          A small rate cut can save lakhs, and more if you keep your EMI the same. <Link href="/savings">Work out my saving</Link>
        </p>
      </section>
    </>
  );
}
