import { checkPassword, startSession } from "@/server/auth";
import { audit, db } from "@/server/db";
import { body, HttpError, json, route } from "@/server/http";

const MAX_FAILS = 8;

export const POST = route(async (req) => {
  const b = await body<{ email?: string; password?: string }>(req, 10_000);
  const email = String(b.email ?? "").trim().toLowerCase();
  const d = await db();
  const [{ fails }] = await d.query<{ fails: number }>(
    "select count(*)::int as fails from login_attempts where email = $1 and not succeeded and at > now() - interval '15 minutes'",
    [email],
  );
  if (fails >= MAX_FAILS) throw new HttpError(429, "Too many attempts. Wait 15 minutes and try again.");
  const [u] = await d.query<{ id: string; password_hash: string }>(
    "select id, password_hash from users where email = $1 and deleted_at is null",
    [email],
  );
  const ok = !!u && (await checkPassword(String(b.password ?? ""), u.password_hash));
  await d.query("insert into login_attempts (email, succeeded) values ($1, $2)", [email, ok]);
  if (!ok) throw new HttpError(401, "That email and password do not match.");
  await startSession(d, u.id, req.headers.get("user-agent"));
  await audit(d, u.id, "login");
  return json({ ok: true });
});
