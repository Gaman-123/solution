import { describe, expect, it } from "vitest";
import { addDays, addWorkingDays, dueDate, parseIndianDate, todayIST } from "./dates";
import { calendarFile, deadline } from "./deadline";
import { detect, namesLender } from "./detect";
import { draft } from "./letters";
import { savings, validateSavings } from "./loan";
import { parseHistory, parseReportText } from "./report-text";
import { sample } from "./sample";
import { parseStatement } from "./statement";
import type { Account, CreditReport, Dispute, Transaction } from "./types";

const loan: Account = {
  id: "a", lender: "Sahyadri Bank", type: "Education loan", last4: "4417", status: "active",
  openedOn: "2023-01-10", balance: 1, emi: 10000, dueDay: 5, history: [{ month: "2026-03", dpd: 30 }],
};
const report = (...accounts: Account[]): CreditReport => ({
  bureau: "TransUnion CIBIL", reportDate: "2026-05-10", accounts, reviewed: true, warnings: [],
});
const t = (date: string, amount = 10000, kind: Transaction["kind"] = "debit", description = "ACH SAHYADRI 4417"): Transaction => ({
  date, amount, kind, description,
});
const edges = [t("2026-01-01", 5, "debit", "x"), t("2026-05-01", 5, "debit", "x")];

describe("dates", () => {
  it("uses the Indian calendar day", () => {
    expect(todayIST(new Date("2026-03-01T18:29:00Z"))).toBe("2026-03-01");
    expect(todayIST(new Date("2026-03-01T18:30:00Z"))).toBe("2026-03-02");
  });
  it("reads day-first dates and rejects impossible ones", () => {
    expect(parseIndianDate("03/04/2026")).toBe("2026-04-03");
    expect(parseIndianDate("3-Apr-26")).toBe("2026-04-03");
    expect(parseIndianDate("31/02/2026")).toBeNull();
  });
  it("clamps due days and skips weekends", () => {
    expect(dueDate("2026-02", 31)).toBe("2026-02-28");
    expect(addWorkingDays("2026-12-18", 5)).toBe("2026-12-25");
  });
});

describe("late flag check", () => {
  it("flags an error when every EMI in the period was paid", () => {
    const r = detect(report(loan), [...edges, t("2026-02-05"), t("2026-03-05")]);
    expect(r.findings[0]).toMatchObject({ kind: "late-but-paid", confidence: "high" });
  });
  it("does not flag when the older EMI was missed", () => {
    const r = detect(report(loan), [...edges, t("2026-03-05")]);
    expect(r.findings).toHaveLength(0);
    expect(r.checked[0].verdict).toBe("may-be-correct");
  });
  it("does not count a bounced payment", () => {
    const r = detect(report(loan), [...edges, t("2026-02-05"), t("2026-02-07", 10000, "credit", "ACH RETURN"), t("2026-03-05")]);
    expect(r.findings).toHaveLength(0);
  });
  it("accepts an on-time retry after a bounce", () => {
    const r = detect(report(loan), [...edges, t("2026-02-04"), t("2026-02-04", 10000, "credit", "RETURN"), t("2026-02-05"), t("2026-03-05")]);
    expect(r.findings).toHaveLength(1);
  });
  it("lowers confidence when the lender is not named or payment was days late", () => {
    const anon = detect(report(loan), [...edges, t("2026-02-05", 10000, "debit", "ACH 99"), t("2026-03-05")]);
    expect(anon.findings[0].confidence).toBe("medium");
    const late = detect(report(loan), [...edges, t("2026-02-07"), t("2026-03-05")]);
    expect(late.findings[0].confidence).toBe("medium");
  });
  it("says it cannot check without coverage or EMI details", () => {
    expect(detect(report(loan), [t("2026-03-05")]).checked[0].verdict).toBe("cannot-check");
    expect(detect(report({ ...loan, emi: undefined }), edges).checked[0].verdict).toBe("cannot-check");
    expect(detect(report(loan), []).checked[0].verdict).toBe("cannot-check");
  });
  it("matches lenders by name, initials, account digits or the user's wording", () => {
    expect(namesLender("ACH SBI LOAN", { ...loan, lender: "State Bank of India" })).toBe(true);
    expect(namesLender("ACH BANK CHARGES", loan)).toBe(false);
    expect(namesLender("TP ACH XX4417", loan)).toBe(true);
    expect(namesLender("EDUPAY/1", { ...loan, statementName: "edupay" })).toBe(true);
  });
});

