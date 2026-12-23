"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, useStore } from "@/components/store";
import { Empty, Field } from "@/components/ui";
import { rupees, showDate } from "@/lib/format";

interface Overview {
  today: string;
  database: string;
  counts: Record<string, number>;
  cases: { lender: string; kind: string; bureau: string; user: string; filedOn: string; day: number; daysLeft: number; delayDays: number; compensation: number; stage: string }[];
  imports: { kind: string; ok: number; failed: number; recentErrors: string[] | null }[];
  reminders: { kind: string; title: string; dueOn: string; createdAt: string; sentAt: string | null }[];
  rules: { dispute: Record<string, unknown>; ombudsman: Record<string, unknown> };
}
const IMPORT: Record<string, string> = { report_pdf: "Credit report PDFs", statement_csv: "Bank statement CSVs", reply_email: "Reply emails" };

export default function Admin() {
  const { account, lenders, repo } = useStore();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const load = () => api<Overview>("/api/admin/overview").then(setData).catch((e) => setError(e.message));
  useEffect(() => {
    if (account?.isAdmin) void load();
  }, [account?.isAdmin]);

  if (!account?.isAdmin)
    return (
      <Empty title="Operations console">
        <p>Only the operations team can open this page. The first account created on this site is the admin.</p>
        <Link className="btn" href="/account">Sign in</Link>
      </Empty>
    );

  return (
    <>
      <div className="loan-head">
        <h1>Operations</h1>
        {data && <p className="muted">{data.database} database · {showDate(data.today)}</p>}
      </div>
      {error && <p className="note bad" role="alert">{error}</p>}
      {data && (
        <>
          <div className="tiles">
            {[["Users (not sample)", data.counts.users], ["Reports", data.counts.reports], ["Open disputes", data.counts.openDisputes],
              ["Resolved", data.counts.resolvedDisputes], ["Reminders not sent", data.counts.unsentReminders]].map(([k, v]) => (
              <div className="tile" key={k}><span className="label">{k}</span><span className="value num">{v}</span></div>
            ))}
          </div>

          <section>
            <h2>Cases near or past the 30-day limit</h2>
            {data.cases.length ? (
              <div className="scroll">
                <table className="table">
                  <thead><tr><th>User</th><th>Lender</th><th>Bureau</th><th>Filed</th><th>Day</th><th>Status</th></tr></thead>
                  <tbody>
                    {data.cases.map((c, i) => (
                      <tr key={i}>
                        <td>{c.user}</td><td>{c.lender}</td><td>{c.bureau}</td><td>{showDate(c.filedOn)}</td><td className="num">{c.day}</td>
                        <td className={c.delayDays ? "danger" : ""}>{c.delayDays ? `${c.delayDays} days late, ${rupees(c.compensation)}` : `${c.daysLeft} days left`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="muted">None. Sample accounts are left out.</p>}
          </section>

          <div className="two">
            <section className="card">
              <h2>Imports in the last 30 days</h2>
              {data.imports.length ? data.imports.map((i) => (
                <div key={i.kind}>
                  <strong>{IMPORT[i.kind] ?? i.kind}</strong>: {i.ok} worked, <span className={i.failed ? "danger" : ""}>{i.failed} failed</span>
                  {i.recentErrors?.length ? <ul className="muted">{i.recentErrors.map((e, j) => <li key={j}>{e}</li>)}</ul> : null}
                </div>
              )) : <p className="muted">No imports yet.</p>}
            </section>
            <section className="card">
              <h2>Latest reminders</h2>
              {data.reminders.length ? (
                <ul className="plain">
                  {data.reminders.map((r, i) => (
                    <li key={i}><strong>{r.title}</strong><br /><small>Due {showDate(r.dueOn)} · {r.sentAt ? "sent" : "waiting to send"}</small></li>
                  ))}
                </ul>
              ) : <p className="muted">The daily job has not created any reminders yet.</p>}
            </section>
          </div>

          <section className="card">
            <h2>RBI rules in use</h2>
            <p className="muted">
              Lender {String(data.rules.dispute.lenderDays)} days, resolution {String(data.rules.dispute.resolutionDays)} days,
              ₹{String(data.rules.dispute.compensationPerDay)} a day after that, Ombudsman window {String(data.rules.ombudsman.filingWindowDays)} days.
              Checked {showDate(String(data.rules.dispute.checkedOn))}. <a href={String(data.rules.dispute.source)} target="_blank" rel="noreferrer">Source</a>
            </p>
          </section>
        </>
      )}

      <div className="two">
        <RepoForm onDone={() => location.reload()} />
        <LenderForm onDone={() => location.reload()} />
      </div>

      <section>
        <h2>Lender directory</h2>
        <div className="scroll">
          <table className="table">
            <thead><tr><th>Name</th><th>Type</th><th>Grievance contact</th><th>Checked</th></tr></thead>
            <tbody>
              {lenders.map((l) => (
                <tr key={l.name}>
                  <td>{l.name}{l.aliases.length > 0 && <><br /><small>{l.aliases.join(", ")}</small></>}</td>
                  <td>{l.kind}</td>
                  <td>{l.grievanceEmail ?? ""} {l.grievanceUrl && <a href={l.grievanceUrl} target="_blank" rel="noreferrer">website</a>}</td>
                  <td>{l.verifiedOn ? showDate(l.verifiedOn) : <span className="danger">Not checked</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted">{repo.filter((r) => !r.verified).length} repo rate entries still need checking against rbi.org.in.</p>
      </section>
    </>
  );
}

function RepoForm({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ effectiveOn: "", ratePct: "", source: "https://www.rbi.org.in" });
  const [error, setError] = useState("");
  return (
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      try {
        await api("/api/admin/repo-rates", { method: "POST", body: JSON.stringify({ ...f, ratePct: Number(f.ratePct) }) });
        onDone();
      } catch (err) { setError((err as Error).message); }
    }}>
      <h2>Add or correct a repo rate</h2>
      <Field label="Takes effect on" type="date" required value={f.effectiveOn} onChange={(e) => setF({ ...f, effectiveOn: e.target.value })} />
      <Field label="Rate (%)" type="number" step="0.01" required value={f.ratePct} onChange={(e) => setF({ ...f, ratePct: e.target.value })} />
      <Field label="Source" type="url" required value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} />
      {error && <p className="note bad" role="alert">{error}</p>}
      <button className="btn small">Save rate</button>
    </form>
  );
}

function LenderForm({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ name: "", kind: "bank", aliases: "", grievanceEmail: "", grievanceUrl: "", nodalOfficer: "", notes: "" });
  const [error, setError] = useState("");
  const bind = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  return (
    <form className="card" onSubmit={async (e) => {
      e.preventDefault();
      try {
        await api("/api/admin/lenders", { method: "POST", body: JSON.stringify(f) });
        onDone();
      } catch (err) { setError((err as Error).message); }
    }}>
      <h2>Add or update a lender</h2>
      <Field label="Name" required {...bind("name")} />
      <div className="field">
        <label htmlFor="kind">Type</label>
        <select id="kind" {...bind("kind")}>
          <option value="bank">Bank</option><option value="nbfc">NBFC</option><option value="hfc">Housing finance company</option>
          <option value="bureau">Credit bureau</option><option value="regulator">Regulator</option>
        </select>
      </div>
      <Field label="Other names" hint="As they appear on statements, separated by commas" {...bind("aliases")} />
      <Field label="Grievance email" type="email" {...bind("grievanceEmail")} />
      <Field label="Complaint web page" type="url" placeholder="https://" {...bind("grievanceUrl")} />
      <Field label="Principal Nodal Officer" {...bind("nodalOfficer")} />
      {error && <p className="note bad" role="alert">{error}</p>}
      <button className="btn small">Save lender</button>
      <small>Only add contacts you have checked on the lender&apos;s own website.</small>
    </form>
  );
}
