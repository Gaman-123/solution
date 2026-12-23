import { parseIndianDate } from "./dates";
import type { ISODate, ReplyKind } from "./types";

export interface ReadReply {
  kind: ReplyKind;
  date?: ISODate;
  reference?: string;
  nextStep: string;
}

const PATTERNS: [ReplyKind, RegExp][] = [
  // Refusals first: "cannot be corrected" must not count as "corrected".
  ["rejected", /\b(cannot|can ?not|unable to|could not|not possible to)\b[^.]{0,40}\b(accept|acced|agree|consider|modif|correct|chang|amend|update|remov)|\b(data|information|details?|status)\b[^.]{0,30}\b(is|are|was|were) (correct|accurate)\b|\b(data|information|details?|status)\b[^.]{0,30}\b(is|are|was|were|has been) (correctly|accurately) reported|\breported correctly\b|\bno (change|discrepancy|error)\b|\b(rejected|declined)\b/i],
  ["resolved", /\b(has|have) been (corrected|rectified|updated|modified|amended|resolved|removed)\b|\bcorrection[^.]{0,30}\b(sent|submitted|carried out|completed)\b|\bdispute[^.]{0,30}\bresolved\b|\bupdated in (our|the) records\b/i],
  ["needs-documents", /\b(please|kindly|request you to) (provide|share|submit|send|furnish)\b|\bdocuments? (are |is )?(required|needed)\b|\bproof of\b/i],
  ["acknowledged", /\b(received|registered|acknowledge|ticket|service request|complaint (no|number|id))\b/i],
];

const NEXT: Record<ReplyKind, string> = {
  resolved: "Download a fresh credit report in a few days and check the correction is there. Then mark this dispute resolved.",
  rejected:
    "If you disagree, you can go to the RBI Ombudsman now; you do not have to wait for 30 days. Use the Ombudsman summary below.",
  "needs-documents": "Send the documents they asked for and add a note here. The 30 days still count from when you first filed.",
  acknowledged: "This only confirms they received it. Save the reference number. The 30 days still count from when you filed.",
  unclear: "We could not tell what this reply means. Read it carefully and add a note in your own words.",
};

/** Reads a lender or bureau reply pasted from email, using fixed rules. */
export function readReply(text: string): ReadReply {
  const kind = PATTERNS.find(([, re]) => re.test(text))?.[0] ?? "unclear";
    // The number itself must contain a digit, so words such as "reference to" are skipped.
  const ref = /\b(?:ref(?:erence)?|ticket|sr|service request|request|complaint|dispute)\b\s*(?:no\.?|number|id|#)?\s*[:#-]?\s*((?=[A-Z0-9/-]*\d)[A-Z0-9][A-Z0-9/-]{4,})/i.exec(text);
  const date = text
    .match(/\b\d{1,2}[-/. ](?:\d{1,2}|[A-Za-z]{3,9})[-/., ]+\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b/g)
    ?.map(parseIndianDate)
    .find((d): d is ISODate => !!d);
  return { kind, date, reference: ref?.[1], nextStep: NEXT[kind] };
}