describe("other checks", () => {
  it("finds closed, duplicate and unrecognised accounts", () => {
    const clean = { ...loan, history: [] };
    expect(detect(report({ ...clean, closedByUserOn: "2026-01-01" }), []).findings[0]).toMatchObject({ kind: "closed-but-active", confidence: "high" });
    expect(detect(report({ ...clean, closedByUserOn: "2026-05-01" }), []).findings[0].confidence).toBe("medium");
    expect(detect(report(clean, { ...clean, id: "b" }), []).findings.map((f) => f.kind)).toEqual(["duplicate"]);
    expect(detect(report({ ...loan, notMine: true }), []).findings.map((f) => f.kind)).toEqual(["not-mine"]);
  });
  it("gives the sample two errors, one late flag that may be correct and one it cannot check, on any date", () => {
    for (let i = 0; i < 400; i++) {
      const s = sample(addDays("2026-01-01", i));
      const r = detect(s.report!, s.transactions!);
      expect(r.findings.map((f) => [f.kind, f.confidence])).toEqual([["late-but-paid", "high"], ["closed-but-active", "high"]]);
      expect(r.checked.map((c) => c.verdict)).toEqual(["may-be-correct", "cannot-check"]);
    }
  });
});

describe("deadline", () => {
  const filedOn = "2026-03-01";
  it("starts compensation on day 31", () => {
    expect(deadline({ filedOn }, "2026-03-13")).toMatchObject({ day: 12, daysLeft: 18, stage: "lender", compensation: 0 });
    expect(deadline({ filedOn }, "2026-03-23")!.stage).toBe("bureau");
    expect(deadline({ filedOn }, "2026-03-31")).toMatchObject({ day: 30, compensation: 0, ombudsman: { open: false } });
    expect(deadline({ filedOn }, "2026-04-01")).toMatchObject({ day: 31, compensation: 100, stage: "overdue", ombudsman: { open: true } });
  });
  it("freezes when resolved", () => {
    expect(deadline({ filedOn, resolvedOn: "2026-04-03" }, "2026-08-01")).toMatchObject({
      compensation: 300, stage: "resolved", compensationDue: "2026-04-10",
    });
  });
  it("opens the Ombudsman early after an unsatisfactory reply and closes after 90 days", () => {
    expect(deadline({ filedOn, unsatisfiedReplyOn: "2026-03-10" }, "2026-03-11")!.ombudsman).toMatchObject({ open: true, lastDay: "2026-06-29" });
    expect(deadline({ filedOn }, "2026-06-30")!.ombudsman).toMatchObject({ open: false, expired: true });
  });
  it("does nothing before filing", () => expect(deadline({}, filedOn)).toBeNull());
});

describe("letters and calendar", () => {
  const d: Dispute = {
    id: "x", bureau: "TransUnion CIBIL", createdOn: "2026-03-01", filedOn: "2026-03-01", reference: "R1", drafts: {},
    finding: detect(report(loan), [...edges, t("2026-02-05"), t("2026-03-05")]).findings[0],
  };
  it("claims compensation only once late", () => {
    expect(draft("escalation", d, "2026-03-20")).not.toContain("₹100 per");
    expect(draft("escalation", d, "2026-04-05")).toContain("₹500");
  });
  it("writes the three key dates to a calendar", () => {
    const ics = calendarFile(d, deadline(d, "2026-03-02")!);
    expect(ics).toContain("DTSTART;VALUE=DATE:20260322");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
  });
});

