"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, useStore } from "@/components/store";
import { DayTrack, ScoreChart } from "@/components/ui";
import { deadline } from "@/lib/deadline";
import { lakh, plural, rupees, showDate } from "@/lib/format";
import { emi } from "@/lib/loan";
import { transmission } from "@/lib/rate";
import { DISPUTE_RULES as R } from "@/lib/rules";
import { sample } from "@/lib/sample";
import type { AppState } from "@/lib/types";

export default function Home() {
  const { state } = useStore();
  return !state.report && !state.disputes.length && !state.loans?.length ? <Landing /> : <Dashboard />;
}

function Landing() {
  const { today, update, account } = useStore();
  const router = useRouter();
  return (
    <>
      <div className="hero">
        <p className="eyebrow">Credit report errors, fixed</p>
        <h1>Never pay <span>for their</span> mistake.</h1>
        <p className="lead">
          A wrong late flag can cost you a lower home loan rate. CreditShield finds report errors, proves them with your bank
          statement, writes the dispute and tracks the {R.resolutionDays}-day RBI limit. After that, you may be owed ₹{R.compensationPerDay} a day.
        </p>
        <div className="actions">
          <Link className="btn" href="/report">Check my report</Link>
          <button
            className="btn quiet"
            onClick={() => {
              update((s) => ({ ...s, ...(sample(today) as Partial<AppState>), isSample: true }));
              router.push("/");
            }}
          >
            Try with sample data
          </button>
          {!account && <Link className="link" href="/account">Sign in</Link>}
        </div>
      </div>
      <div className="steps">
        <div className="card"><b>01</b><h2>Find</h2><p className="muted">Compare your bureau report with your bank statement. Every late flag is checked against the EMIs you actually paid.</p></div>
        <div className="card"><b>02</b><h2>Dispute</h2><p className="muted">Get the bureau, lender, escalation and Ombudsman letters, with the evidence to attach. You send them yourself.</p></div>
        <div className="card"><b>03</b><h2>Track</h2><p className="muted">Day {R.lenderDays}, day {R.resolutionDays} and the Ombudsman window, with reminders and the compensation you may be owed.</p></div>
        <div className="card"><b>04</b><h2>Save</h2><p className="muted">See your real loan rate, whether rate cuts reached you, and what a lower rate or prepayment is worth.</p></div>
      </div>
      <div className="proof">
        <span><strong>{R.lenderDays} days</strong>for the lender to correct</span>
        <span><strong>₹{R.compensationPerDay} a day</strong>after day {R.resolutionDays}</span>
        <span><strong>Free</strong>RBI Ombudsman complaint</span>
      </div>
    </>
  );
}

