import { parseIndianDate } from "./dates";
import type { Transaction } from "./types";

/** Minimal CSV reader: quoted fields, escaped quotes, and comma, semicolon or tab separators. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const sample = src.slice(0, 4000);
  const sep = [",", ";", "\t"].sort((a, b) => sample.split(b).length - sample.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((x) => x.trim()));
}

const money = (s = "") => {
  const n = Number(s.replace(/[₹,\s]|INR|Rs\.?|CR\.?$|DR\.?$/gi, ""));
  return s && Number.isFinite(n) ? n : 0;
};

export function parseStatement(text: string): { transactions: Transaction[]; skipped: number } {
  const rows = parseCsv(text);
  const find = (r: string[], re: RegExp) => r.findIndex((c) => re.test(c));
  const DATE = /date/i, DESC = /narration|description|particulars|details|remarks/i;
  const DEBIT = /debit|withdrawal|^dr\.?$/i, CREDIT = /credit|deposit|^cr\.?$/i, AMOUNT = /amount/i;
  // Banks print account details above the table, so look for the heading row.
  const head = rows.findIndex(
    (r) => find(r, DATE) >= 0 && find(r, DESC) >= 0 && (find(r, DEBIT) >= 0 || find(r, AMOUNT) >= 0),
  );
  if (head < 0)
    throw new Error("We could not find the column headings. The file needs a date, a description, and debit and credit columns (or amount and type).");

  const h = rows[head];
  const date = find(h, DATE), desc = find(h, DESC), debit = find(h, DEBIT), credit = find(h, CREDIT), amount = find(h, AMOUNT);
  const separate = debit >= 0 && credit >= 0 && debit !== credit;
  const type = h.findIndex((c, i) => i !== amount && (/type/i.test(c) || /(dr|debit).*(cr|credit)/i.test(c)));
  if (!separate && (amount < 0 || type < 0))
    throw new Error("The file needs separate debit and credit columns, or an amount column with a debit/credit type column.");

  const transactions: Transaction[] = [];
  let skipped = 0;
  for (const r of rows.slice(head + 1)) {
    if (r.every((c) => !c)) continue;
    const on = parseIndianDate(r[date] ?? "");
    let value = 0;
    let kind: Transaction["kind"] | null = null;
    if (separate) {
      const out = Math.abs(money(r[debit])), into = Math.abs(money(r[credit]));
      value = out || into;
      kind = out > 0 ? "debit" : into > 0 ? "credit" : null;
    } else {
      value = Math.abs(money(r[amount]));
      kind = /^\s*(d|w)/i.test(r[type] ?? "") ? "debit" : /^\s*c/i.test(r[type] ?? "") ? "credit" : null;
    }
    if (on && kind && value > 0) transactions.push({ date: on, description: r[desc] ?? "", amount: value, kind });
    else skipped++;
  }
  if (!transactions.length)
    throw new Error("We found the headings but no transactions we could read. Check the date and amount columns.");
  transactions.sort((a, b) => a.date.localeCompare(b.date));
  return { transactions, skipped };
}
