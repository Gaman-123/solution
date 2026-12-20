"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "@/components/store";
import { ConfidenceTag, Empty } from "@/components/ui";
import type { Finding, FindingKind } from "@/lib/types";

const EVIDENCE: Record<FindingKind, string> = {
  "late-but-paid": "Your bank statement shows",
  duplicate: "What matches",
  "closed-but-active": "You told us",
  "not-mine": "You told us",
};

export default function Issues() {
  const { state, today, findings, checked, update } = useStore();
  const router = useRouter();

  if (!state.report?.accounts.length)
    return (
      <Empty title="Add your report first">
        <p>We need your accounts before we can look for errors.</p>
        <Link className="btn" href="/report">Add my report</Link>
      </Empty>
    );
  if (!state.report.reviewed)
    return (
      <Empty title="Check your report details first">
        <p>We only look for errors after you confirm what we read from the PDF.</p>
        <Link className="btn" href="/report">Check my report</Link>
      </Empty>
    );

  const bureau = state.report.bureau;
  const dismissed = findings.filter((f) => state.dismissed.includes(f.key));
  const shown = findings.filter((f) => !state.dismissed.includes(f.key));

  function start(f: Finding) {
    const id = crypto.randomUUID();
    update((s) => ({ ...s, disputes: [...s.disputes, { id, finding: f, bureau, createdOn: today, drafts: {} }] }));
    router.push(`/disputes/${id}`);
  }

  return (
    <>
      <h1>Possible errors</h1>
      {shown.length === 0 && (
        <p className="lead">
          We found no errors from the checks we can run.
          {!state.transactions.length && " Add a bank statement so we can check late flags."}
        </p>
      )}
      {shown.map((f) => {
        const existing = state.disputes.find((d) => d.finding.key === f.key);
        return (
          <article className="finding" key={f.key}>
            <ConfidenceTag value={f.confidence} />
            <h2>{f.title}</h2>
            <p className="muted">{f.accountLabel}</p>
            <dl className="compare">
              <div className="wrong"><dt>{bureau} says</dt><dd>{f.reportSays}</dd></div>
              <div className="right">
                <dt>{EVIDENCE[f.kind]}</dt>
                <dd>{f.evidenceSays.split("; ").map((x) => <span key={x}>{x}</span>)}</dd>
              </div>
            </dl>
            {f.caveat && <p className="note">{f.caveat}</p>}
            <div className="actions">
              {existing ? (
                <Link className="btn quiet" href={`/disputes/${existing.id}`}>Open dispute</Link>
              ) : (
                <>
                  <button className="btn" onClick={() => start(f)}>Prepare dispute</button>
                  <button className="btn quiet" onClick={() => update((s) => ({ ...s, dismissed: [...s.dismissed, f.key] }))}>
                    This is not an error
                  </button>
                </>
              )}
            </div>
          </article>
        );
      })}

      {checked.length > 0 && (
        <section>
          <h2>Late flags we did not mark as errors</h2>
          <ul className="checked">
            {checked.map((c) => (
              <li key={c.key}>
                <strong>{c.label}</strong>
                <span>{c.verdict === "cannot-check" ? "Could not check. " : "This may be correct. "}{c.reason}</span>
              </li>
            ))}
          </ul>
          <p className="muted">
            A dispute cannot remove correct information. <Link href="/report">Edit account details</Link>
          </p>
        </section>
      )}
      {dismissed.length > 0 && (
        <section>
          <h2>Marked as not an error</h2>
          <ul className="checked">
            {dismissed.map((f) => (
              <li key={f.key}>
                <strong>{f.title}</strong>
                <span>{f.accountLabel}</span>
                <button
                  className="link"
                  onClick={() => update((s) => ({ ...s, dismissed: s.dismissed.filter((k) => k !== f.key) }))}
                >
                  Put back
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
