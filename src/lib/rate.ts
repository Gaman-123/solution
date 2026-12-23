import { addDays, diffDays, monthOf } from "./dates";
import { emi } from "./loan";
import type { Account, ISODate, Loan } from "./types";

/** What is left of a loan after `n` monthly payments. */
export function balanceAfter(principal: number, ratePct: number, payment: number, n: number): number {
  const r = ratePct / 1200;
  if (r === 0) return principal - payment * n;
  const g = (1 + r) ** n;
  return principal * g - (payment * (g - 1)) / r;
}

/** Months to clear a balance at a payment, or null if the payment never clears it. */
export function monthsToClear(balance: number, ratePct: number, payment: number): number | null {
  const r = ratePct / 1200;
  if (payment <= 0) return null;
  if (r === 0) return Math.ceil(balance / payment);
  if (r * balance >= payment) return null;
  return Math.ceil(-Math.log(1 - (r * balance) / payment) / Math.log(1 + r));
}

const monthsBetween = (from: ISODate, to: ISODate) => {
  const [a, b] = [monthOf(from), monthOf(to)].map((m) => {
    const [y, mo] = m.split("-").map(Number);
    return y * 12 + mo;
  });
  return b - a;
};

export interface ImpliedRate {
  ratePct: number;
  monthsPaid: number;
  monthsLeft: number | null;
  caveat: string;
}

/**
 * Works out the interest rate from what the bureau report already shows:
 * the amount lent, the EMI, the balance now, and how long the loan has run.
 * No tenure is needed, so the user types nothing.
 */
export function impliedRate(a: Pick<Account, "sanctioned" | "emi" | "balance" | "openedOn">, reportDate: ISODate): ImpliedRate | null {
  const { sanctioned, emi: pay, balance, openedOn } = a;
  if (!sanctioned || !pay || !openedOn || balance <= 0 || balance >= sanctioned) return null;
  // The first EMI is usually due the month after the loan starts.
  const monthsPaid = monthsBetween(openedOn, reportDate) - 1;
  if (monthsPaid < 6) return null;
  const gap = (rate: number) => balanceAfter(sanctioned, rate, pay, monthsPaid) - balance;
  let lo = 0.5, hi = 30;
  // The balance left grows with the rate. If no rate in range fits, the figures do not describe a normal loan.
  if (gap(lo) > 0 || gap(hi) < 0) return null;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (gap(mid) > 0) hi = mid;
    else lo = mid;
  }
  const ratePct = Math.round(((lo + hi) / 2) * 100) / 100;
  return {
    ratePct,
    monthsPaid,
    monthsLeft: monthsToClear(balance, ratePct, pay),
    caveat:
      "Worked out from the report, so it is an estimate. It is off if the loan was paid out in parts, if you prepaid, or if the rate changed. Check it against your loan statement.",
  };
}

export interface Prepayment {
  baseMonths: number;
  baseInterest: number;
  newMonths: number;
  newInterest: number;
  interestSaved: number;
  monthsSaved: number;
}

function simulate(balance: number, ratePct: number, payment: number, lumpSum = 0) {
  let b = Math.max(0, balance - lumpSum), months = 0, interest = 0;
  while (b > 0.005 && months < 1200) {
    const i = (b * ratePct) / 1200;
    interest += i;
    b = Math.max(0, b + i - payment);
    months++;
  }
  return { months, interest };
}

/** The effect of paying a lump sum now and/or a little extra every month. */
export function prepayment(l: Pick<Loan, "outstanding" | "ratePct" | "emi">, lumpSum: number, extraMonthly: number): Prepayment | null {
  if (monthsToClear(l.outstanding, l.ratePct, l.emi) === null) return null;
  const base = simulate(l.outstanding, l.ratePct, l.emi);
  const next = simulate(l.outstanding, l.ratePct, l.emi + Math.max(0, extraMonthly), Math.max(0, lumpSum));
  return {
    baseMonths: base.months,
    baseInterest: base.interest,
    newMonths: next.months,
    newInterest: next.interest,
    interestSaved: base.interest - next.interest,
    monthsSaved: base.months - next.months,
  };
}

export interface RepoRate {
  effectiveOn: ISODate;
  ratePct: number;
  verified?: boolean;
}

export const rateOn = (history: RepoRate[], on: ISODate) =>
  [...history].sort((a, b) => a.effectiveOn.localeCompare(b.effectiveOn)).filter((h) => h.effectiveOn <= on).at(-1);

export type Transmission =
  | { status: "not-repo"; message: string }
  | { status: "no-data"; message: string }
  | { status: "up-to-date"; message: string }
  | { status: "change-coming" | "cut-not-passed" | "hike"; message: string; expectedRate: number; dueBy: ISODate; emiChange: number; changes: RepoRate[] };

/**
 * Checks whether repo rate changes since the loan's last rate change have reached it.
 * Repo-linked loans must reset at least once every three months.
 */
export function transmission(l: Loan, history: RepoRate[], today: ISODate): Transmission {
  if (l.benchmark !== "repo")
    return {
      status: "not-repo",
      message:
        l.benchmark === "fixed"
          ? "Fixed-rate loans do not follow the repo rate."
          : "This loan follows the bank's own benchmark, which moves more slowly than the repo rate. Ask whether you can switch to a repo-linked rate.",
    };
  const base = rateOn(history, l.rateSince);
  if (!base) return { status: "no-data", message: "We do not have repo rate history from when your current rate started." };
  const changes = history
    .filter((h) => h.effectiveOn > l.rateSince && h.effectiveOn <= today)
    .sort((a, b) => a.effectiveOn.localeCompare(b.effectiveOn));
  const delta = changes.length ? changes[changes.length - 1].ratePct - base.ratePct : 0;
  if (!changes.length || Math.abs(delta) < 0.005)
    return { status: "up-to-date", message: "No repo rate change since your rate was last set." };

  const expectedRate = Math.round((l.ratePct + delta) * 100) / 100;
  const dueBy = addDays(changes[0].effectiveOn, l.resetMonths * 31);
  const emiChange = emi(l.outstanding, expectedRate, l.monthsLeft) - emi(l.outstanding, l.ratePct, l.monthsLeft);
  const moved = `${Math.abs(delta).toFixed(2)} percentage points`;
  if (delta > 0)
    return {
      status: "hike",
      expectedRate,
      dueBy,
      emiChange,
      changes,
      message: `The repo rate rose by ${moved}. Expect your rate to rise to about ${expectedRate.toFixed(2)}% at the next reset. Banks often add months instead of raising the EMI, so ask which they did.`,
    };
  const late = diffDays(dueBy, today) > 0;
  return {
    status: late ? "cut-not-passed" : "change-coming",
    expectedRate,
    dueBy,
    emiChange,
    changes,
    message: late
      ? `The repo rate fell by ${moved}, but your rate has not changed. It should be about ${expectedRate.toFixed(2)}% by now. Ask your bank when the cut will be applied.`
      : `The repo rate fell by ${moved}. Your rate should fall to about ${expectedRate.toFixed(2)}% at the next reset.`,
  };
}

export const scoreBand = (score?: number) =>
  !score ? null : score < 650 ? "Below 650" : score < 700 ? "650 to 699" : score < 750 ? "700 to 749" : score < 800 ? "750 to 799" : "800 and above";
