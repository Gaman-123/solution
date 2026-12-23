import { describe, expect, it } from "vitest";
import { alerts, disputeAlerts } from "./alerts";
import { diffReports } from "./changes";
import { addDays } from "./dates";
import { emi } from "./loan";
import { balanceAfter, impliedRate, monthsToClear, prepayment, rateOn, scoreBand, transmission, type RepoRate } from "./rate";
import { readReply } from "./replies";
import { sample } from "./sample";
import type { Account, CreditReport, Dispute, Loan } from "./types";

describe("implied rate", () => {
  it("recovers the rate of a normal loan from report figures", () => {
    for (const rate of [7.4, 8.85, 10.5, 14]) {
      const pay = Math.round(emi(5_000_000, rate, 240));
      const balance = balanceAfter(5_000_000, rate, pay, 30);
      // Opened in 2024-01, report in 2026-08: 31 months apart, 30 EMIs paid.
      const r = impliedRate({ sanctioned: 5_000_000, emi: pay, balance, openedOn: "2024-01-15" }, "2026-08-20");
      expect(r?.ratePct).toBeCloseTo(rate, 1);
      expect(r?.monthsLeft).toBeGreaterThan(205);
      expect(r?.monthsLeft).toBeLessThan(215);
    }
  });
  it("refuses figures that do not describe a normal loan", () => {
    const base = { sanctioned: 1_000_000, emi: 10_000, openedOn: "2024-01-15" };
    expect(impliedRate({ ...base, balance: 1_200_000 }, "2026-08-20")).toBeNull();
    expect(impliedRate({ ...base, balance: 10 }, "2026-08-20")).toBeNull(); // would need a negative rate
    expect(impliedRate({ ...base, balance: 900_000 }, "2024-04-20")).toBeNull(); // too new to tell
    expect(impliedRate({ ...base, emi: undefined, balance: 900_000 }, "2026-08-20")).toBeNull();
  });
  it("works for the sample home loan", () => {
    const s = sample("2026-12-23");
    expect(s.loans![0].ratePct).toBeCloseTo(8.85, 1);
  });
});

describe("loan helpers", () => {
  it("counts months to clear and detects payments that never clear", () => {
    expect(monthsToClear(5_000_000, 8.85, emi(5_000_000, 8.85, 240))).toBe(240);
    expect(monthsToClear(5_000_000, 12, 50_000)).toBeNull();
  });
  it("shows what prepaying saves", () => {
    const l = { outstanding: 5_000_000, ratePct: 8.85, emi: emi(5_000_000, 8.85, 240) };
    const p = prepayment(l, 0, 5_000)!;
    expect(p.baseMonths).toBe(240);
    expect(p.monthsSaved).toBeGreaterThan(30);
    expect(p.interestSaved).toBeGreaterThan(1_000_000);
    expect(prepayment(l, 0, 0)!.interestSaved).toBeCloseTo(0, 0);
    expect(prepayment(l, 6_000_000, 0)!.newMonths).toBe(0);
  });
  it("groups scores into bands", () => {
    expect(scoreBand(731)).toBe("700 to 749");
    expect(scoreBand(undefined)).toBeNull();
  });
});

describe("repo transmission", () => {
  const history: RepoRate[] = [
    { effectiveOn: "2025-02-07", ratePct: 6.25 },
    { effectiveOn: "2025-04-09", ratePct: 6.0 },
    { effectiveOn: "2025-06-06", ratePct: 5.5 },
  ];
  const loan: Loan = {
    id: "l", lender: "X", label: "Home loan", outstanding: 5_000_000, ratePct: 8.85, rateSince: "2025-01-01",
    monthsLeft: 240, emi: 44_505, benchmark: "repo", resetMonths: 3,
  };
  it("finds the repo rate on a date", () => {
    expect(rateOn(history, "2025-05-01")?.ratePct).toBe(6.0);
    expect(rateOn(history, "2024-12-01")).toBeUndefined();
  });
  it("flags a cut that was not passed on after the reset period", () => {
    const t = transmission({ ...loan, rateSince: "2025-01-01" }, [{ effectiveOn: "2024-12-01", ratePct: 6.5 }, ...history], "2025-12-01");
    expect(t.status).toBe("cut-not-passed");
    if (t.status === "cut-not-passed") {
      expect(t.expectedRate).toBe(7.85);
      expect(t.emiChange).toBeLessThan(0);
    }
  });
  it("waits for the reset before flagging", () => {
    expect(transmission({ ...loan, rateSince: "2025-05-01" }, history, "2025-07-01").status).toBe("change-coming");
  });
  it("reports hikes, no change, other benchmarks and missing history", () => {
    expect(transmission({ ...loan, rateSince: "2025-07-01" }, [...history, { effectiveOn: "2026-12-04", ratePct: 6 }], "2026-12-20").status).toBe("hike");
    expect(transmission({ ...loan, rateSince: "2025-07-01" }, history, "2026-12-20").status).toBe("up-to-date");
    expect(transmission({ ...loan, benchmark: "mclr" }, history, "2026-12-20").status).toBe("not-repo");
    expect(transmission({ ...loan, rateSince: "2024-01-01" }, history, "2026-12-20").status).toBe("no-data");
  });
});

