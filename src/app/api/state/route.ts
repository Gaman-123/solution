import { audit, db } from "@/server/db";
import { body, HttpError, json, route } from "@/server/http";
import { cleanState, loadState, saveState } from "@/server/state";

export const GET = route(async (_req, { user }) => {
  const d = await db();
  return json(await loadState(d, user!.id));
}, "user");

export const PUT = route(async (req, { user }) => {
  const b = await body<{ state?: unknown; version?: unknown }>(req);
  if (typeof b.version !== "number") throw new HttpError(400, "Missing version.");
  const state = cleanState(b.state);
  const d = await db();
  const version = await saveState(d, user!.id, state, b.version);
  await audit(d, user!.id, "save", {
    accounts: state.report?.accounts.length ?? 0,
    transactions: state.transactions.length,
    disputes: state.disputes.length,
  });
  return json({ version });
}, "user");
