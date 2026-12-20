import { addDays, addWorkingDays, diffDays, maxDate } from "./dates";
import { DISPUTE_RULES as R, OMBUDSMAN_RULES as O } from "./rules";
import type { Dispute, ISODate } from "./types";

export interface DeadlineView {
  day: number;
  lenderDue: ISODate;
  resolutionDue: ISODate;
  daysLeft: number;
  delayDays: number;
  compensation: number;
  compensationDue?: ISODate;
  stage: "lender" | "bureau" | "overdue" | "resolved";
  ombudsman: { open: boolean; from: ISODate; lastDay: ISODate; expired: boolean };
}

export function deadline(
  d: Pick<Dispute, "filedOn" | "resolvedOn" | "unsatisfiedReplyOn">,
  today: ISODate,
): DeadlineView | null {
  if (!d.filedOn) return null;
  const day = Math.max(0, diffDays(d.filedOn, d.resolvedOn ?? today));
  const resolutionDue = addDays(d.filedOn, R.resolutionDays);
  // Day 31 is the first day of delay.
  const delayDays = Math.max(0, day - R.resolutionDays);

  const afterWait = addDays(resolutionDue, 1);
  const from = d.unsatisfiedReplyOn && d.unsatisfiedReplyOn < afterWait ? d.unsatisfiedReplyOn : afterWait;
  const lastDay = addDays(maxDate(resolutionDue, d.unsatisfiedReplyOn ?? resolutionDue), O.filingWindowDays);

  return {
    day,
    lenderDue: addDays(d.filedOn, R.lenderDays),
    resolutionDue,
    daysLeft: Math.max(0, R.resolutionDays - day),
    delayDays,
    compensation: delayDays * R.compensationPerDay,
    compensationDue:
      d.resolvedOn && delayDays > 0 ? addWorkingDays(d.resolvedOn, R.compensationCreditWorkingDays) : undefined,
    stage: d.resolvedOn ? "resolved" : delayDays > 0 ? "overdue" : day > R.lenderDays ? "bureau" : "lender",
    ombudsman: { open: today >= from && today <= lastDay, from, lastDay, expired: today > lastDay },
  };
}

/** Calendar file with the key dates, so reminders work without a server. */
export function calendarFile(d: Dispute, v: DeadlineView): string {
  const compact = (x: ISODate) => x.replaceAll("-", "");
  const esc = (s: string) => s.replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
  const events: [string, ISODate, string][] = [
    ["lender", v.lenderDue, `Day 21: ask ${d.finding.lender} if the correction was sent`],
    ["limit", v.resolutionDue, `Day 30: ${d.finding.lender} dispute should be resolved`],
    ["ombudsman", v.ombudsman.lastDay, "Last day to take this dispute to the RBI Ombudsman"],
  ];
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CreditShield//MVP//EN",
    ...events.flatMap(([id, on, title]) => [
      "BEGIN:VEVENT",
      `UID:${d.id}-${id}@creditshield`,
      `DTSTAMP:${compact(d.createdOn)}T000000Z`,
      `DTSTART;VALUE=DATE:${compact(on)}`,
      `DTEND;VALUE=DATE:${compact(addDays(on, 1))}`,
      `SUMMARY:${esc(title)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(title)}`,
      "TRIGGER:PT9H",
      "END:VALARM",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
