import { addDays, addMonths, diffDays, dueDate, monthEnd, monthOf } from "./dates";
import { rupees, showDate, showMonth } from "./format";
import type { Account, CheckedFlag, CreditReport, Finding, ISODate, PaymentRecord, Transaction } from "./types";

const EARLY_DAYS = 10;
/** A debit can land after the due date when that date is a bank holiday. */
const GRACE_DAYS = 3;
const REVERSAL_DAYS = 5;

const COMMON_WORDS = new Set([
  "bank", "ltd", "limited", "finance", "financial", "services", "housing", "credit", "loan", "loans",
  "home", "india", "indian", "state", "national", "company", "corporation", "the", "and", "of", "pvt", "private",
]);
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

export const accountLabel = (a: Account) =>
  `${a.lender} ${a.type.toLowerCase()}${a.last4 ? ` ending ${a.last4}` : ""}`;

/** Does this bank narration name the lender or the loan account? */
export function namesLender(description: string, a: Account): boolean {
  const inText = words(description);
  if (a.last4.length === 4 && inText.some((w) => /\d/.test(w) && w.endsWith(a.last4.toLowerCase()))) return true;
  if (a.statementName?.trim()) return description.toLowerCase().includes(a.statementName.trim().toLowerCase());
  const name = words(a.lender);
  const tokens = name.filter((w) => w.length >= 3 && !COMMON_WORDS.has(w));
  const initials = name.filter((w) => !["of", "the", "and"].includes(w)).map((w) => w[0]).join("");
  if (initials.length >= 3) tokens.push(initials);
  return inText.some((w) => tokens.some((t) => w.startsWith(t)));
}

/** Removes debits that were returned, so a bounced EMI never counts as paid. */
export function withoutReversed(txns: Transaction[]): Transaction[] {
  const byDate = (a: Transaction, b: Transaction) => a.date.localeCompare(b.date);
  const debits = txns.filter((t) => t.kind === "debit").sort(byDate);
  const reversed = new Set<Transaction>();
  for (const c of txns.filter((t) => t.kind === "credit").sort(byDate)) {
    // The latest matching debit is the likeliest one to have been returned.
    const hit = debits
      .filter((d) => {
        const gap = diffDays(d.date, c.date);
        return !reversed.has(d) && Math.abs(d.amount - c.amount) < 1 && gap >= 0 && gap <= REVERSAL_DAYS;
      })
      .at(-1);
    if (hit) reversed.add(hit);
  }
  return debits.filter((d) => !reversed.has(d));
}

type LateResult = { finding: Finding } | { checked: CheckedFlag };

function checkLateFlag(
  a: Account,
  rec: PaymentRecord,
  report: CreditReport,
  payments: Transaction[],
  coverage: { from: ISODate; to: ISODate } | null,
): LateResult {
  const key = `late:${a.id}:${rec.month}`;
  const label = `${accountLabel(a)}: ${rec.dpd} days late in ${showMonth(rec.month)}`;
  const cannot = (reason: string): LateResult => ({ checked: { key, label, verdict: "cannot-check", reason } });

  if (!a.emi || !a.dueDay) return cannot("Add the EMI amount and due day for this account, then check again.");
  if (!coverage) return cannot("Add a bank statement that covers this month.");

  const end = monthEnd(rec.month);
  const asOf = end < report.reportDate ? end : report.reportDate;
  // The flag says the oldest unpaid EMI was due about `dpd` days before the month closed.
  const oldest = addDays(asOf, -rec.dpd);
  let m = monthOf(oldest);
  if (dueDate(m, a.dueDay) > oldest) m = addMonths(m, -1);
  const dues: ISODate[] = [];
  for (; m <= rec.month; m = addMonths(m, 1)) {
    const d = dueDate(m, a.dueDay);
    if (d <= asOf && (!a.openedOn || d > a.openedOn)) dues.push(d);
  }
  if (!dues.length) return cannot("No EMI was due in the period this flag covers. Check the due day and opening date.");
  const firstDue = dues[0], lastDue = dues[dues.length - 1];
  if (coverage.from > firstDue || coverage.to < lastDue)
    return cannot(
      `Your statement must cover ${showDate(firstDue)} to ${showDate(lastDue)}. It has entries from ${showDate(coverage.from)} to ${showDate(coverage.to)}.`,
    );

  const used = new Set<Transaction>();
  const matched: { due: ISODate; paid: Transaction; named: boolean }[] = [];
  for (const due of dues) {
    const options = payments
      .filter((t) => {
        const gap = diffDays(due, t.date);
        return !used.has(t) && Math.abs(t.amount - a.emi!) <= 1 && gap >= -EARLY_DAYS && gap <= GRACE_DAYS;
      })
      .map((t) => ({ due, paid: t, named: namesLender(t.description, a) }))
      .sort((x, y) => Number(y.named) - Number(x.named) || x.paid.date.localeCompare(y.paid.date));
    if (!options.length)
      return {
        checked: {
          key,
          label,
          verdict: "may-be-correct",
          reason: `We found no completed payment of ${rupees(a.emi)} around ${showDate(due)}. If you paid another way, check the amount or add that statement.`,
        },
      };
    used.add(options[0].paid);
    matched.push(options[0]);
  }

  const caveats: string[] = [];
  if (matched.some((x) => !x.named)) caveats.push("The bank entry matches the amount and date but does not name the lender.");
  if (matched.some((x) => x.paid.date > x.due))
    caveats.push("A payment landed up to 3 days after the due date. Check whether that date was a bank holiday.");
  if (a.history.some((h) => h.dpd > 0 && h.month < rec.month && h.month >= addMonths(rec.month, -3)))
    caveats.push("An earlier month is also marked late. Lenders apply payments to the oldest EMI first, so check nothing was unpaid before this.");

  return {
    finding: {
      key,
      kind: "late-but-paid",
      accountId: a.id,
      lender: a.lender,
      accountLabel: accountLabel(a),
      title: `Marked ${rec.dpd} days late, but the EMI was paid`,
      reportSays: `${rec.dpd} days past due in ${showMonth(rec.month)}`,
      evidenceSays: matched
        .map((x) => `${rupees(x.paid.amount)} paid on ${showDate(x.paid.date)} (due ${showDate(x.due)})`)
        .join("; "),
      confidence: caveats.length ? "medium" : "high",
      caveat: caveats.join(" ") || undefined,
      attachments: ["Bank statement showing these payments", "Loan statement from the lender", "Credit report page showing the late flag"],
    },
  };
}

