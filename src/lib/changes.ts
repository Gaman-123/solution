import { accountLabel } from "./detect";
import { showMonth } from "./format";
import type { Account, CreditReport, ISODate, ReportChange } from "./types";

const STATUS: Record<Account["status"], string> = {
  active: "active", closed: "closed", settled: "settled", "written-off": "written off",
};
const keyOf = (a: Account) => [a.lender, a.type, a.last4].map((x) => x.trim().toLowerCase()).join("|");

/** What changed between the last report and this one. */
export function diffReports(prev: CreditReport, next: CreditReport, foundOn: ISODate): ReportChange[] {
  const out: ReportChange[] = [];
  const add = (c: Omit<ReportChange, "id" | "foundOn">, key: string) =>
    out.push({ ...c, id: `${next.reportDate}:${c.kind}:${key}`, foundOn });
  const before = new Map(prev.accounts.map((a) => [keyOf(a), a]));
  const after = new Map(next.accounts.map((a) => [keyOf(a), a]));

  if (prev.score && next.score && prev.score !== next.score) {
    const up = next.score > prev.score;
    add({
      kind: "score",
      severity: up ? "good" : "bad",
      detail: `Your score went ${up ? "up" : "down"} from ${prev.score} to ${next.score}.`,
    }, "score");
  }

  for (const [k, a] of after) {
    const old = before.get(k);
    if (!old) {
      add({
        kind: "new-account",
        severity: "info",
        accountLabel: accountLabel(a),
        detail: `A new ${a.type.toLowerCase()} appeared. If you did not open it, mark it "Not mine" now.`,
      }, k);
      continue;
    }
    if (old.status !== a.status)
      add({
        kind: "status",
        severity: a.status === "closed" ? "good" : a.status === "active" ? "info" : "bad",
        accountLabel: accountLabel(a),
        detail: `Status changed from ${STATUS[old.status]} to ${STATUS[a.status]}.`,
      }, k);
    const wasLate = new Map(old.history.map((h) => [h.month, h.dpd]));
    for (const h of a.history)
      if (h.dpd > 0 && (wasLate.get(h.month) ?? 0) === 0)
        add({
          kind: "new-late",
          severity: "bad",
          accountLabel: accountLabel(a),
          detail: `Newly marked ${h.dpd} days late for ${showMonth(h.month)}. If you paid on time, check it on the Issues page.`,
        }, `${k}|${h.month}`);
  }
  for (const [k, a] of before)
    if (!after.has(k))
      add({ kind: "account-gone", severity: "info", accountLabel: accountLabel(a), detail: "This account is no longer on your report." }, k);

  return out;
}
