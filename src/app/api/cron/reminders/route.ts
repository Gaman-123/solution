import { timingSafeEqual } from "node:crypto";
import { disputeAlerts } from "@/lib/alerts";
import { todayIST } from "@/lib/dates";
import type { Dispute } from "@/lib/types";
import { db } from "@/server/db";
import { HttpError, json, route } from "@/server/http";

function authorised(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) throw new HttpError(503, "Set CRON_SECRET in your environment to turn on reminders.");
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) throw new HttpError(401, "Wrong or missing secret.");
}

/**
 * Daily job. Works out every open dispute's reminders with the same rules the app uses,
 * and stores each one once. Email or push sending picks them up from the notifications table.
 */
export const GET = route(async (req) => {
  authorised(req);
  const today = todayIST();
  const d = await db();
  const rows = await d.query<Record<string, unknown>>(
    `select id, user_id, finding, created_on::text as created, filed_on::text as filed, resolved_on::text as resolved,
       unsatisfied_reply_on::text as unsatisfied, compensation_received
     from disputes where resolved_on is null or (compensation_received = false and resolved_on > current_date - 60)`,
  );
  let created = 0;
  for (const r of rows) {
    const dispute: Dispute = {
      id: String(r.id),
      finding: (typeof r.finding === "string" ? JSON.parse(r.finding) : r.finding) as Dispute["finding"],
      bureau: "",
      drafts: {},
      createdOn: String(r.created),
      filedOn: (r.filed as string) ?? undefined,
      resolvedOn: (r.resolved as string) ?? undefined,
      unsatisfiedReplyOn: (r.unsatisfied as string) ?? undefined,
      compensationReceived: Boolean(r.compensation_received),
    };
    for (const a of disputeAlerts(dispute, today)) {
      const added = await d.query(
        `insert into notifications (user_id, dispute_id, kind, title, body, due_on) values ($1, $2, $3, $4, $5, $6)
         on conflict (dispute_id, kind) do nothing returning id`,
        [r.user_id, r.id, a.kind, a.title, a.body, a.dueOn],
      );
      created += added.length;
    }
  }
  return json({ today, disputesChecked: rows.length, remindersCreated: created });
});
