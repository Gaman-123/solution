import { audit, db } from "@/server/db";
import { route } from "@/server/http";
import { loadState } from "@/server/state";

/** Everything we hold about the user, as one file. */
export const GET = route(async (_req, { user }) => {
  const d = await db();
  const { state } = await loadState(d, user!.id);
  const consents = await d.query(
    "select source, purpose, granted_at, expires_at, withdrawn_at from consents where user_id = $1 order by granted_at",
    [user!.id],
  );
  const activity = await d.query("select action, at from audit_log where user_id = $1 order by at desc limit 500", [user!.id]);
  await audit(d, user!.id, "export");
  return new Response(JSON.stringify({ account: { email: user!.email, name: user!.name }, consents, activity, data: state }, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="creditshield-my-data.json"',
      "cache-control": "no-store",
    },
  });
}, "user");
