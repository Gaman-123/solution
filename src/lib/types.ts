/** Calendar date as YYYY-MM-DD. Never a timestamp, so time zones cannot shift it. */
export type ISODate = string;
/** Calendar month as YYYY-MM. */
export type Month = string;

export type AccountStatus = "active" | "closed" | "settled" | "written-off";
/** Whose loan it is. Joint and guarantor accounts appear on your report too. */
export type Ownership = "individual" | "joint" | "guarantor" | "authorised-user";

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
  ownership?: Ownership;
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

export type ReplyKind = "resolved" | "rejected" | "needs-documents" | "acknowledged" | "unclear";

export interface DisputeEvent {
  id: string;
  on: ISODate;
  kind: "filed" | "reply" | "evidence" | "note" | "resolved" | "escalated";
  text: string;
  replyKind?: ReplyKind;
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
  events?: DisputeEvent[];
}

export type Benchmark = "repo" | "mclr" | "fixed" | "other";

export interface Loan {
  id: string;
  /** The report account this loan came from, if any. */
  accountId?: string;
  lender: string;
  label: string;
  outstanding: number;
  ratePct: number;
  /** When the current rate started. Used to check whether repo changes were passed on. */
  rateSince: ISODate;
  monthsLeft: number;
  emi: number;
  benchmark: Benchmark;
  /** Repo-linked loans must reset at least every 3 months. */
  resetMonths: number;
}

export interface ReportChange {
  id: string;
  foundOn: ISODate;
  kind: "new-account" | "account-gone" | "new-late" | "status" | "score";
  accountLabel?: string;
  detail: string;
  severity: "bad" | "good" | "info";
  seen?: boolean;
}

export interface ScorePoint {
  reportDate: ISODate;
  bureau: string;
  score: number;
}

export interface AppState {
  /** True while showing made-up data. Real files must never be mixed with it. */
  isSample?: boolean;
  report?: CreditReport;
  transactions: Transaction[];
  dismissed: string[];
  disputes: Dispute[];
  loans?: Loan[];
  changes?: ReportChange[];
  scores?: ScorePoint[];
}
