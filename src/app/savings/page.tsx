"use client";

import { useEffect, useState } from "react";
import { api, useStore } from "@/components/store";
import { download, Field } from "@/components/ui";
import { lakh, plural, rupees, showDate } from "@/lib/format";
import { emi, savings, validateSavings } from "@/lib/loan";
import { impliedRate, prepayment, rateOn, scoreBand, transmission } from "@/lib/rate";
import type { Account, Benchmark, Loan } from "@/lib/types";

const span = (m: number) => {
  const y = Math.floor(m / 12), r = m % 12;
  return [y && plural(y, "year"), r && plural(r, "month")].filter(Boolean).join(" ") || "0 months";
};
const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
const BENCH: Record<Benchmark, string> = { repo: "Repo rate (EBLR)", mclr: "Bank's MCLR", fixed: "Fixed rate", other: "Other or not sure" };

export default function LoansPage() {
  const { state, today, update } = useStore();
  const loans = state.loans ?? [];
  const r = state.report;
  const untracked = (r?.accounts ?? []).filter(
    (a) => a.status === "active" && !a.notMine && !/card/i.test(a.type) && !loans.some((l) => l.accountId === a.id) && impliedRate(a, r!.reportDate),
  );
  const [adding, setAdding] = useState(false);

  // Opening /savings#id scrolls to that loan once the page has drawn.
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  const add = (l: Loan) => update((s) => ({ ...s, loans: [...(s.loans ?? []), l] }));
  const fromAccount = (a: Account) => {
    const implied = impliedRate(a, r!.reportDate)!;
    add({
      id: crypto.randomUUID(), accountId: a.id, lender: a.lender, label: `${a.type}${a.last4 ? ` ending ${a.last4}` : ""}`,
      outstanding: a.balance, ratePct: implied.ratePct, rateSince: r!.reportDate, monthsLeft: implied.monthsLeft ?? 240,
      emi: a.emi!, benchmark: /home|housing/i.test(a.type) ? "repo" : "other", resetMonths: 3,
    });
  };

  return (
    <>
      <div className="hero" style={{ paddingTop: 0 }}>
        <p className="eyebrow">Loans</p>
        <h1 style={{ fontSize: "clamp(2.2rem, 6vw, 4rem)" }}>Your rate vs <span>what you deserve.</span></h1>
        <p className="lead">See your real interest rate, whether rate cuts reached you, and what a lower rate or a prepayment is worth.</p>
      </div>

      {untracked.length > 0 && (
        <section className="callout hot">
          <h2>Loans on your report</h2>
          <p>We worked out the interest rate from your report. Add a loan to check it.</p>
          <ul className="plain">
            {untracked.map((a) => (
              <li key={a.id} className="split" style={{ alignItems: "center", width: "100%" }}>
                <span><strong>{a.lender}</strong> <span className="muted">{a.type}, about {impliedRate(a, r!.reportDate)!.ratePct.toFixed(2)}%</span></span>
                <button className="btn small" onClick={() => fromAccount(a)}>Add this loan</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {loans.map((l) => <LoanCard key={l.id} loan={l} />)}

      {adding ? (
        <LoanForm today={today} onSave={(l) => { add(l); setAdding(false); }} onCancel={() => setAdding(false)} />
      ) : (
        <button className="btn quiet" onClick={() => setAdding(true)}>{loans.length ? "Add another loan" : "Add a loan by hand"}</button>
      )}

      {!loans.length && <Calculator />}
      <RepoHistory />
    </>
  );
}

function LoanCard({ loan: l }: { loan: Loan }) {
  const { state, today, repo, update } = useStore();
  const [editing, setEditing] = useState(false);
  const set = (change: Partial<Loan>) => update((s) => ({ ...s, loans: (s.loans ?? []).map((x) => (x.id === l.id ? { ...x, ...change } : x)) }));
  const t = transmission(l, repo, today);
  const repoNow = rateOn(repo, today);
  const account = state.report?.accounts.find((a) => a.id === l.accountId);

  return (
    <section className="card" id={l.id}>
      <div className="loan-head">
        <div>
          <h2>{l.label}</h2>
          <p className="muted">{l.lender} · {BENCH[l.benchmark]}</p>
        </div>
        <div className="actions">
          <button className="link" onClick={() => setEditing(!editing)}>{editing ? "Close" : "Edit"}</button>
          <button className="link danger" onClick={() => {
            if (window.confirm(`Stop tracking ${l.label}?`)) update((s) => ({ ...s, loans: (s.loans ?? []).filter((x) => x.id !== l.id) }));
          }}>Remove</button>
        </div>
      </div>
      <dl className="facts">
        <div><dt>You owe</dt><dd className="num">{lakh(l.outstanding)}</dd></div>
        <div><dt>Interest rate</dt><dd className="num">{l.ratePct.toFixed(2)}%</dd></div>
        <div><dt>EMI</dt><dd className="num">{rupees(l.emi)}</dd></div>
        <div><dt>Time left</dt><dd>{span(l.monthsLeft)}</dd></div>
        {repoNow && l.benchmark === "repo" && <div><dt>Spread over repo</dt><dd className="num">{(l.ratePct - repoNow.ratePct).toFixed(2)}%</dd></div>}
      </dl>
      {account && <p className="muted">Rate and time left were worked out from your report. Check them against your loan statement and edit if needed.</p>}
      {editing && <LoanForm loan={l} today={today} onSave={(x) => { set(x); setEditing(false); }} onCancel={() => setEditing(false)} />}

      <div className={`note ${t.status === "cut-not-passed" ? "bad" : t.status === "hike" || t.status === "change-coming" ? "warn" : ""}`} style={{ width: "100%" }}>
        <strong>Repo rate check. </strong>{t.message}
        {"emiChange" in t && t.emiChange !== 0 && (
          <> At your balance that is about {rupees(Math.abs(t.emiChange))} a month {t.emiChange < 0 ? "less" : "more"} on the same tenure.</>
        )}
        {t.status !== "not-repo" && t.status !== "no-data" && <> Your rate was set on {showDate(l.rateSince)}.</>}
      </div>

      <Peers loan={l} />
      <Calculator loan={l} />
      <Prepay loan={l} />
      <RateLetter loan={l} />
    </section>
  );
}

function Peers({ loan: l }: { loan: Loan }) {
  const { state } = useStore();
  const band = scoreBand(state.report?.score);
  const [peer, setPeer] = useState<{ peers: number; median: number | null; low: number | null; minimum?: number } | null>(null);
  useEffect(() => {
    if (band) api<typeof peer>(`/api/benchmark?band=${encodeURIComponent(band)}`).then(setPeer).catch(() => setPeer(null));
  }, [band]);
  if (!band || !/home|housing/i.test(l.label)) return null;
  if (!peer?.median)
    return (
      <p className="muted">
        People like you: we compare your rate with other CreditShield users who have a score of {band.toLowerCase()} once at least{" "}
        {peer?.minimum ?? 5} of them have shared a home loan.
      </p>
    );
  const lo = Math.min(peer.low ?? peer.median, l.ratePct) - 0.5, hi = Math.max(peer.median, l.ratePct) + 0.5;
  const at = (x: number) => `${((x - lo) / (hi - lo)) * 100}%`;
  return (
    <div style={{ width: "100%" }}>
      <h3>People like you</h3>
      <div className="meter" role="img" aria-label={`You pay ${l.ratePct}%. Borrowers with a similar score pay ${peer.median.toFixed(2)}% in the middle.`}>
        <span style={{ left: at(peer.median) }}><b>Similar scores {peer.median.toFixed(2)}%</b></span>
        <span className="you" style={{ left: at(l.ratePct) }}><b>You {l.ratePct.toFixed(2)}%</b></span>
      </div>
      <p className="muted">Middle rate of {peer.peers} home loans from users with a score of {band.toLowerCase()}.</p>
    </div>
  );
}

function Calculator({ loan }: { loan?: Loan }) {
  const [f, setF] = useState({
    principal: String(loan ? Math.round(loan.outstanding) : 5_000_000),
    years: String(loan ? Math.round((loan.monthsLeft / 12) * 10) / 10 : 20),
    currentRate: String(loan?.ratePct ?? 8.85),
    newRate: String(loan ? Math.round((loan.ratePct - 0.5) * 100) / 100 : 8.25),
    fees: "25000",
    keepYears: "10",
  });
  const bind = (k: keyof typeof f) => ({
    value: f[k], type: "number", step: "any", min: 0,
    onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }),
  });
  const input = {
    principal: num(f.principal), months: Math.round(num(f.years) * 12), currentRate: num(f.currentRate),
    newRate: num(f.newRate), fees: num(f.fees), keepYears: num(f.keepYears),
  };
  const error = validateSavings(input);
  const s = error ? null : savings(input);
  const kept = span(Math.min(input.months, Math.round(input.keepYears * 12)));

  return (
    <div style={{ width: "100%", display: "grid", gap: "1rem" }}>
      <h3>What is a lower rate worth?</h3>
      <div className="calc">
        <form onSubmit={(e) => e.preventDefault()}>
          {!loan && <Field label="Amount you still owe (₹)" {...bind("principal")} />}
          {!loan && <Field label="Years left" {...bind("years")} />}
          {!loan && <Field label="Your rate now (%)" {...bind("currentRate")} />}
          <Field label="Rate you hope to get (%)" hint="Your lender decides the real rate" {...bind("newRate")} />
          <Field label="Cost of switching lenders (₹)" hint="Processing, legal, valuation and stamp duty" {...bind("fees")} />
          <Field label="Years you will keep the loan" {...bind("keepYears")} />
        </form>
        <div aria-live="polite">
          {!s ? (
            <p className="note bad">{error}</p>
          ) : (
            <>
              <section className="best">
                <h2>Keep your EMI the same</h2>
                <p className="big num">{lakh(s.sameEmiInterest)}</p>
                <p>less interest, and your loan ends {span(s.monthsSooner)} sooner.</p>
              </section>
              <section className="alt">
                <h2>Take the lower EMI</h2>
                <p className="big num">{lakh(s.lowerEmiInterest)}</p>
                <p className="muted">less interest. Your EMI falls by {rupees(s.monthlySaving)}, from {rupees(s.currentEmi)} to {rupees(s.newEmi)}.</p>
              </section>
              <p className={s.netWhileKept > 0 ? "note" : "note bad"}>
                {input.fees > 0 && `If you move lenders, the lower EMI covers the ${rupees(input.fees)} cost after ${span(s.breakEvenMonths)}. `}
                {s.netWhileKept > 0
                  ? `Kept for ${kept}, you save about ${lakh(s.netWhileKept)} after costs.`
                  : `Kept for ${kept}, moving costs ${lakh(-s.netWhileKept)} more than it saves.`}{" "}
                Ask your current bank first. It is usually cheaper than moving.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Prepay({ loan: l }: { loan: Loan }) {
  const [lump, setLump] = useState("100000");
  const [extra, setExtra] = useState("5000");
  const p = prepayment(l, Math.max(0, num(lump) || 0), Math.max(0, num(extra) || 0));
  return (
    <div style={{ width: "100%", display: "grid", gap: "0.8rem" }}>
      <h3>Pay a little extra</h3>
      <div className="row">
        <Field label="One-time payment now (₹)" type="number" min={0} step="any" value={lump} onChange={(e) => setLump(e.target.value)} />
        <Field label="Extra every month (₹)" type="number" min={0} step="any" value={extra} onChange={(e) => setExtra(e.target.value)} />
      </div>
      {p ? (
        <p className="lead" aria-live="polite">
          You would save <strong className="accent">{lakh(p.interestSaved)}</strong> in interest and finish{" "}
          <strong>{span(p.monthsSaved)}</strong> sooner.
        </p>
      ) : (
        <p className="note bad">This EMI does not cover the interest, so check the figures above.</p>
      )}
      <p className="muted">Floating-rate home loans to individuals usually have no prepayment charge. Check your loan agreement.</p>
    </div>
  );
}

function RateLetter({ loan: l }: { loan: Loan }) {
  const { state, repo, today } = useStore();
  const [open, setOpen] = useState(false);
  const score = state.report?.score;
  const repoNow = rateOn(repo, today);
  const text = `Subject: Request to review the interest rate on my ${l.label.toLowerCase()}

To the Branch Manager, ${l.lender},

I have a ${l.label.toLowerCase()} with you. My current rate is ${l.ratePct.toFixed(2)}%${repoNow && l.benchmark === "repo" ? `, which is ${(l.ratePct - repoNow.ratePct).toFixed(2)} percentage points above the repo rate of ${repoNow.ratePct.toFixed(2)}%` : ""}.
${score ? `\nMy credit score is now ${score}, and I have paid my EMIs regularly.` : "\nI have paid my EMIs regularly."} New borrowers are being offered lower rates, and I would like to stay with you.

Please review my rate and tell me the lowest rate you can offer${l.benchmark !== "repo" ? ", including whether I can move to a repo-linked rate" : ""}, along with any one-time charge.

Loan account number: [your loan account number]

Regards,
[Your full name]
[Your registered mobile number]`;
  return (
    <div style={{ width: "100%", display: "grid", gap: "0.7rem", justifyItems: "start" }}>
      <button className="link" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Hide" : "Write"} a letter asking for a lower rate</button>
      {open && (
        <>
          <textarea rows={14} readOnly value={text} aria-label="Rate review letter" />
          <div className="actions">
            <button className="btn small" onClick={() => void navigator.clipboard.writeText(text).catch(() => {})}>Copy letter</button>
            <button className="btn quiet small" onClick={() => download("rate-review-letter.txt", text)}>Download</button>
          </div>
        </>
      )}
    </div>
  );
}

function LoanForm({ loan, today, onSave, onCancel }: { loan?: Loan; today: string; onSave: (l: Loan) => void; onCancel: () => void }) {
  const [f, setF] = useState({
    label: loan?.label ?? "Home loan",
    lender: loan?.lender ?? "",
    outstanding: String(loan?.outstanding ?? ""),
    ratePct: String(loan?.ratePct ?? ""),
    rateSince: loan?.rateSince ?? today,
    monthsLeft: String(loan?.monthsLeft ?? ""),
    emi: String(loan?.emi ?? ""),
    benchmark: loan?.benchmark ?? ("repo" as Benchmark),
  });
  const [error, setError] = useState("");
  const bind = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  return (
    <form
      className="account-form"
      style={{ width: "100%" }}
      onSubmit={(e) => {
        e.preventDefault();
        const outstanding = num(f.outstanding), ratePct = num(f.ratePct), monthsLeft = Math.round(num(f.monthsLeft));
        if (!(outstanding > 0) || !(ratePct > 0 && ratePct < 40) || !(monthsLeft >= 1 && monthsLeft <= 480))
          return setError("Enter the amount you owe, a rate between 0% and 40%, and 1 to 480 months left.");
        const pay = num(f.emi) > 0 ? num(f.emi) : Math.round(emi(outstanding, ratePct, monthsLeft));
        onSave({
          id: loan?.id ?? crypto.randomUUID(), accountId: loan?.accountId, label: f.label.trim() || "Loan", lender: f.lender.trim() || "My lender",
          outstanding, ratePct, rateSince: f.rateSince || today, monthsLeft, emi: pay, benchmark: f.benchmark, resetMonths: loan?.resetMonths ?? 3,
        });
      }}
    >
      <div className="grid">
        <Field label="Name" required {...bind("label")} />
        <Field label="Lender" {...bind("lender")} />
        <Field label="Amount you owe (₹)" type="number" min={1} step="any" required {...bind("outstanding")} />
        <Field label="Interest rate (%)" type="number" min={0.01} max={39.99} step="any" required {...bind("ratePct")} />
        <Field label="Months left" type="number" min={1} max={480} required {...bind("monthsLeft")} />
        <Field label="EMI (₹)" type="number" min={1} step="any" hint="Leave empty to work it out" {...bind("emi")} />
        <Field label="Rate last changed on" type="date" max={today} hint="From your loan statement" {...bind("rateSince")} />
        <div className="field">
          <label htmlFor="bench">Rate linked to</label>
          <select id="bench" value={f.benchmark} onChange={(e) => setF({ ...f, benchmark: e.target.value as Benchmark })}>
            {(Object.keys(BENCH) as Benchmark[]).map((k) => <option key={k} value={k}>{BENCH[k]}</option>)}
          </select>
        </div>
      </div>
      {error && <p className="note bad" role="alert">{error}</p>}
      <div className="actions">
        <button className="btn">Save loan</button>
        <button type="button" className="btn quiet" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function RepoHistory() {
  const { repo } = useStore();
  const list = [...repo].sort((a, b) => b.effectiveOn.localeCompare(a.effectiveOn));
  return (
    <section>
      <h2>RBI repo rate</h2>
      <div className="scroll">
        <table className="table">
          <thead><tr><th>From</th><th>Rate</th><th>Checked</th></tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.effectiveOn}>
                <td>{showDate(r.effectiveOn)}</td>
                <td className="num">{r.ratePct.toFixed(2)}%</td>
                <td className="muted">{r.verified ? "Checked against RBI" : "Not yet checked"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">Repo-linked home loans must reset at least every three months. The operations team keeps this list up to date.</p>
    </section>
  );
}
