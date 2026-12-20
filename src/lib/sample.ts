import { addDays, addMonths, dueDate, monthOf } from "./dates";
import type { CreditReport, ISODate, Transaction } from "./types";

/** Made-up lenders. Dates move with today so the sample never goes stale. */
export function sample(today: ISODate): { report: CreditReport; transactions: Transaction[] } {
  const reportDate = addDays(today, -6);
  const last = addMonths(monthOf(reportDate), -1);
  const months = Array.from({ length: 12 }, (_, i) => addMonths(last, i - 11));
  const wrong = months[9], bounced = months[6];
  const history = (late: Record<string, number> = {}) => months.map((month) => ({ month, dpd: late[month] ?? 0 }));
  const start = addMonths(last, -40);

  const transactions: Transaction[] = [];
  const add = (date: ISODate, description: string, amount: number, kind: Transaction["kind"] = "debit") =>
    transactions.push({ date, description, amount, kind });
  for (const m of [addMonths(months[0], -1), ...months]) {
    add(`${m}-01`, "SALARY CREDIT", 92_000, "credit");
    add(dueDate(m, 5), "ACH D- SAHYADRI BANK EDU LOAN XX4417", 11_840);
    add(dueDate(m, 7), "ACH D- NARMADA HOUSING XX9052", 44_505);
    add(dueDate(m, 10), "ACH D- KAVERI FINANCE XX7731", 6_250);
    if (m === bounced) {
      add(dueDate(m, 12), "ACH RETURN KAVERI FINANCE INSUFFICIENT FUNDS", 6_250, "credit");
      add(dueDate(m, 28), "UPI KAVERI FINANCE XX7731", 6_250);
    }
    add(`${m}-18`, "UPI GROCERIES", 3_460);
  }
  transactions.sort((a, b) => a.date.localeCompare(b.date));

  return {
    transactions,
    report: {
      bureau: "TransUnion CIBIL",
      reportDate,
      score: 731,
      reviewed: true,
      warnings: [],
      accounts: [
        { id: "s-edu", lender: "Sahyadri Bank", type: "Education loan", last4: "4417", status: "active", openedOn: `${start}-14`, balance: 412_300, sanctioned: 650_000, emi: 11_840, dueDay: 5, history: history({ [wrong]: 30 }) },
        { id: "s-home", lender: "Narmada Housing Finance", type: "Home loan", last4: "9052", status: "active", openedOn: `${addMonths(start, 4)}-20`, balance: 5_000_000, sanctioned: 5_400_000, emi: 44_505, dueDay: 7, history: history() },
        { id: "s-bike", lender: "Kaveri Finance", type: "Two-wheeler loan", last4: "7731", status: "active", openedOn: `${addMonths(start, 15)}-02`, balance: 38_200, sanctioned: 110_000, emi: 6_250, dueDay: 10, history: history({ [bounced]: 18 }) },
        { id: "s-personal", lender: "Vindhya Bank", type: "Personal loan", last4: "2086", status: "active", openedOn: `${addMonths(start, 2)}-11`, balance: 14_900, sanctioned: 200_000, closedByUserOn: `${addMonths(last, -5)}-16`, history: history() },
        { id: "s-card", lender: "Vindhya Bank", type: "Credit card", last4: "6604", status: "active", openedOn: `${addMonths(start, 8)}-25`, balance: 55_000, sanctioned: 100_000, history: history() },
      ],
    },
  };
}
