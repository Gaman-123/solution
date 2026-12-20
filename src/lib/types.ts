/** Calendar date as YYYY-MM-DD. Never a timestamp, so time zones cannot shift it. */
export type ISODate = string;
/** Calendar month as YYYY-MM. */
export type Month = string;

export type AccountStatus = "active" | "closed" | "settled" | "written-off";

export interface PaymentRecord {
  month: Month;
  /** Days past due reported at the end of the month. */
  dpd: number;
}

export interface Account {
  id: string;
  lender: string;
  type: string;
  last4: string;
  status: AccountStatus;
  openedOn?: ISODate;
  balance: number;
  sanctioned?: number;
  emi?: number;
  dueDay?: number;
  /** How the lender appears on the bank statement, if different from its name. */
  statementName?: string;
  /** The user says they closed this account on this date. */
  closedByUserOn?: ISODate;
  /** The user says this account is not theirs. */
  notMine?: boolean;
  history: PaymentRecord[];
}

export interface CreditReport {
  bureau: string;
  reportDate: ISODate;
  score?: number;
  accounts: Account[];
  /** Extracted reports must be checked by the user before we look for errors. */
  reviewed: boolean;
  warnings: string[];
}

export interface Transaction {
  date: ISODate;
  description: string;
  amount: number;
  kind: "debit" | "credit";
}

export type FindingKind = "late-but-paid" | "closed-but-active" | "duplicate" | "not-mine";
export type Confidence = "high" | "medium" | "review";

export interface Finding {
  key: string;
  kind: FindingKind;
  accountId: string;
  lender: string;
  accountLabel: string;
  title: string;
  reportSays: string;
  evidenceSays: string;
  confidence: Confidence;
  caveat?: string;
  attachments: string[];
}

/** A late flag we looked at but do not consider an error. */
export interface CheckedFlag {
  key: string;
  label: string;
  verdict: "may-be-correct" | "cannot-check";
  reason: string;
}

export type DraftKind = "bureau" | "lender" | "escalation" | "ombudsman";

export interface Dispute {
  id: string;
  finding: Finding;
  bureau: string;
  createdOn: ISODate;
  filedOn?: ISODate;
  reference?: string;
  /** Last reply the user was not satisfied with. */
  unsatisfiedReplyOn?: ISODate;
  resolvedOn?: ISODate;
  compensationReceived?: boolean;
  drafts: Partial<Record<DraftKind, string>>;
}

export interface AppState {
  /** True while showing made-up data. Real files must never be mixed with it. */
  isSample?: boolean;
  report?: CreditReport;
  transactions: Transaction[];
  dismissed: string[];
  disputes: Dispute[];
}
