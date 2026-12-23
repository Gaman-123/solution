import { isValidDate } from "@/lib/dates";
import type {
  Account, AppState, CreditReport, Dispute, DisputeEvent, Loan, ReportChange, ScorePoint, Transaction,
} from "@/lib/types";
import type { Db } from "./db";
import { HttpError } from "./http";

// ─── Checking what the browser sends ────────────────────────────────

class Bad extends HttpError {
  constructor(what: string) {
    super(400, `Could not save: ${what} is not valid.`);
  }
}
const str = (v: unknown, what: string, max = 500): string => {
  if (typeof v !== "string" || v.length > max) throw new Bad(what);
  return v;
};
const optStr = (v: unknown, what: string, max = 500) => (v == null || v === "" ? undefined : str(v, what, max));
const num = (v: unknown, what: string, min = -Infinity, max = Infinity): number => {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) throw new Bad(what);
  return v;
};
const optNum = (v: unknown, what: string, min?: number, max?: number) => (v == null ? undefined : num(v, what, min, max));
const date = (v: unknown, what: string): string => {
  if (typeof v !== "string" || !isValidDate(v)) throw new Bad(what);
  return v;
};
const optDate = (v: unknown, what: string) => (v == null || v === "" ? undefined : date(v, what));
const oneOf = <T extends string>(v: unknown, options: readonly T[], what: string): T => {
  if (!options.includes(v as T)) throw new Bad(what);
  return v as T;
};
const strList = (v: unknown, what: string, maxItems: number, maxLen: number): string[] => {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > maxItems) throw new Bad(what);
  return v.map((x) => str(x, what, maxLen));
};
const list = <T,>(v: unknown, what: string, max: number, each: (x: Record<string, unknown>) => T): T[] => {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > max) throw new Bad(what);
  return v.map((x) => {
    if (!x || typeof x !== "object") throw new Bad(what);
    return each(x as Record<string, unknown>);
  });
};

const STATUSES = ["active", "closed", "settled", "written-off"] as const;
const OWNERSHIP = ["individual", "joint", "guarantor", "authorised-user"] as const;
const EVENT_KINDS = ["filed", "reply", "evidence", "note", "resolved", "escalated"] as const;
const REPLY_KINDS = ["resolved", "rejected", "needs-documents", "acknowledged", "unclear"] as const;

function account(a: Record<string, unknown>): Account {
  return {
    id: str(a.id, "account id", 200),
    lender: str(a.lender, "lender", 200),
    type: str(a.type, "account type", 100),
    last4: str(a.last4 ?? "", "account ending", 8),
    status: oneOf(a.status, STATUSES, "account status"),
    ownership: a.ownership == null ? undefined : oneOf(a.ownership, OWNERSHIP, "ownership"),
    openedOn: optDate(a.openedOn, "opening date"),
    balance: num(a.balance, "balance", 0, 1e12),
    sanctioned: optNum(a.sanctioned, "sanctioned amount", 0, 1e12),
    emi: optNum(a.emi, "EMI", 0, 1e10),
    dueDay: optNum(a.dueDay, "due day", 1, 31),
    statementName: optStr(a.statementName, "statement name", 200),
    closedByUserOn: optDate(a.closedByUserOn, "closing date"),
    notMine: a.notMine === true || undefined,
    history: list(a.history, "payment history", 120, (h) => ({
      month: (() => {
        const m = str(h.month, "month", 7);
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new Bad("month");
        return m;
      })(),
      dpd: num(h.dpd, "days past due", 0, 999),
    })),
  };
}

