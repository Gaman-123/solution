"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AccountForm } from "@/components/account-form";
import { ReportImport, StatementImport } from "@/components/importers";
import { useStore } from "@/components/store";
import { Field, ScoreChart } from "@/components/ui";
import { plural, rupees, showDate } from "@/lib/format";
import { impliedRate } from "@/lib/rate";
import type { Account, AppState, CreditReport, Loan, Ownership } from "@/lib/types";

const BUREAUS = ["TransUnion CIBIL", "Experian", "CRIF High Mark", "Equifax"];
const STATUS = { active: "Active", closed: "Closed", settled: "Settled", "written-off": "Written off" };
const OWNERS: Record<Ownership, string> = {
  individual: "Yours",
  joint: "Joint",
  guarantor: "You are guarantor",
  "authorised-user": "Add-on card",
};
const isLoan = (a: Account) => !/card/i.test(a.type);

/** Keeps the score of a confirmed report in the history. */
function withScore(s: AppState): AppState {
  const r = s.report;
  if (!r?.score) return s;
  const rest = (s.scores ?? []).filter((p) => !(p.reportDate === r.reportDate && p.bureau === r.bureau));
  return { ...s, scores: [...rest, { reportDate: r.reportDate, bureau: r.bureau, score: r.score }] };
}

