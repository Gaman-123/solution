import "server-only";

/** Which AI answers assistant questions: Gemini if GEMINI_API_KEY is set, otherwise Claude if ANTHROPIC_API_KEY is set. */
export const assistantProvider = (): "gemini" | "claude" | null =>
  process.env.GEMINI_API_KEY?.trim() ? "gemini" : process.env.ANTHROPIC_API_KEY?.trim() ? "claude" : null;

export const providerName = (p: "gemini" | "claude") => (p === "gemini" ? "Google's Gemini" : "Anthropic's Claude");
