import { hashPassword, startSession, validEmail } from "@/server/auth";
import { audit, db } from "@/server/db";
import { body, HttpError, json, route } from "@/server/http";

export const POST = route(async (req) => {
  const b = await body<{ email?: string; password?: string; name?: string }>(req, 10_000);
  const email = String(b.email ?? "").trim().toLowerCase();
  const password = String(b.password ?? "");
  if (!validEmail(email)) throw new HttpError(400, "Enter a valid email address.");
  if (password.length < 8 || password.length > 200) throw new HttpError(400, "Use a password of at least 8 characters.");
  const d = await db();
  const hash = await hashPassword(password);
  // With ADMIN_EMAILS empty, the very first account on the site becomes the admin. The lock stops two
  // sign-ups at the same moment from both becoming admin.
  const [user] = await d.tx((t) =>
    t.query<{ id: string }>("select pg_advisory_xact_lock(4242)").then(() =>
      t.query<{ id: string }>(
        `insert into users (email, name, password_hash, is_admin)
         values ($1, $2, $3, $4 and not exists (select 1 from users))
         on conflict (email) do nothing returning id`,
        [email, String(b.name ?? "").trim().slice(0, 100) || null, hash, !process.env.ADMIN_EMAILS?.trim()],
      ),
    ),
  );
  if (!user) throw new HttpError(409, "An account with this email already exists. Sign in instead.");
  await d.query(
    "insert into consents (user_id, source, purpose) values ($1, 'account', 'Store my report, statement and disputes so I can use them on any device')",
    [user.id],
  );
  await startSession(d, user.id, req.headers.get("user-agent"));
  await audit(d, user.id, "signup");
  return json({ ok: true }, 201);
});
