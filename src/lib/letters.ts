import { deadline } from "./deadline";
import { plural, rupees, showDate } from "./format";
import { DISPUTE_RULES as R } from "./rules";
import type { Dispute, DraftKind, Finding, ISODate } from "./types";

const ASK: Record<Finding["kind"], string> = {
  "late-but-paid": "Please correct the payment history for this period to show that the EMI was paid on time.",
  "closed-but-active": "Please update this account to Closed, with a zero balance and the correct closure date.",
  duplicate: "Please check whether both entries are the same account and remove the duplicate.",
  "not-mine":
    "I did not open this account. Please investigate it, remove it from my credit report, and tell me what documents were used to open it.",
};

const list = (items: string[]) => items.map((x) => `- ${x}`).join("\n");

export function draft(kind: DraftKind, d: Dispute, today: ISODate): string {
  const f = d.finding;
  const ref = d.reference || "[complaint reference number]";
  const filed = d.filedOn ? showDate(d.filedOn) : "[date you filed the complaint]";
  const v = deadline(d, today);
  const ask = ASK[f.kind];
  const facts = [
    `Account: ${f.accountLabel}`,
    "Full account number: [your full account number]",
    `My credit report shows: ${f.reportSays}`,
    `The correct position: ${f.evidenceSays}`,
  ].join("\n");
  const sign = "Regards,\n[Your full name]\n[Your registered mobile number and email]";
  const delay = v?.delayDays
    ? `\n\nThis complaint ${d.resolvedOn ? "was resolved" : "is now"} ${plural(v.delayDays, "day")} beyond the ${R.resolutionDays}-day limit. Under the RBI framework of 26 October 2023 (RBI/2023-24/72), I request compensation of ₹${R.compensationPerDay} per calendar day of delay, which is ${rupees(v.compensation)} as of ${showDate(d.resolvedOn ?? today)}.`
    : "";

  switch (kind) {
    case "bureau":
      return `Subject: Request to correct my credit report: ${f.lender}

To ${d.bureau},

My credit report contains information that I believe is wrong.

${facts}

${ask}

Attached:
${list(f.attachments)}

Please send me the complaint number now, and the corrected report once this is resolved.

${sign}`;
    case "lender":
      return `Subject: Wrong credit bureau reporting on my account

To the Customer Grievance team, ${f.lender},

You have reported information to ${d.bureau} that I believe is wrong.

${facts}

${ask}

Please send the corrected information to every credit bureau you report to within ${R.lenderDays} days of this complaint, and confirm to me in writing when you have done so.

Attached:
${list(f.attachments)}

${sign}`;
    case "escalation":
      return `Subject: Escalation of unresolved complaint ${ref}

To the Principal Nodal Officer, ${f.lender},

I complained about wrong credit reporting on ${filed}, reference ${ref}. ${d.unsatisfiedReplyOn ? `The reply I received on ${showDate(d.unsatisfiedReplyOn)} did not resolve it.` : "It has not been resolved."}

${facts}

${ask}${delay}

Attached:
${list([...f.attachments, "My original complaint and any replies"])}

If this is not resolved, I intend to take it to the RBI Ombudsman.

${sign}`;
    case "ombudsman":
      return `Summary for the RBI Ombudsman complaint form

Complaint against: [${f.lender} or ${d.bureau}, whichever you complained to first]
First complaint made on: ${filed}
Reference: ${ref}
Reply received: ${d.unsatisfiedReplyOn ? `${showDate(d.unsatisfiedReplyOn)}, not satisfactory` : "None that resolved the complaint"}

${facts}

What I am asking for:
${ask}${delay}

Check before filing: this matter is not pending before, or already decided by, a court, tribunal or consumer forum.

Documents to upload:
${list([...f.attachments, "Original complaint, acknowledgement and all replies"])}`;
  }
}
