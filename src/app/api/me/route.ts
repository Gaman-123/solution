import { assistantProvider, providerName } from "@/server/ai";
import { usingNeon } from "@/server/db";
import { json, route } from "@/server/http";

export const GET = route(async (_req, { user }) => {
  const ai = assistantProvider();
  return json({
    user: user && { email: user.email, name: user.name, isAdmin: user.isAdmin },
    assistant: !!ai,
    assistantBy: ai ? providerName(ai) : null,
    database: usingNeon() ? "neon" : "local",
  });
});
