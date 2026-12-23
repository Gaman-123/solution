"use client";

import { useState, type FormEvent } from "react";
import type { Account, AccountStatus, Ownership } from "@/lib/types";
import { Field } from "./ui";

const TYPES = ["Home loan", "Personal loan", "Education loan", "Auto loan", "Two-wheeler loan", "Gold loan", "Consumer loan", "Credit card"];
const num = (s: string) => (s.trim() === "" ? undefined : Number(s));

export function AccountForm({
  account, today, onSave, onCancel, onRemove,
}: {
  account?: Account;
  today: string;
  onSave: (a: Account) => void;
  onCancel: () => void;
  onRemove?: () => void;
}) {
  const a = account;
  const [f, setF] = useState({
    lender: a?.lender ?? "",
    type: a?.type ?? "",
    last4: a?.last4 ?? "",
    status: a?.status ?? ("active" as AccountStatus),
    ownership: a?.ownership ?? ("individual" as Ownership),
    openedOn: a?.openedOn ?? "",
    balance: String(a?.balance ?? ""),
    sanctioned: String(a?.sanctioned ?? ""),
    emi: String(a?.emi ?? ""),
    dueDay: String(a?.dueDay ?? ""),
    statementName: a?.statementName ?? "",
    closedByUserOn: a?.closedByUserOn ?? "",
  });
  const [late, setLate] = useState(
    (a?.history ?? []).filter((h) => h.dpd > 0).map((h) => ({ month: h.month, dpd: String(h.dpd) })),
  );
  const [error, setError] = useState("");
  const bind = (k: keyof typeof f) => ({
    value: f[k],
    onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (late.some((l) => !/^\d{4}-\d{2}$/.test(l.month) || !(Number(l.dpd) > 0)))
      return setError("Each late month needs a month and a number of days above 0.");
    if (new Set(late.map((l) => l.month)).size !== late.length) return setError("The same month is listed twice.");
    const lateMonths = new Set(late.map((l) => l.month));
    const wasLate = new Set((a?.history ?? []).filter((h) => h.dpd > 0).map((h) => h.month));
    onSave({
      id: a?.id ?? crypto.randomUUID(),
      notMine: a?.notMine,
      lender: f.lender.trim(),
      type: f.type.trim(),
      last4: f.last4.trim(),
      status: f.status,
      ownership: f.ownership === "individual" ? undefined : f.ownership,
      openedOn: f.openedOn || undefined,
      balance: num(f.balance) ?? 0,
      sanctioned: num(f.sanctioned),
      emi: num(f.emi),
      dueDay: num(f.dueDay),
      statementName: f.statementName.trim() || undefined,
      closedByUserOn: f.closedByUserOn || undefined,
      history: [
        // A late month the user removed is kept as paid on time.
        ...(a?.history ?? [])
          .filter((h) => !lateMonths.has(h.month))
          .map((h) => (wasLate.has(h.month) ? { ...h, dpd: 0 } : h)),
        ...late.map((l) => ({ month: l.month, dpd: Number(l.dpd) })),
      ],
    });
  }

  return (
    <form className="account-form" onSubmit={submit}>
      <div className="grid">
        <Field label="Lender" required {...bind("lender")} />
        <Field label="Account type" required list="types" {...bind("type")} />
        <datalist id="types">{TYPES.map((t) => <option key={t} value={t} />)}</datalist>
        <Field label="Last 4 of account number" maxLength={4} pattern="[A-Za-z0-9]{4}" title="4 letters or digits" {...bind("last4")} />
        <div className="field">
          <label htmlFor="status">Status on report</label>
          <select id="status" {...bind("status")} onChange={(e) => setF({ ...f, status: e.target.value as AccountStatus })}>
            <option value="active">Active</option>
            <option value="closed">Closed</option>
            <option value="settled">Settled</option>
            <option value="written-off">Written off</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="ownership">Whose loan</label>
          <select id="ownership" value={f.ownership} onChange={(e) => setF({ ...f, ownership: e.target.value as Ownership })}>
            <option value="individual">Mine alone</option>
            <option value="joint">Joint, with someone else</option>
            <option value="guarantor">I am the guarantor</option>
            <option value="authorised-user">Add-on card user</option>
          </select>
        </div>
        <Field label="Opened on" type="date" max={today} {...bind("openedOn")} />
        <Field label="Balance on report (₹)" type="number" min={0} step="any" {...bind("balance")} />
        <Field label="Loan amount or card limit (₹)" type="number" min={0} step="any" {...bind("sanctioned")} />
        <Field label="EMI (₹)" type="number" min={1} step="any" {...bind("emi")} />
        <Field label="EMI due day" type="number" min={1} max={31} hint="Needed to check late flags" {...bind("dueDay")} />
        <Field label="Name on bank statement" hint="Only if it differs from the lender" {...bind("statementName")} />
        <Field label="Date you closed it" type="date" max={today} hint="Only if you have closed this account" {...bind("closedByUserOn")} />
      </div>
      <fieldset>
        <legend>Months the report marks as late</legend>
        {late.map((l, i) => (
          <div className="row" key={i}>
            <Field label="Month" type="month" required max={today.slice(0, 7)} value={l.month} placeholder="2026-03" pattern="\d{4}-\d{2}"
              onChange={(e) => setLate(late.map((x, j) => (j === i ? { ...x, month: e.target.value } : x)))} />
            <Field label="Days late" type="number" required min={1} max={999} value={l.dpd}
              onChange={(e) => setLate(late.map((x, j) => (j === i ? { ...x, dpd: e.target.value } : x)))} />
            <button type="button" className="link" onClick={() => setLate(late.filter((_, j) => j !== i))}>Remove</button>
          </div>
        ))}
        <button type="button" className="link" onClick={() => setLate([...late, { month: "", dpd: "30" }])}>Add a late month</button>
      </fieldset>
      {error && <p className="note bad" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn">Save account</button>
        <button type="button" className="btn quiet" onClick={onCancel}>Cancel</button>
        {onRemove && <button type="button" className="link danger" onClick={onRemove}>Remove account</button>}
      </div>
    </form>
  );
}
