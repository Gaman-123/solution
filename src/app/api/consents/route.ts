import { audit, db } from "@/server/db";
import { body, HttpError, json, route } from "@/server/http";

const PURPOSES: Record<string, string> = {
  ai_assistant: "Send a summary of my report, without names or account numbers, to Anthropic's Claude to answer my questions",
};

export const GET = route(async (_req, { user }) => {
  const rows = await (await db()).query(
    `select id, source, purpose, granted_at, expires_at, withdrawn_at from consents
     where user_id = $1 order by granted_at desc`,
    [user!.id],
  );
  return json({ consents: rows });
}, "user");

/** Give or withdraw a consent. */
export const POST = route(async (req, { user }) => {
  const b = await body<{ source?: string; grant?: boolean }>(req, 2_000);
  const source = String(b.source);
  if (!PURPOSES[source]) throw new HttpError(400, "Unknown consent.");
  const d = await db();
  if (b.grant)
    await d.query(
      "insert into consents (user_id, source, purpose, expires_at) values ($1, $2, $3, now() + interval '6 months')",
      [user!.id, source, PURPOSES[source]],
    );
  else
    await d.query(
      "update consents set withdrawn_at = now() where user_id = $1 and source = $2 and withdrawn_at is null",
      [user!.id, source],
    );
  await audit(d, user!.id, b.grant ? "consent-given" : "consent-withdrawn", { source });
  return json({ ok: true });
}, "user");
