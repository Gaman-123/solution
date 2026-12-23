import { audit, db } from "@/server/db";
import { body, HttpError, json, route } from "@/server/http";

const clean = (v: unknown, max = 300) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/** Adds or updates a lender's dispute contacts. */
export const POST = route(async (req, { user }) => {
  const b = await body<Record<string, unknown>>(req, 10_000);
  const name = clean(b.name, 200);
  if (!name) throw new HttpError(400, "Enter the lender's name.");
  if (!["bank", "nbfc", "hfc", "bureau", "regulator"].includes(String(b.kind))) throw new HttpError(400, "Choose a type.");
  const email = clean(b.grievanceEmail);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter a valid email address.");
  const url = clean(b.grievanceUrl);
  if (url && !/^https:\/\//.test(url)) throw new HttpError(400, "Web addresses must start with https://");
  const aliases = String(b.aliases ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20);
  const d = await db();
  await d.query(
    `insert into lenders (name, kind, aliases, grievance_email, grievance_url, nodal_officer, notes, verified_on, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, current_date, now())
     on conflict (name) do update set kind = excluded.kind, aliases = excluded.aliases, grievance_email = excluded.grievance_email,
       grievance_url = excluded.grievance_url, nodal_officer = excluded.nodal_officer, notes = excluded.notes,
       verified_on = current_date, updated_at = now()`,
    [name, b.kind, aliases, email, url, clean(b.nodalOfficer), clean(b.notes, 1000)],
  );
  await audit(d, user!.id, "admin-lender", { name });
  return json({ ok: true });
}, "admin");

export const DELETE = route(async (req, { user }) => {
  const name = new URL(req.url).searchParams.get("name") ?? "";
  const d = await db();
  await d.query("delete from lenders where name = $1", [name]);
  await audit(d, user!.id, "admin-lender-delete", { name });
  return json({ ok: true });
}, "admin");