export function cleanState(raw: unknown): AppState {
  if (!raw || typeof raw !== "object") throw new Bad("data");
  const s = raw as Record<string, unknown>;
  const r = s.report as Record<string, unknown> | undefined;
  const report: CreditReport | undefined = r
    ? {
        bureau: str(r.bureau, "bureau", 100),
        reportDate: date(r.reportDate, "report date"),
        score: optNum(r.score, "score", 300, 900),
        reviewed: r.reviewed === true,
        warnings: strList(r.warnings, "warnings", 200, 1000),
        accounts: list(r.accounts, "accounts", 200, account),
      }
    : undefined;
  if (report && new Set(report.accounts.map((a) => a.id)).size !== report.accounts.length) throw new Bad("account list");

  const transactions: Transaction[] = list(s.transactions, "transactions", 20_000, (t) => ({
    date: date(t.date, "transaction date"),
    description: str(t.description, "transaction description", 500),
    amount: num(t.amount, "transaction amount", 0, 1e12),
    kind: oneOf(t.kind, ["debit", "credit"] as const, "transaction type"),
  }));

  const disputes: Dispute[] = list(s.disputes, "disputes", 200, (d) => {
    const f = d.finding as Record<string, unknown>;
    if (!f || typeof f !== "object") throw new Bad("dispute");
    const drafts = (d.drafts ?? {}) as Record<string, unknown>;
    return {
      id: str(d.id, "dispute id", 100),
      finding: JSON.parse(JSON.stringify(f)) as Dispute["finding"],
      bureau: str(d.bureau, "bureau", 100),
      createdOn: date(d.createdOn, "dispute date"),
      filedOn: optDate(d.filedOn, "filing date"),
      reference: optStr(d.reference, "reference", 200),
      unsatisfiedReplyOn: optDate(d.unsatisfiedReplyOn, "reply date"),
      resolvedOn: optDate(d.resolvedOn, "resolved date"),
      compensationReceived: d.compensationReceived === true || undefined,
      drafts: Object.fromEntries(
        Object.entries(drafts).filter(([k]) => ["bureau", "lender", "escalation", "ombudsman"].includes(k)).map(([k, v]) => [k, str(v, "letter", 20_000)]),
      ),
      events: list(d.events, "case events", 500, (e): DisputeEvent => ({
        id: str(e.id, "event id", 100),
        on: date(e.on, "event date"),
        kind: oneOf(e.kind, EVENT_KINDS, "event type"),
        text: str(e.text, "event text", 10_000),
        replyKind: e.replyKind == null ? undefined : oneOf(e.replyKind, REPLY_KINDS, "reply type"),
      })),
    };
  });
  for (const d of disputes) {
    if (typeof d.finding.key !== "string" || typeof d.finding.lender !== "string" || typeof d.finding.kind !== "string") throw new Bad("dispute");
    if (d.resolvedOn && !d.filedOn) throw new Bad("dispute dates");
  }

  const loans: Loan[] = list(s.loans, "loans", 50, (l) => ({
    id: str(l.id, "loan id", 100),
    accountId: optStr(l.accountId, "loan account", 200),
    lender: str(l.lender, "loan lender", 200),
    label: str(l.label, "loan name", 200),
    outstanding: num(l.outstanding, "amount owed", 1, 1e12),
    ratePct: num(l.ratePct, "interest rate", 0.01, 39.99),
    rateSince: date(l.rateSince, "rate date"),
    monthsLeft: Math.round(num(l.monthsLeft, "months left", 1, 480)),
    emi: num(l.emi, "loan EMI", 1, 1e10),
    benchmark: oneOf(l.benchmark, ["repo", "mclr", "fixed", "other"] as const, "rate type"),
    resetMonths: Math.round(num(l.resetMonths, "reset period", 1, 12)),
  }));

  const changes: ReportChange[] = list(s.changes, "report changes", 1000, (c) => ({
    id: str(c.id, "change id", 300),
    foundOn: date(c.foundOn, "change date"),
    kind: oneOf(c.kind, ["new-account", "account-gone", "new-late", "status", "score"] as const, "change type"),
    accountLabel: optStr(c.accountLabel, "account", 300),
    detail: str(c.detail, "change detail", 1000),
    severity: oneOf(c.severity, ["bad", "good", "info"] as const, "change severity"),
    seen: c.seen === true || undefined,
  }));

  const scores: ScorePoint[] = list(s.scores, "score history", 500, (p) => ({
    reportDate: date(p.reportDate, "score date"),
    bureau: str(p.bureau, "bureau", 100),
    score: num(p.score, "score", 300, 900),
  }));

  return {
    isSample: s.isSample === true || undefined,
    report,
    transactions,
    dismissed: strList(s.dismissed, "dismissed list", 2000, 300),
    disputes,
    loans,
    changes,
    scores,
  };
}

