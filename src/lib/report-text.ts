import { parseIndianDate } from "./dates";
import type { Account, AccountStatus, CreditReport, ISODate, PaymentRecord } from "./types";

const LABELS = [
  "MEMBER NAME", "ACCOUNT NUMBER", "ACCOUNT TYPE", "TYPE", "OWNERSHIP", "DATE OPENED/DISBURSED", "DATE OPENED", "OPENED",
  "DATE CLOSED", "CLOSED", "DATE OF LAST PAYMENT", "LAST PAYMENT", "DATE REPORTED", "REPORTED AND CERTIFIED",
  "SANCTIONED AMOUNT", "SANCTIONED AMT", "SANCTIONED", "HIGH CREDIT", "CREDIT LIMIT", "CASH LIMIT", "CURRENT BALANCE",
  "AMOUNT OVERDUE", "OVERDUE", "EMI AMOUNT", "EMI", "REPAYMENT TENURE", "PAYMENT FREQUENCY", "ACTUAL PAYMENT", "INTEREST RATE",
  "PMT HIST START", "PMT HIST END", "CREDIT FACILITY STATUS", "ACCOUNT STATUS", "STATUS", "COLLATERAL",
];
const SECTIONS = ["DAYS PAST DUE", "PAYMENT HISTORY"];
const esc = (s: string) => s.replace(/ /g, "\\s+");
/** A value ends at the next "LABEL:" or at the payment history. */
const NEXT = `(?=\\s+(?:(?:${LABELS.map(esc).join("|")})\\s*:|${SECTIONS.map(esc).join("|")})|\\s*$)`;

function field(block: string, ...names: string[]): string {
  for (const n of names) {
    const hit = new RegExp(`(?:^|\\s)${esc(n)}\\s*:\\s*(.*?)${NEXT}`, "i").exec(block);
    if (hit?.[1].trim()) return hit[1].trim();
  }
  return "";
}

const amount = (s: string) => {
  const hit = /\d[\d,]*/.exec(s);
  return hit ? Number(hit[0].replaceAll(",", "")) : undefined;
};
const date = (s: string): ISODate | undefined => {
  const hit = /\d{1,2}[-/]\d{1,2}[-/]\d{4}/.exec(s);
  return (hit && parseIndianDate(hit[0])) || undefined;
};

/** Payment history appears as code and month pairs, or as a row of codes above a row of months. */
export function parseHistory(text: string): { history: PaymentRecord[]; problem?: string } {
  const codes = text.match(/(?<![\w/-])(?:\d{3}|STD|SMA|SUB|DBT|LSS|XXX)(?![\w/,-])/g) ?? [];
  const months = [...text.matchAll(/(?<![\w/-])(0[1-9]|1[0-2])-(\d{2})(?![\w/-])/g)].map((m) => `20${m[2]}-${m[1]}`);
  if (!codes.length && !months.length) return { history: [] };
  if (codes.length !== months.length) return { history: [], problem: "payment history could not be read" };
  return {
    history: codes
      .map((c, i) => ({ month: months[i], dpd: c === "STD" ? 0 : Number(c) }))
      .filter((h) => Number.isFinite(h.dpd)),
    problem: codes.some((c) => ["SMA", "SUB", "DBT", "LSS"].includes(c))
      ? "some months use a code (SMA, SUB, DBT or LSS) instead of a number of days, so they were left out"
      : undefined,
  };
}

/** Best-effort reading of report text. The user always checks the result. Keeps no name, PAN or address. */
export function parseReportText(raw: string, today: ISODate): CreditReport {
  const text = raw.replace(/\s+/g, " ").trim();
  const warnings: string[] = [];
  const accounts: Account[] = [];
  const [preamble, ...blocks] = text.split(/MEMBER NAME\s*:/i);

  for (const b of blocks) {
    const block = `MEMBER NAME: ${b.replace(/\bENQUIR(?:Y|IES)\b.*$/i, "").trim()}`;
    const lender = field(block, "MEMBER NAME");
    const type = field(block, "ACCOUNT TYPE", "TYPE");
    if (!lender || !type) continue;
    const digits = field(block, "ACCOUNT NUMBER").split(" ")[0].replace(/[^A-Za-z0-9]/g, "");
    const last4 = /^x*$/i.test(digits) ? "" : digits.slice(-4);
    const openedOn = date(field(block, "DATE OPENED/DISBURSED", "DATE OPENED", "OPENED"));
    const closedOn = date(field(block, "DATE CLOSED", "CLOSED"));
    const statusText = field(block, "CREDIT FACILITY STATUS", "ACCOUNT STATUS", "STATUS").toLowerCase();
    const status: AccountStatus = /written/.test(statusText) ? "written-off"
      : /settled/.test(statusText) ? "settled"
      : closedOn || /closed/.test(statusText) ? "closed"
      : "active";
    const own = field(block, "OWNERSHIP").toLowerCase();
    const ownership = /guarant/.test(own) ? "guarantor" as const
      : /joint/.test(own) ? "joint" as const
      : /authori[sz]ed|add-?on/.test(own) ? "authorised-user" as const
      : undefined;
    const at = block.search(/DAYS PAST DUE|PAYMENT HISTORY/i);
    const { history, problem } = parseHistory(at >= 0 ? block.slice(at) : "");
    if (problem) warnings.push(`${lender}, ${type}: ${problem}.`);
    else if (!history.length) warnings.push(`${lender}, ${type}: no payment history found.`);
    const balance = amount(field(block, "CURRENT BALANCE"));
    if (balance === undefined) warnings.push(`${lender}, ${type}: balance not found, so it was set to ₹0.`);

    const stem = [lender, type, last4, openedOn ?? ""].join("-").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    let id = stem;
    for (let n = 2; accounts.some((a) => a.id === id); n++) id = `${stem}-${n}`;
    accounts.push({
      id, lender, type, last4, status, ownership, openedOn, history,
      balance: balance ?? 0,
      sanctioned: amount(field(block, "SANCTIONED AMOUNT", "SANCTIONED AMT", "SANCTIONED", "CREDIT LIMIT", "HIGH CREDIT")),
      emi: amount(field(block, "EMI AMOUNT", "EMI")) || undefined,
    });
  }
  if (!accounts.length)
    throw new Error("We could read this PDF but found no accounts in it. We may not support this layout yet. You can add accounts by hand instead.");

  const bureau = /experian/i.test(preamble) ? "Experian"
    : /crif|high\s?mark/i.test(preamble) ? "CRIF High Mark"
    : /equifax/i.test(preamble) ? "Equifax"
    : "TransUnion CIBIL";
  const score = Number(/SCORE\b[^0-9]{0,60}([3-9]\d{2})\b/i.exec(preamble)?.[1]);
  const reportDate = date(/(?:^|\s)DATE\s*:\s*(\S+)/i.exec(preamble)?.[1] ?? "");
  if (!reportDate) warnings.unshift("Report date not found, so today's date was used. Please correct it.");
  return {
    bureau,
    reportDate: reportDate ?? today,
    score: score >= 300 && score <= 900 ? score : undefined,
    accounts,
    warnings,
    reviewed: false,
  };
}
