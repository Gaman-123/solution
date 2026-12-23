import { deadline } from "@/lib/deadline";
import { todayIST } from "@/lib/dates";
import { DISPUTE_RULES, OMBUDSMAN_RULES } from "@/lib/rules";
import { db, usingNeon } from "@/server/db";
import { json, route } from "@/server/http";

const mask = (email: string) => email.replace(/^(.).*?(.)?@/, (_m, a, b) => `${a}•••${b ?? ""}@`);

export const GET = route(async () => {
  const d = await db();
  const today = todayIST();
  const [counts] = await d.query<Record<string, number>>(
    `select
       (select count(*)::int from users where deleted_at is null and not sample_data) as users,
       (select count(*)::int from users where sample_data) as "sampleUsers",
       (select count(*)::int from credit_reports) as reports,
       (select count(*)::int from disputes where resolved_on is null) as "openDisputes",
       (select count(*)::int from disputes where resolved_on is not null) as "resolvedDisputes",
       (select count(*)::int from notifications where sent_at is null) as "unsentReminders"`,
  );
  const open = await d.query<Record<string, string | null>>(
    `select d.id, d.lender, d.kind, d.bureau, d.filed_on::text as filed, d.unsatisfied_reply_on::text as unsatisfied, u.email
     from disputes d join users u on u.id = d.user_id
     where d.resolved_on is null and d.filed_on is not null and not u.sample_data order by d.filed_on limit 200`,
  );
  const cases = open
    .map((r) => ({ r, v: deadline({ filedOn: r.filed!, unsatisfiedReplyOn: r.unsatisfied ?? undefined }, today)! }))
    .filter(({ v }) => v.daysLeft <= 9 || v.delayDays > 0)
    .map(({ r, v }) => ({
      lender: r.lender, kind: r.kind, bureau: r.bureau, user: mask(r.email!), filedOn: r.filed,
      day: v.day, daysLeft: v.daysLeft, delayDays: v.delayDays, compensation: v.compensation, stage: v.stage,
    }));
  const imports = await d.query(
    `select kind, count(*) filter (where ok)::int as ok, count(*) filter (where not ok)::int as failed,
       (array_agg(message order by at desc) filter (where not ok))[1:5] as "recentErrors"
     from import_log where at > now() - interval '30 days' group by kind order by kind`,
  );
  const reminders = await d.query(
    `select n.kind, n.title, n.due_on::text as "dueOn", n.created_at as "createdAt", n.sent_at as "sentAt"
     from notifications n order by n.created_at desc limit 20`,
  );
  return json({
    today,
    database: usingNeon() ? "Neon" : "Local (no DATABASE_URL set)",
    counts,
    cases,
    imports,
    reminders,
    rules: { dispute: DISPUTE_RULES, ombudsman: OMBUDSMAN_RULES },
  });
}, "admin");
