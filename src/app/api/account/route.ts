import { endSession } from "@/server/auth";
import { audit, db } from "@/server/db";
import { json, route } from "@/server/http";

/** Deletes the account and everything in it. The audit log keeps only that it happened. */
export const DELETE = route(async (_req, { user }) => {
  const d = await db();
  await audit(d, user!.id, "delete-account");
  await endSession();
  await d.query("delete from users where id = $1", [user!.id]);
  return json({ ok: true });
}, "user");