describe("savings", () => {
  const input = { principal: 5_000_000, months: 240, currentRate: 8.85, newRate: 8.25, fees: 25_000, keepYears: 20 };
  it("matches the blueprint example", () => {
    const s = savings(input);
    expect(Math.round(s.currentEmi)).toBe(44505);
    expect(Math.round(s.newEmi)).toBe(42603);
    expect(Math.round(s.lowerEmiInterest / 1000)).toBe(456);
    expect(Math.round(s.sameEmiInterest / 1000)).toBe(1067);
    expect(s.monthsSooner).toBe(23);
    expect(s.breakEvenMonths).toBe(14);
    expect(s.netWhileKept).toBeCloseTo(s.lowerEmiInterest - 25_000, 0);
  });
  it("shows a loss when the loan is kept too briefly", () =>
    expect(savings({ ...input, keepYears: 0.5 }).netWhileKept).toBeLessThan(0));
  it("rejects bad input", () => {
    expect(validateSavings(input)).toBeNull();
    expect(validateSavings({ ...input, newRate: 9 })).toBeTruthy();
    expect(validateSavings({ ...input, principal: NaN })).toBeTruthy();
  });
});

describe("statement import", () => {
  it("reads a statement with a preamble and quoted amounts", () => {
    const r = parseStatement(
      'Account,XX12\n\nDate,Narration,Chq No,Withdrawal Amt.,Deposit Amt.,Closing Balance\n05/03/26,"ACH, LOAN",1,"10,000.00",,5\n06/03/26,SALARY,,,"92,000.00",6\nTotal,,,,,\n',
    );
    expect(r.transactions).toEqual([t("2026-03-05", 10000, "debit", "ACH, LOAN"), t("2026-03-06", 92000, "credit", "SALARY")]);
    expect(r.skipped).toBe(1);
  });
  it("reads amount with a type column", () => {
    const r = parseStatement("Txn Date,Description,Amount,Dr/Cr\n2026-03-05,LOAN,500,DR\n2026-03-06,PAY,700,CR");
    expect(r.transactions.map((x) => x.kind)).toEqual(["debit", "credit"]);
  });
  it("explains what is missing", () => expect(() => parseStatement("a,b\n1,2")).toThrow(/column headings/));
});

describe("report text import", () => {
  const text = `CIBIL TRANSUNION SCORE 731 DATE: 10-05-2026 PAN: ABCDE1234F
  MEMBER NAME: SAHYADRI BANK ACCOUNT NUMBER: 00012344417 TYPE: EDUCATION LOAN OWNERSHIP: INDIVIDUAL
  OPENED: 10-01-2023 LAST PAYMENT: 05-04-2026 SANCTIONED: 6,50,000 CURRENT BALANCE: 4,12,300 EMI: 11,840
  DAYS PAST DUE/ASSET CLASSIFICATION 000 030 STD XXX 04-26 03-26 02-26 01-26
  MEMBER NAME: VINDHYA BANK ACCOUNT NUMBER: XX2086 TYPE: PERSONAL LOAN OPENED: 11-03-2023 CLOSED: 16-11-2025 CURRENT BALANCE: 0
  DAYS PAST DUE 000 11-25 000 10-25 ENQUIRIES: MEMBER NAME ENQUIRY DATE`;
  it("extracts accounts and leaves out personal identifiers", () => {
    const r = parseReportText(text, "2026-12-20");
    expect(r).toMatchObject({ reportDate: "2026-05-10", score: 731, reviewed: false });
    expect(r.accounts).toHaveLength(2);
    expect(r.accounts[0]).toMatchObject({
      lender: "SAHYADRI BANK", last4: "4417", type: "EDUCATION LOAN", balance: 412300, sanctioned: 650000, emi: 11840,
      openedOn: "2023-01-10", status: "active",
    });
    expect(r.accounts[0].history).toEqual([{ month: "2026-04", dpd: 0 }, { month: "2026-03", dpd: 30 }, { month: "2026-02", dpd: 0 }]);
    expect(r.accounts[1]).toMatchObject({ status: "closed", last4: "2086" });
    expect(JSON.stringify(r)).not.toContain("ABCDE1234F");
    expect(JSON.stringify(r)).not.toContain("00012344417");
  });
  it("refuses to guess when codes and months do not line up", () => expect(parseHistory("000 030 04-26").problem).toBeTruthy());
  it("rejects a PDF with no accounts", () => expect(() => parseReportText("hello", "2026-12-20")).toThrow(/no accounts/));
});
