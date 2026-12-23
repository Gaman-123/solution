import { db } from "@/server/db";
import { body, HttpError, json, route } from "@/server/http";

/** Records whether an import worked, so the team can see which file layouts fail. No file content is sent. */
export const POST = route(async (req, { user }) => {
  const b = await body<{ kind?: string; ok?: boolean; message?: string }>(req, 2_000);
  if (!["report_pdf", "statement_csv", "reply_email"].includes(String(b.kind))) throw new HttpError(400, "Unknown import.");
  await (await db()).query("insert into import_log (user_id, kind, ok, message) values ($1, $2, $3, $4)", [
    user?.id ?? null, b.kind, !!b.ok, String(b.message ?? "").slice(0, 300) || null,
  ]);
  return json({ ok: true });
});
