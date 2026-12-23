import { addDays, diffDays } from "./dates";
import { deadline } from "./deadline";
import { plural, rupees, showDate } from "./format";
import { DISPUTE_RULES as R } from "./rules";
import { transmission, type RepoRate } from "./rate";
import type { AppState, Dispute, ISODate } from "./types";

export interface Alert {
  /** Stable per dispute and kind, so a reminder is stored and sent only once. */
  id: string;
  disputeId?: string;
  kind: string;
  level: "urgent" | "soon" | "info";
  title: string;
  body: string;
  href: string;
  dueOn: ISODate;
}

const ORDER = { urgent: 0, soon: 1, info: 2 };

/** Reminders for one dispute. The daily server job uses the same rules. */
export function disputeAlerts(d: Dispute, today: ISODate): Alert[] {
  const out: Alert[] = [];
  const href = `/disputes/${d.id}`;
  const who = d.finding.accountLabel;
  const add = (kind: string, level: Alert["level"], title: string, body: string, dueOn: ISODate) =>
    out.push({ id: `${d.id}:${kind}`, disputeId: d.id, kind, level, title, body, href, dueOn });

  const v = deadline(d, today);
  if (!v) {
    if (diffDays(d.createdOn, today) >= 3)
      add("not-filed", "info", "Send your dispute", `The dispute about ${who} is drafted but not filed. The 30 days start only when you file.`, d.createdOn);
    return out;
  }
  if (v.stage === "resolved") {
    if (v.delayDays > 0 && !d.compensationReceived && v.compensationDue && today > v.compensationDue)
      add("compensation-late", "urgent", `${rupees(v.compensation)} compensation is late`,
        `It was due by ${showDate(v.compensationDue)}. Write to the lender, then the Ombudsman if it is not paid.`, v.compensationDue);
    return out;
  }
  if (v.stage === "lender" && v.day >= R.lenderDays - 3)
    add("lender-due", "soon", `Day ${R.lenderDays} is on ${showDate(v.lenderDue)}`,
      `${d.finding.lender} must send the correction to the bureau by then. Ask them if it was sent.`, v.lenderDue);
  if (v.stage === "bureau")
    add("lender-passed", "soon", `${d.finding.lender}'s ${R.lenderDays} days are over`,
      `Ask whether the correction was sent. The dispute must be settled by ${showDate(v.resolutionDue)}.`, v.lenderDue);
  if (v.delayDays > 0)
    add("overdue", "urgent", `${plural(v.delayDays, "day")} late: ${rupees(v.compensation)} may be owed`,
      `The dispute about ${who} passed the ${R.resolutionDays}-day limit. Send the escalation letter.`, addDays(v.resolutionDue, 1));
  if (v.ombudsman.open && diffDays(today, v.ombudsman.lastDay) <= 14)
    add("ombudsman-closing", "urgent", "Last days to go to the RBI Ombudsman",
      `You can complain until ${showDate(v.ombudsman.lastDay)}.`, v.ombudsman.lastDay);
  return out;
}

export function alerts(state: AppState, today: ISODate, repo: RepoRate[] = []): Alert[] {
  const out = state.disputes.flatMap((d) => disputeAlerts(d, today));
  for (const c of state.changes ?? [])
    if (!c.seen && c.severity === "bad")
      out.push({ id: `change:${c.id}`, kind: "change", level: "urgent", title: c.accountLabel ?? "Your report changed", body: c.detail, href: "/report#changes", dueOn: c.foundOn });
  for (const l of state.loans ?? []) {
    const t = transmission(l, repo, today);
    if (t.status === "cut-not-passed")
      out.push({ id: `repo:${l.id}`, kind: "repo", level: "soon", title: `Rate cut not passed on: ${l.label}`, body: t.message, href: "/savings", dueOn: t.dueBy });
  }
  return out.sort((a, b) => ORDER[a.level] - ORDER[b.level] || a.dueOn.localeCompare(b.dueOn));
}
