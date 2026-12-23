import "server-only";
import { currentUser, type User } from "./auth";
import { SetupError } from "./db";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** Rejects changes sent from other websites. Cookies are SameSite=Lax as well. */
function sameOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) throw new HttpError(403, "Request from another site.");
}

export async function body<T>(req: Request, maxBytes = 5_000_000): Promise<T> {
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "This is too much data to save at once.");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(400, "The request was not valid JSON.");
  }
}

type Handler = (req: Request, ctx: { user: User | null }) => Promise<Response>;

/** Wraps a route: checks the origin, loads the user, and turns errors into clear messages. */
export function route(handler: Handler, need: "none" | "user" | "admin" = "none") {
  return async (req: Request) => {
    try {
      sameOrigin(req);
      const user = need === "none" && req.method === "GET" && !req.headers.get("cookie") ? null : await currentUser();
      if (need !== "none" && !user) throw new HttpError(401, "Please sign in.");
      if (need === "admin" && !user?.isAdmin) throw new HttpError(403, "Only the operations team can see this.");
      return await handler(req, { user });
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      if (e instanceof SetupError) return json({ error: e.message }, 503);
      console.error(e);
      // While developing, show the real cause; in production keep internals private.
      const detail = process.env.NODE_ENV === "production" ? "" : ` (${e instanceof Error ? e.message : String(e)})`;
      return json({ error: `Something went wrong on our side. Please try again.${detail}` }, 500);
    }
  };
}