export function detect(report: CreditReport, txns: Transaction[]): { findings: Finding[]; checked: CheckedFlag[] } {
  const findings: Finding[] = [];
  const checked: CheckedFlag[] = [];
  const dates = txns.map((t) => t.date).sort();
  const coverage = dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null;
  const payments = withoutReversed(txns);
  const seen: Account[] = [];

  for (const a of report.accounts) {
    const base = { accountId: a.id, lender: a.lender, accountLabel: accountLabel(a) };

    if (a.notMine) {
      findings.push({
        ...base,
        key: `not-mine:${a.id}`,
        kind: "not-mine",
        title: "An account you do not recognise",
        reportSays: `${a.type} with ${a.lender}${a.openedOn ? `, opened ${showDate(a.openedOn)}` : ""}, balance ${rupees(a.balance)}`,
        evidenceSays: "This account is not mine",
        confidence: "review",
        caveat: "This could be fraud or a mix-up with another person. Contact the lender now; do not wait for the bureau.",
        attachments: ["Identity proof, if the bureau asks for it", "Credit report page showing the account", "Police or cybercrime complaint, if you filed one"],
      });
      continue; // The other checks make no sense on someone else's account.
    }

    for (const rec of a.history.filter((h) => h.dpd > 0).sort((x, y) => x.month.localeCompare(y.month))) {
      if (a.ownership === "guarantor" || a.ownership === "authorised-user") {
        checked.push({
          key: `late:${a.id}:${rec.month}`,
          label: `${accountLabel(a)}: ${rec.dpd} days late in ${showMonth(rec.month)}`,
          verdict: "cannot-check",
          reason:
            a.ownership === "guarantor"
              ? "You are the guarantor, so the borrower makes these payments and your statement cannot prove them. Ask the borrower for their bank statement."
              : "You are an add-on user. The main cardholder's payments decide this, so ask them for their statement.",
        });
        continue;
      }
      const r = checkLateFlag(a, rec, report, payments, coverage);
      if ("finding" in r) findings.push(r.finding);
      else checked.push(r.checked);
    }

    if (a.closedByUserOn && a.status === "active" && a.closedByUserOn <= report.reportDate) {
      const recent = diffDays(a.closedByUserOn, report.reportDate) < 45;
      findings.push({
        ...base,
        key: `closed:${a.id}`,
        kind: "closed-but-active",
        title: "A closed account still shown as active",
        reportSays: `Active, balance ${rupees(a.balance)}`,
        evidenceSays: `Closed on ${showDate(a.closedByUserOn)}`,
        confidence: recent ? "medium" : "high",
        caveat: recent
          ? "It closed less than 45 days before this report, so the lender may not have reported it yet. A newer report may already be correct."
          : undefined,
        attachments: ["No Dues Certificate or closure letter", "Credit report page showing the account"],
      });
    }

    const twin = seen.find(
      (b) =>
        a.openedOn && a.openedOn === b.openedOn &&
        a.type.toLowerCase() === b.type.toLowerCase() &&
        a.lender.toLowerCase() === b.lender.toLowerCase() &&
        ((a.last4 && a.last4 === b.last4) || (a.sanctioned && a.sanctioned === b.sanctioned)),
    );
    if (twin)
      findings.push({
        ...base,
        key: `duplicate:${a.id}`,
        kind: "duplicate",
        title: "The same account may be listed twice",
        reportSays: `Two ${a.type.toLowerCase()} entries with ${a.lender}, both opened ${showDate(a.openedOn!)}`,
        evidenceSays: "Lender, type, opening date and amount or number all match",
        confidence: "medium",
        caveat: "Some lenders split one loan into two real accounts. Check your loan agreement first.",
        attachments: ["Loan agreement or sanction letter", "Credit report pages showing both entries"],
      });
    else seen.push(a);
  }

  const rank = { high: 0, review: 1, medium: 2 };
  findings.sort((x, y) => rank[x.confidence] - rank[y.confidence]);
  return { findings, checked };
}
