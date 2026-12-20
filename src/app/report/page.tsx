"use client";

import Link from "next/link";
import { useState } from "react";
import { AccountForm } from "@/components/account-form";
import { ReportImport, StatementImport } from "@/components/importers";
import { useStore } from "@/components/store";
import { Field } from "@/components/ui";
import { plural, rupees } from "@/lib/format";
import type { Account, CreditReport } from "@/lib/types";

const BUREAUS = ["TransUnion CIBIL", "Experian", "CRIF High Mark", "Equifax"];
const STATUS = { active: "Active", closed: "Closed", settled: "Settled", "written-off": "Written off" };

export default function ReportPage() {
  const { state, today, findings, update } = useStore();
  const [editing, setEditing] = useState<string | null>(null);
  const r = state.report;

  const setReport = (change: Partial<CreditReport>) =>
    update((s) => (s.report ? { ...s, report: { ...s.report, ...change } } : s));
  const saveAccount = (a: Account) => {
    const list = r?.accounts ?? [];
    setReport({ accounts: list.some((x) => x.id === a.id) ? list.map((x) => (x.id === a.id ? a : x)) : [...list, a] });
    setEditing(null);
  };

  return (
    <>
      <h1>Your report</h1>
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
              update((s) => ({
                ...s,
                report: { bureau: BUREAUS[0], reportDate: today, accounts: [], reviewed: true, warnings: [] },
              }));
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
          <div className="grid">
            <div className="field">
              <label htmlFor="bureau">Bureau</label>
              <select id="bureau" value={r.bureau} onChange={(e) => setReport({ bureau: e.target.value })}>
                {BUREAUS.map((b) => <option key={b}>{b}</option>)}
              </select>
            </div>
            <Field
              label="Report date" type="date" max={today} value={r.reportDate}
              onChange={(e) => e.target.value && setReport({ reportDate: e.target.value })}
            />
            <Field
              label="Score" type="number" min={300} max={900} value={r.score ?? ""}
              onChange={(e) => setReport({ score: e.target.value ? Number(e.target.value) : undefined })}
            />
          </div>

          <h2>Accounts</h2>
          <ul className="accounts">
            {r.accounts.map((a) => {
              const late = a.history.filter((h) => h.dpd > 0).length;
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
                      </div>
                      <div>
                        <span className="num">{rupees(a.balance)}</span>
                        <span className="muted">{STATUS[a.status]}{late > 0 && `, ${plural(late, "late month")}`}</span>
                      </div>
                      <div className="account-actions">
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
        </>
      )}
    </>
  );
}
