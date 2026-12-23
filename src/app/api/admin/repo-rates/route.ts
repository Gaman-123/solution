import { isValidDate } from "@/lib/dates";
import { audit, db } from "@/server/db";
import { body, HttpError, json, route } from "@/server/http";

/** Adds or corrects an RBI repo rate decision. */
export const POST = route(async (req, { user }) => {
  const b = await body<{ effectiveOn?: string; ratePct?: number; source?: string }>(req, 5_000);
  if (!isValidDate(String(b.effectiveOn))) throw new HttpError(400, "Enter the date the rate took effect.");
  const rate = Number(b.ratePct);
  if (!(rate > 0 && rate < 20)) throw new HttpError(400, "Enter a rate between 0% and 20%.");
  const source = String(b.source ?? "").trim();
  if (!/^https:\/\//.test(source)) throw new HttpError(400, "Add the source web address, starting with https://");
  const d = await db();
  await d.query(
    `insert into repo_rates (effective_on, rate_pct, source, verified) values ($1, $2, $3, true)
     on conflict (effective_on) do update set rate_pct = excluded.rate_pct, source = excluded.source, verified = true`,
    [b.effectiveOn, rate, source],
  );
  await audit(d, user!.id, "admin-repo-rate", { effectiveOn: b.effectiveOn, rate });
  return json({ ok: true });
}, "admin");

export const DELETE = route(async (req, { user }) => {
  const on = new URL(req.url).searchParams.get("on") ?? "";
  if (!isValidDate(on)) throw new HttpError(400, "Unknown date.");
  const d = await db();
  await d.query("delete from repo_rates where effective_on = $1", [on]);
  await audit(d, user!.id, "admin-repo-rate-delete", { on });
  return json({ ok: true });
}, "admin");