function Dashboard() {
  const { state, today, findings, alerts, repo, account, assistant, assistantBy } = useStore();
  const r = state.report;
  const disputed = new Set(state.disputes.map((d) => d.finding.key));
  const open = findings.filter((f) => !disputed.has(f.key) && !state.dismissed.includes(f.key));
  const active = state.disputes.filter((d) => !d.resolvedOn);
  const owed = state.disputes.reduce((sum, d) => sum + (d.compensationReceived ? 0 : deadline(d, today)?.compensation ?? 0), 0);
  const prev = (state.scores ?? []).filter((p) => r && p.reportDate < r.reportDate).at(-1);
  const repoGain = (state.loans ?? []).reduce((sum, l) => {
    const t = transmission(l, repo, today);
    return t.status === "cut-not-passed" ? sum - t.emiChange : sum;
  }, 0);
  const loan = state.loans?.[0];

  return (
    <>
      <div className="loan-head">
        <h1>{account?.name ? `Hello, ${account.name.split(" ")[0]}` : "Your credit, checked"}</h1>
        {r && <p className="muted">{r.bureau} report of {showDate(r.reportDate)}</p>}
      </div>

      <div className="tiles">
        <Link className="tile score" href="/report">
          <span className="label">Credit score</span>
          <span className="value lime num">{r?.score ?? "—"}</span>
          {prev && r?.score ? (
            <span className={r.score < prev.score ? "danger" : "muted"}>
              {r.score < prev.score ? "▼" : r.score > prev.score ? "▲" : "="} {Math.abs(r.score - prev.score)} since {showDate(prev.reportDate)}
            </span>
          ) : <span className="muted">From your latest report</span>}
        </Link>
        <Link className="tile" href="/issues">
          <span className="label">Possible errors</span>
          <span className="value num">{r?.reviewed ? open.length : "—"}</span>
          <span className="muted">{r?.reviewed ? (open.length ? "Waiting for you" : "None open") : "Check your report first"}</span>
        </Link>
        <Link className="tile" href="/disputes">
          <span className="label">Open disputes</span>
          <span className="value num">{active.length}</span>
          <span className="muted">{owed ? `${rupees(owed)} compensation may be owed` : "No delays so far"}</span>
        </Link>
        <Link className="tile" href="/savings">
          <span className="label">Home loan rate</span>
          <span className="value num">{loan ? `${loan.ratePct.toFixed(2)}%` : "—"}</span>
          <span className="muted">
            {repoGain > 0 ? `${rupees(repoGain)} a month not passed on` : loan ? `${rupees(loan.emi)} EMI` : "Add a loan to see savings"}
          </span>
        </Link>
      </div>

      <section id="alerts">
        <h2>{alerts.length ? "What needs attention" : "Nothing needs attention"}</h2>
        {alerts.length > 0 ? (
          <ul className="alerts">
            {alerts.slice(0, 8).map((a) => (
              <li key={a.id}>
                <Link className={`alert ${a.level}`} href={a.href}>
                  <strong>{a.title}</strong>
                  <span>{a.body}</span>
                  <i aria-hidden>Open →</i>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">We will show deadlines, report changes and missed rate cuts here.</p>
        )}
      </section>

      {r && !r.reviewed && (
        <p className="note warn">
          Check the details we read from your PDF before we look for errors. <Link href="/report">Check my report</Link>
        </p>
      )}

      <div className="two">
        {open.length > 0 && (
          <section className="callout hot">
            <h2>{plural(open.length, "possible error")} on your report</h2>
            <ul className="plain">
              {open.slice(0, 4).map((f) => (
                <li key={f.key}><strong>{f.title}</strong><br /><span className="muted">{f.accountLabel}</span></li>
              ))}
            </ul>
            <Link className="btn" href="/issues">Review the evidence</Link>
          </section>
        )}
        {(state.scores?.length ?? 0) > 1 && (
          <section className="card">
            <h2>Score history</h2>
            <ScoreChart points={state.scores!} />
            <Link className="link" href="/report#changes">What changed</Link>
          </section>
        )}
      </div>

      {active.length > 0 && (
        <section>
          <h2>Open disputes</h2>
          {active.map((d) => {
            const v = deadline(d, today);
            return (
              <Link className="dispute-card" key={d.id} href={`/disputes/${d.id}`}>
                <span className="split">
                  <strong>{d.finding.accountLabel}</strong>
                  <span>{!v ? "Not filed yet" : v.delayDays ? `${rupees(v.compensation)} may be owed` : `${plural(v.daysLeft, "day")} left`}</span>
                </span>
                {v && <DayTrack view={v} />}
              </Link>
            );
          })}
        </section>
      )}

      {loan && <LoanTeaser outstanding={loan.outstanding} rate={loan.ratePct} months={loan.monthsLeft} />}
      {assistant && <Ask signedIn={!!account} by={assistantBy} />}
    </>
  );
}

function LoanTeaser({ outstanding, rate, months }: { outstanding: number; rate: number; months: number }) {
  const cut = 0.5;
  const saving = (emi(outstanding, rate, months) - emi(outstanding, rate - cut, months)) * months;
  return (
    <section className="card">
      <p className="eyebrow">Your rate vs what you could pay</p>
      <h2>A {cut}% lower rate would save about <span className="accent">{lakh(saving)}</span> in interest.</h2>
      <p className="muted">Fixing report errors first gives you a stronger case when you ask your bank for a lower rate.</p>
      <Link className="btn quiet" href="/savings">See my loan</Link>
    </section>
  );
}

function Ask({ signedIn, by }: { signedIn: boolean; by: string }) {
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (!signedIn)
    return (
      <section className="ask card">
        <h2>Ask about your report</h2>
        <p className="muted"><Link href="/account">Sign in</Link> to ask questions in plain English or Hindi.</p>
      </section>
    );
  return (
    <section className="ask card">
      <h2>Ask about your report</h2>
      <form
        className="row"
        style={{ width: "100%" }}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            setAnswer((await api<{ answer: string }>("/api/assistant", { method: "POST", body: JSON.stringify({ question: q }) })).answer);
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="field" style={{ flex: 1, minWidth: "14rem" }}>
          <label htmlFor="ask">Your question</label>
          <input id="ask" maxLength={1000} placeholder="Why did my score drop this month?" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="btn" disabled={busy || !q.trim()}>{busy ? "Thinking…" : "Ask"}</button>
      </form>
      {error && <p className="note bad" role="alert">{error} {/permission/.test(error) && <Link href="/account">Turn it on</Link>}</p>}
      {answer && <div className="answer" aria-live="polite">{answer}</div>}
      <p className="muted">Answers come from {by}, using a summary of your report without your name or account numbers. Check anything important.</p>
    </section>
  );
}