// ─── Reading and writing ────────────────────────────────────────────

export class Conflict extends HttpError {
  constructor() {
    super(409, "Your data was changed on another device. We loaded the newest copy; please make your change again.");
  }
}

const n = (v: unknown) => (v == null ? undefined : Number(v));
const s = (v: unknown) => (v == null ? undefined : String(v));

export async function loadState(d: Db, userId: string): Promise<{ state: AppState; version: number }> {
  const [u] = await d.query<{ state_version: number; sample_data: boolean }>(
    "select state_version, sample_data from users where id = $1",
    [userId],
  );
  if (!u) throw new HttpError(401, "Please sign in.");

  const [r] = await d.query<Record<string, unknown>>(
    "select id, bureau, report_date::text, score, reviewed, warnings from credit_reports where user_id = $1",
    [userId],
  );
  let report: CreditReport | undefined;
  if (r) {
    const accts = await d.query<Record<string, unknown>>(
      `select a.*, a.opened_on::text as opened, a.closed_by_user_on::text as closed_by,
         coalesce((select json_agg(json_build_object('month', h.month, 'dpd', h.dpd) order by h.month)
                   from payment_history h where h.account_id = a.id), '[]') as history
       from accounts a where a.report_id = $1 order by a.ctid`,
      [r.id],
    );
    report = {
      bureau: String(r.bureau),
      reportDate: String(r.report_date),
      score: n(r.score),
      reviewed: Boolean(r.reviewed),
      warnings: (typeof r.warnings === "string" ? JSON.parse(r.warnings) : r.warnings) as string[],
      accounts: accts.map((a) => ({
        id: String(a.client_id),
        lender: String(a.lender),
        type: String(a.type),
        last4: String(a.last4),
        status: a.status as Account["status"],
        ownership: a.ownership === "individual" ? undefined : (a.ownership as Account["ownership"]),
        openedOn: s(a.opened),
        balance: Number(a.balance),
        sanctioned: n(a.sanctioned),
        emi: n(a.emi),
        dueDay: n(a.due_day),
        statementName: s(a.statement_name),
        closedByUserOn: s(a.closed_by),
        notMine: Boolean(a.not_mine) || undefined,
        history: (typeof a.history === "string" ? JSON.parse(a.history) : a.history) as Account["history"],
      })),
    };
  }

  const transactions = (
    await d.query<Record<string, unknown>>(
      "select txn_date::text as date, description, amount, kind from bank_transactions where user_id = $1 order by txn_date, id",
      [userId],
    )
  ).map((t) => ({ date: String(t.date), description: String(t.description), amount: Number(t.amount), kind: t.kind as Transaction["kind"] }));

  const dismissed = (await d.query<{ finding_key: string }>("select finding_key from finding_decisions where user_id = $1", [userId])).map((x) => x.finding_key);

  const eventRows = await d.query<Record<string, unknown>>(
    "select id, dispute_id, on_date::text as on, kind, text, reply_kind from dispute_events where user_id = $1 order by on_date, ctid",
    [userId],
  );
  const disputes = (
    await d.query<Record<string, unknown>>(
      `select id, bureau, finding, drafts, compensation_received, reference, created_on::text as created,
         filed_on::text as filed, unsatisfied_reply_on::text as unsatisfied, resolved_on::text as resolved
       from disputes where user_id = $1 order by created_on, ctid`,
      [userId],
    )
  ).map((x): Dispute => ({
    id: String(x.id).slice(userId.length + 1),
    bureau: String(x.bureau),
    finding: (typeof x.finding === "string" ? JSON.parse(x.finding) : x.finding) as Dispute["finding"],
    drafts: (typeof x.drafts === "string" ? JSON.parse(x.drafts) : x.drafts) as Dispute["drafts"],
    createdOn: String(x.created),
    filedOn: s(x.filed),
    reference: s(x.reference),
    unsatisfiedReplyOn: s(x.unsatisfied),
    resolvedOn: s(x.resolved),
    compensationReceived: Boolean(x.compensation_received) || undefined,
    events: eventRows
      .filter((e) => e.dispute_id === x.id)
      .map((e) => ({ id: String(e.id).slice(String(x.id).length + 1), on: String(e.on), kind: e.kind as DisputeEvent["kind"], text: String(e.text), replyKind: s(e.reply_kind) as DisputeEvent["replyKind"] })),
  }));

  const loans = (
    await d.query<Record<string, unknown>>(
      "select *, rate_since::text as since from loans where user_id = $1 order by ctid",
      [userId],
    )
  ).map((l): Loan => ({
    id: String(l.id).slice(userId.length + 1),
    accountId: s(l.account_client_id),
    lender: String(l.lender),
    label: String(l.label),
    outstanding: Number(l.outstanding),
    ratePct: Number(l.rate_pct),
    rateSince: String(l.since),
    monthsLeft: Number(l.months_left),
    emi: Number(l.emi),
    benchmark: l.benchmark as Loan["benchmark"],
    resetMonths: Number(l.reset_months),
  }));

  const changes = (
    await d.query<Record<string, unknown>>(
      "select client_id, found_on::text as found, kind, account_label, detail, severity, seen from report_changes where user_id = $1 order by found_on desc, ctid",
      [userId],
    )
  ).map((c): ReportChange => ({
    id: String(c.client_id),
    foundOn: String(c.found),
    kind: c.kind as ReportChange["kind"],
    accountLabel: s(c.account_label),
    detail: String(c.detail),
    severity: c.severity as ReportChange["severity"],
    seen: Boolean(c.seen) || undefined,
  }));

  const scores = (
    await d.query<Record<string, unknown>>(
      "select report_date::text as date, bureau, score from score_history where user_id = $1 order by report_date",
      [userId],
    )
  ).map((p) => ({ reportDate: String(p.date), bureau: String(p.bureau), score: Number(p.score) }));

  return {
    version: u.state_version,
    state: { isSample: u.sample_data || undefined, report, transactions, dismissed, disputes, loans, changes, scores },
  };
}