describe("report changes", () => {
  const acc = (over: Partial<Account> = {}): Account => ({
    id: "a", lender: "Sahyadri Bank", type: "Education loan", last4: "4417", status: "active", balance: 1,
    history: [{ month: "2026-01", dpd: 0 }, { month: "2026-02", dpd: 0 }], ...over,
  });
  const rep = (accounts: Account[], score?: number): CreditReport => ({ bureau: "CIBIL", reportDate: "2026-03-05", score, accounts, reviewed: true, warnings: [] });

  it("lists new late flags, new and missing accounts, status and score changes", () => {
    const before = rep([acc(), acc({ id: "b", type: "Personal loan", last4: "1111" })], 760);
    const after = rep([
      acc({ history: [{ month: "2026-01", dpd: 0 }, { month: "2026-02", dpd: 30 }] }),
      acc({ id: "c", type: "Credit card", last4: "9999" }),
    ], 720);
    const c = diffReports(before, after, "2026-03-06");
    expect(c.map((x) => [x.kind, x.severity])).toEqual([
      ["score", "bad"], ["new-late", "bad"], ["new-account", "info"], ["account-gone", "info"],
    ]);
    expect(new Set(c.map((x) => x.id)).size).toBe(c.length);
  });
  it("finds nothing when nothing changed", () => {
    expect(diffReports(rep([acc()], 700), rep([acc()], 700), "2026-03-06")).toEqual([]);
  });
  it("gives the sample a score drop and the new wrong late flag", () => {
    const s = sample("2026-12-23");
    expect(s.changes!.map((x) => x.kind)).toEqual(["score", "new-late"]);
  });
});

describe("reading replies", () => {
  it("tells refusals from corrections", () => {
    expect(readReply("We regret to inform you that the data cannot be corrected as it is reported correctly.").kind).toBe("rejected");
    expect(readReply("Your account details have been corrected and sent to the bureau.").kind).toBe("resolved");
    expect(readReply("Kindly provide a copy of your bank statement for the period.").kind).toBe("needs-documents");
    expect(readReply("We have received your complaint. Ticket number: SR-4471983").kind).toBe("acknowledged");
    expect(readReply("Hello").kind).toBe("unclear");
  });
  it("picks out the reference and date", () => {
    const r = readReply("Dear customer, your complaint ref no. CMP/2026/88127 dated 14/11/2026 has been resolved.");
    expect(r).toMatchObject({ kind: "resolved", reference: "CMP/2026/88127", date: "2026-11-14" });
  });
});

describe("alerts", () => {
  const d = (over: Partial<Dispute>): Dispute => ({
    id: "d1", bureau: "CIBIL", createdOn: "2026-03-01", drafts: {},
    finding: { key: "k", kind: "late-but-paid", accountId: "a", lender: "Sahyadri Bank", accountLabel: "Sahyadri loan", title: "", reportSays: "", evidenceSays: "", confidence: "high", attachments: [] },
    ...over,
  });
  it("reminds at each stage of a dispute", () => {
    const kinds = (x: Partial<Dispute>, today: string) => disputeAlerts(d(x), today).map((a) => a.kind);
    expect(kinds({}, "2026-03-02")).toEqual([]);
    expect(kinds({}, "2026-03-05")).toEqual(["not-filed"]);
    expect(kinds({ filedOn: "2026-03-01" }, "2026-03-10")).toEqual([]);
    expect(kinds({ filedOn: "2026-03-01" }, "2026-03-19")).toEqual(["lender-due"]);
    expect(kinds({ filedOn: "2026-03-01" }, "2026-03-25")).toEqual(["lender-passed"]);
    expect(kinds({ filedOn: "2026-03-01" }, "2026-04-05")).toEqual(["overdue"]);
    expect(kinds({ filedOn: "2026-03-01" }, addDays("2026-03-31", 80))).toEqual(["overdue", "ombudsman-closing"]);
    expect(kinds({ filedOn: "2026-03-01", resolvedOn: "2026-04-10" }, "2026-04-30")).toEqual(["compensation-late"]);
    expect(kinds({ filedOn: "2026-03-01", resolvedOn: "2026-04-10", compensationReceived: true }, "2026-04-30")).toEqual([]);
    expect(kinds({ filedOn: "2026-03-01", resolvedOn: "2026-03-20" }, "2026-04-30")).toEqual([]);
  });
  it("puts urgent items first and includes report changes", () => {
    const s = sample("2026-12-23");
    const list = alerts({ ...s, transactions: [], dismissed: [], disputes: [d({ filedOn: "2026-12-01" })] }, "2026-12-23");
    expect(list[0].level).toBe("urgent");
    expect(list.some((a) => a.kind === "change")).toBe(true);
    expect(list.some((a) => a.kind === "lender-passed")).toBe(true);
  });
});

describe("readReply, a polite refusal", () => {
  it("reads 'unable to accede' as a refusal and finds the complaint number", () => {
    const r = readReply(
      "Dear customer, with reference to your complaint no. SR998877 dated 20/11/2026, we have verified our records and regret that we are unable to accede to your request, as the reported information is correct.",
    );
    expect(r.kind).toBe("rejected");
    expect(r.reference).toBe("SR998877");
    expect(r.date).toBe("2026-11-20");
  });
});
