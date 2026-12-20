"use client";

import { useState } from "react";
import { useStore } from "@/components/store";
import { Field } from "@/components/ui";
import { lakh, plural, rupees, showDate } from "@/lib/format";
import { savings, validateSavings } from "@/lib/loan";
import { REPO_RATE } from "@/lib/rules";

const span = (m: number) => {
  const y = Math.floor(m / 12), r = m % 12;
  return [y && plural(y, "year"), r && plural(r, "month")].filter(Boolean).join(" ") || "0 months";
};
const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
const spread = (rate: number) => `${(rate - REPO_RATE.percent).toFixed(2)}%`;

export default function SavingsPage() {
  const { state } = useStore();
  const home = state.report?.accounts.find(
    (a) => /home|housing/i.test(a.type) && a.status === "active" && !a.notMine && a.balance > 0,
  );
  const [f, setF] = useState({
    principal: String(home?.balance ?? 5_000_000),
    years: "20",
    currentRate: "8.85",
    newRate: "8.25",
    fees: "25000",
    keepYears: "10",
  });
  const bind = (k: keyof typeof f) => ({
    value: f[k],
    type: "number",
    step: "any",
    min: 0,
    onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }),
  });

  const input = {
    principal: num(f.principal),
    months: Math.round(num(f.years) * 12),
    currentRate: num(f.currentRate),
    newRate: num(f.newRate),
    fees: num(f.fees),
    keepYears: num(f.keepYears),
  };
  const error = validateSavings(input);
  const s = error ? null : savings(input);
  const kept = span(Math.min(input.months, Math.round(input.keepYears * 12)));

  return (
    <>
      <h1>What is a lower rate worth?</h1>
      <p className="lead">Estimate the saving before you ask your bank or move your loan.</p>
      <div className="calc">
        <form onSubmit={(e) => e.preventDefault()}>
          <Field label="Amount you still owe (₹)" hint={home ? `From your ${home.lender} loan` : undefined} {...bind("principal")} />
          <Field label="Years left" {...bind("years")} />
          <Field label="Your rate now (%)" {...bind("currentRate")} />
          <Field label="Rate you hope to get (%)" hint="Your lender decides the real rate" {...bind("newRate")} />
          <Field label="Cost of switching (₹)" hint="Processing, legal, valuation and stamp duty" {...bind("fees")} />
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
                <p>
                  less interest, and your loan ends {span(s.monthsSooner)} sooner. You keep paying {rupees(s.currentEmi)} a month.
                </p>
              </section>
              <section className="alt">
                <h2>Take the lower EMI</h2>
                <p className="big num">{lakh(s.lowerEmiInterest)}</p>
                <p>
                  less interest. Your EMI falls by {rupees(s.monthlySaving)}, from {rupees(s.currentEmi)} to {rupees(s.newEmi)}.
                </p>
              </section>
              <section className={s.netWhileKept > 0 ? "note" : "note bad"}>
                <h3>If you switch lenders</h3>
                <p>
                  {input.fees > 0 && `The lower EMI covers the ${rupees(input.fees)} cost after ${span(s.breakEvenMonths)}. `}
                  {s.netWhileKept > 0
                    ? `If you keep the loan for ${kept}, you save about ${lakh(s.netWhileKept)} in interest after costs.`
                    : `If you keep the loan for ${kept}, switching costs ${lakh(-s.netWhileKept)} more than it saves.`}{" "}
                  Ask your current bank first. It is usually cheaper than moving.
                </p>
              </section>
            </>
          )}
        </div>
      </div>
      <section>
        <h2>Can I get this rate?</h2>
        <p>
          A better score does not cut an existing loan's rate by itself. On a repo-linked loan you pay the repo rate, now{" "}
          {REPO_RATE.percent.toFixed(2)}%, plus your bank's spread.
          {s && input.newRate > REPO_RATE.percent &&
            ` Your example needs the spread to fall from ${spread(input.currentRate)} to ${spread(input.newRate)}.`}{" "}
          Banks may reduce it to keep a good customer, but they do not have to.
        </p>
        <p className="muted">
          Estimates assume both rates stay the same for the whole loan. Repo rate as of {showDate(REPO_RATE.asOf)} (
          <a href={REPO_RATE.source} target="_blank" rel="noreferrer">source</a>). Check your agreement for prepayment charges.
        </p>
      </section>
    </>
  );
}