/** Replaces the user's saved data with `state` in one transaction. Returns the new version. */
export async function saveState(d: Db, userId: string, state: AppState, version: number): Promise<number> {
  return d.tx(async (q) => {
    const [u] = await q.query<{ state_version: number }>("select state_version from users where id = $1 for update", [userId]);
    if (!u) throw new HttpError(401, "Please sign in.");
    if (u.state_version !== version) throw new Conflict();

    await q.query("delete from credit_reports where user_id = $1", [userId]);
    const r = state.report;
    if (r) {
      const [{ id: reportId }] = await q.query<{ id: string }>(
        "insert into credit_reports (user_id, bureau, report_date, score, reviewed, warnings) values ($1, $2, $3, $4, $5, $6) returning id",
        [userId, r.bureau, r.reportDate, r.score ?? null, r.reviewed, JSON.stringify(r.warnings)],
      );
      for (const a of r.accounts) {
        const [{ id }] = await q.query<{ id: string }>(
          `insert into accounts (report_id, user_id, client_id, lender, type, last4, status, ownership, opened_on, balance,
             sanctioned, emi, due_day, statement_name, closed_by_user_on, not_mine)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id`,
          [reportId, userId, a.id, a.lender, a.type, a.last4, a.status, a.ownership ?? "individual", a.openedOn ?? null, a.balance,
            a.sanctioned ?? null, a.emi ?? null, a.dueDay ?? null, a.statementName ?? null, a.closedByUserOn ?? null, !!a.notMine],
        );
        if (a.history.length)
          await q.query(
            "insert into payment_history (account_id, month, dpd) select $1, * from unnest($2::text[], $3::int[]) on conflict do nothing",
            [id, a.history.map((h) => h.month), a.history.map((h) => h.dpd)],
          );
      }
    }

    await q.query("delete from bank_transactions where user_id = $1", [userId]);
    const t = state.transactions;
    if (t.length)
      await q.query(
        `insert into bank_transactions (user_id, txn_date, description, amount, kind)
         select $1, * from unnest($2::date[], $3::text[], $4::numeric[], $5::text[])`,
        [userId, t.map((x) => x.date), t.map((x) => x.description), t.map((x) => x.amount), t.map((x) => x.kind)],
      );

    await q.query("delete from finding_decisions where user_id = $1", [userId]);
    if (state.dismissed.length)
      await q.query(
        "insert into finding_decisions (user_id, finding_key) select $1, k from unnest($2::text[]) as k on conflict do nothing",
        [userId, [...new Set(state.dismissed)]],
      );

    // Disputes are updated in place, so reminders already sent for them are kept.
    // Stored ids carry the user id, so two accounts can never clash.
    const key = (id: string) => `${userId}:${id}`;
    const ids = state.disputes.map((x) => key(x.id));
    await q.query("delete from disputes where user_id = $1 and not (id = any($2::text[]))", [userId, ids]);
    await q.query("delete from dispute_events where user_id = $1", [userId]);
    for (const x of state.disputes) {
      await q.query(
        `insert into disputes (id, user_id, finding_key, kind, lender, bureau, finding, created_on, filed_on, reference,
           unsatisfied_reply_on, resolved_on, compensation_received, drafts, updated_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14, now())
         on conflict (id) do update set finding = excluded.finding, bureau = excluded.bureau, filed_on = excluded.filed_on,
           reference = excluded.reference, unsatisfied_reply_on = excluded.unsatisfied_reply_on, resolved_on = excluded.resolved_on,
           compensation_received = excluded.compensation_received, drafts = excluded.drafts, updated_at = now()`,
        [key(x.id), userId, x.finding.key, x.finding.kind, x.finding.lender, x.bureau, JSON.stringify(x.finding), x.createdOn,
          x.filedOn ?? null, x.reference ?? null, x.unsatisfiedReplyOn ?? null, x.resolvedOn ?? null, !!x.compensationReceived,
          JSON.stringify(x.drafts)],
      );
      const ev = x.events ?? [];
      if (ev.length)
        await q.query(
          `insert into dispute_events (id, dispute_id, user_id, on_date, kind, text, reply_kind)
           select e.id, $1, $2, e.on_date, e.kind, e.text, e.reply_kind
           from unnest($3::text[], $4::date[], $5::text[], $6::text[], $7::text[]) as e(id, on_date, kind, text, reply_kind)
           on conflict (id) do nothing`,
          [key(x.id), userId, ev.map((e) => `${key(x.id)}:${e.id}`), ev.map((e) => e.on), ev.map((e) => e.kind), ev.map((e) => e.text), ev.map((e) => e.replyKind ?? null)],
        );
    }

    await q.query("delete from loans where user_id = $1", [userId]);
    for (const l of state.loans ?? [])
      await q.query(
        `insert into loans (id, user_id, account_client_id, lender, label, outstanding, rate_pct, rate_since, months_left, emi, benchmark, reset_months)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [`${userId}:${l.id}`, userId, l.accountId ?? null, l.lender, l.label, l.outstanding, l.ratePct, l.rateSince, l.monthsLeft, l.emi, l.benchmark, l.resetMonths],
      );

    await q.query("delete from report_changes where user_id = $1", [userId]);
    for (const c of state.changes ?? [])
      await q.query(
        `insert into report_changes (user_id, client_id, found_on, kind, account_label, detail, severity, seen)
         values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict do nothing`,
        [userId, c.id, c.foundOn, c.kind, c.accountLabel ?? null, c.detail, c.severity, !!c.seen],
      );

    await q.query("delete from score_history where user_id = $1", [userId]);
    for (const p of state.scores ?? [])
      await q.query(
        "insert into score_history (user_id, report_date, bureau, score) values ($1,$2,$3,$4) on conflict do nothing",
        [userId, p.reportDate, p.bureau, p.score],
      );

    const [{ state_version }] = await q.query<{ state_version: number }>(
      "update users set state_version = state_version + 1, sample_data = $2 where id = $1 returning state_version",
      [userId, !!state.isSample],
    );
    return state_version;
  });
}