export default function ReportPage() {
  const { state, today, findings, update } = useStore();
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const r = state.report;

  const setReport = (change: Partial<CreditReport>) =>
    update((s) => (s.report ? withScore({ ...s, report: { ...s.report, ...change } }) : s));
  const saveAccount = (a: Account) => {
    const list = r?.accounts ?? [];
    setReport({ accounts: list.some((x) => x.id === a.id) ? list.map((x) => (x.id === a.id ? a : x)) : [...list, a] });
    setEditing(null);
  };
  const track = (a: Account) => {
    const implied = r ? impliedRate(a, r.reportDate) : null;
    const loan: Loan = {
      id: crypto.randomUUID(),
      accountId: a.id,
      lender: a.lender,
      label: `${a.type}${a.last4 ? ` ending ${a.last4}` : ""}`,
      outstanding: a.balance,
      ratePct: implied?.ratePct ?? 9,
      rateSince: r?.reportDate ?? today,
      monthsLeft: implied?.monthsLeft ?? 240,
      emi: a.emi ?? 0,
      benchmark: /home|housing/i.test(a.type) ? "repo" : "other",
      resetMonths: 3,
    };
    update((s) => ({ ...s, loans: [...(s.loans ?? []), loan] }));
    router.push(`/savings#${loan.id}`);
  };
  const changes = state.changes ?? [];
  const unseen = changes.filter((c) => !c.seen).length;

  return (
    <>
      <div className="loan-head">
        <h1>Your report</h1>
        {r?.score && <p className="lead">Score <strong className="accent">{r.score}</strong></p>}
      </div>
      <div className="imports">
        <ReportImport />
        <StatementImport />
      </div>

      {!r ? (
        <p>
          No PDF?{" "}
          <button
            className="link"
            onClick={() => {
              update((s) => ({ ...s, report: { bureau: BUREAUS[0], reportDate: today, accounts: [], reviewed: true, warnings: [] } }));
              setEditing("new");
            }}
          >
            Add accounts by hand
          </button>
        </p>
      ) : (
        <>
          {!r.reviewed && (
            <section className="callout hot">
              <h2>Check these details against your PDF</h2>
              <p>We read {plural(r.accounts.length, "account")}. Automatic reading can make mistakes, so compare each one.</p>
              {r.warnings.length > 0 && <ul>{r.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
              <button className="btn" onClick={() => setReport({ reviewed: true })}>These details are right</button>
            </section>
          )}
          {r.reviewed && r.accounts.length > 0 && (
            <p className="note">
              {findings.length ? `${plural(findings.length, "possible error")} found.` : "No errors found so far."}{" "}
              <Link href="/issues">See what we checked</Link>
            </p>
          )}

          {(changes.length > 0 || (state.scores?.length ?? 0) > 1) && (
            <div className="two">
              {changes.length > 0 && (
                <section id="changes">
                  <h2>Changes since your last report</h2>
                  <ul className="changes">
                    {changes.slice(0, 10).map((c) => (
                      <li key={c.id} className={c.severity}>
                        {c.accountLabel && <strong>{c.accountLabel}</strong>}
                        <span>{c.detail}</span>
                        <small>Found {showDate(c.foundOn)}</small>
                      </li>
                    ))}
                  </ul>
                  {unseen > 0 && (
                    <button className="link" onClick={() => update((s) => ({ ...s, changes: (s.changes ?? []).map((c) => ({ ...c, seen: true })) }))}>
                      Mark {plural(unseen, "change")} as seen
                    </button>
                  )}
                </section>
              )}
              {(state.scores?.length ?? 0) > 1 && (
                <section className="card">
                  <h2>Score history</h2>
                  <ScoreChart points={state.scores!} />
                  <p className="muted">From each report you added. Different bureaus score differently.</p>
                </section>
              )}
            </div>
          )}

          <div className="grid">
            <div className="field">
              <label htmlFor="bureau">Bureau</label>
              <select id="bureau" value={r.bureau} onChange={(e) => setReport({ bureau: e.target.value })}>
                {BUREAUS.map((b) => <option key={b}>{b}</option>)}
              </select>
            </div>
            <Field label="Report date" type="date" max={today} value={r.reportDate}
              onChange={(e) => e.target.value && setReport({ reportDate: e.target.value })} />
            <Field label="Score" type="number" min={300} max={900} value={r.score ?? ""}
              onChange={(e) => setReport({ score: e.target.value ? Number(e.target.value) : undefined })} />
          </div>

          <h2>Accounts</h2>
          <ul className="accounts">
            {r.accounts.map((a) => {
              const late = a.history.filter((h) => h.dpd > 0).length;
              const implied = a.status === "active" && isLoan(a) ? impliedRate(a, r.reportDate) : null;
              const tracked = state.loans?.some((l) => l.accountId === a.id);
              return (
                <li key={a.id}>
                  {editing === a.id ? (
                    <AccountForm
                      account={a} today={today} onSave={saveAccount} onCancel={() => setEditing(null)}
                      onRemove={() => {
                        setReport({ accounts: r.accounts.filter((x) => x.id !== a.id) });
                        setEditing(null);
                      }}
                    />
                  ) : (
                    <div className="account">
                      <div>
                        <strong>{a.lender}</strong>
                        <span className="muted">{a.type}{a.last4 && `, ending ${a.last4}`}</span>
                        {a.ownership && a.ownership !== "individual" && <span className="badge">{OWNERS[a.ownership]}</span>}
                      </div>
                      <div>
                        <span className="num">{rupees(a.balance)}</span>
                        <span className="muted">{STATUS[a.status]}{late > 0 && `, ${plural(late, "late month")}`}</span>
                        {implied && <span className="badge lime">About {implied.ratePct.toFixed(2)}% interest</span>}
                      </div>
                      <div className="account-actions">
                        {implied && !tracked && <button className="link" onClick={() => track(a)}>Track loan</button>}
                        <label className="check">
                          <input type="checkbox" checked={!!a.notMine} onChange={(e) => saveAccount({ ...a, notMine: e.target.checked })} />
                          Not mine
                        </label>
                        <button className="link" aria-label={`Edit ${a.lender} ${a.type}`} onClick={() => setEditing(a.id)}>Edit</button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {editing === "new" ? (
            <AccountForm today={today} onSave={saveAccount} onCancel={() => setEditing(null)} />
          ) : (
            <button className="btn quiet" onClick={() => setEditing("new")}>Add an account</button>
          )}
          {r.accounts.some((a) => a.ownership === "joint" || a.ownership === "guarantor") && (
            <section className="card">
              <h2>Loans you share</h2>
              <p className="muted">
                Joint loans and loans you guarantee are on your report too. If the other person pays late, your score falls as well.
                Ask them to set up automatic payment, and check these accounts every month.
              </p>
            </section>
          )}
          <p className="muted">
            Interest rates marked “about” are worked out from the amount lent, the EMI and the balance on the report. They are estimates.
          </p>
        </>
      )}
    </>
  );
}
