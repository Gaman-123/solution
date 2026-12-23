import Anthropic from "@anthropic-ai/sdk";
import { FinishReason, GoogleGenAI } from "@google/genai";
import { deadline } from "@/lib/deadline";
import { detect } from "@/lib/detect";
import { todayIST } from "@/lib/dates";
import { DISPUTE_RULES, OMBUDSMAN_RULES } from "@/lib/rules";
import type { AppState } from "@/lib/types";
import { assistantProvider } from "@/server/ai";
import { audit, db } from "@/server/db";
import { body, HttpError, json, route } from "@/server/http";
import { loadState } from "@/server/state";

const DAILY_LIMIT = 30;
const BLOCKED = "Sorry, I can't help with that question. Try asking about your report or disputes.";


async function ask(prompt: string): Promise<{ answer: string; model: string }> {
  if (assistantProvider() === "gemini") {
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash";
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!.trim() });
    const res = await ai.models.generateContent({
      model,
      contents: prompt,
      config: { systemInstruction: SYSTEM, maxOutputTokens: 4000 },
    });
    const finish = res.candidates?.[0]?.finishReason;
    if (res.promptFeedback?.blockReason || finish === FinishReason.SAFETY || finish === FinishReason.PROHIBITED_CONTENT)
      return { answer: BLOCKED, model };
    return { answer: res.text?.trim() ?? "", model };
  }
  const msg = await new Anthropic().beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system: SYSTEM,
    messages: [{ role: "user", content: prompt }],
  });
  if (msg.stop_reason === "refusal") return { answer: BLOCKED, model: msg.model };
  return { answer: msg.content.flatMap((c) => (c.type === "text" ? [c.text] : [])).join("\n").trim(), model: msg.model };
}

const SYSTEM = `You help people in India understand their own credit report inside an app called CreditShield.
Answer only from the JSON data and the rules given in the user's message. If the answer is not there, say you do not know and suggest where to find out.
Write plain, short English (or Hindi, if the question is in Hindi). Use rupees and Indian date formats.
Never tell the user to take a loan, invest, or buy anything, and never promise a score change or an outcome. This is information, not legal or financial advice.
Never ask for passwords, PAN, Aadhaar or account numbers.`;

/** What the model sees: no name, email, account numbers or bank narrations. */
function summary(s: AppState, today: string) {
  const r = s.report;
  const found = r?.reviewed ? detect(r, s.transactions) : { findings: [], checked: [] };
  const strip = (label: string) => label.replace(/\s*ending \w+/i, "");
  return {
    today,
    report: r && {
      bureau: r.bureau,
      date: r.reportDate,
      score: r.score,
      accounts: r.accounts.map((a) => ({
        lender: a.lender,
        type: a.type,
        status: a.status,
        ownership: a.ownership ?? "individual",
        balance: Math.round(a.balance / 1000) * 1000,
        emi: a.emi,
        lateMonths: a.history.filter((h) => h.dpd > 0).map((h) => `${h.month}: ${h.dpd} days`),
        markedNotMine: !!a.notMine,
      })),
    },
    scoreHistory: s.scores,
    possibleErrors: found.findings.map((f) => ({ account: strip(f.accountLabel), title: f.title, confidence: f.confidence, note: f.caveat })),
    lateFlagsThatMayBeCorrect: found.checked.map((c) => ({ what: strip(c.label), why: c.reason })),
    disputes: s.disputes.map((d) => {
      const v = deadline(d, today);
      return {
        lender: d.finding.lender,
        about: d.finding.title,
        filedOn: d.filedOn ?? "not filed yet",
        day: v?.day,
        stage: v?.stage,
        compensationSoFar: v?.compensation,
        ombudsmanLastDay: v?.ombudsman.lastDay,
      };
    }),
    loans: (s.loans ?? []).map((l) => ({ label: l.label, outstanding: l.outstanding, ratePct: l.ratePct, monthsLeft: l.monthsLeft, linkedTo: l.benchmark })),
    rules: {
      lenderMustCorrectWithinDays: DISPUTE_RULES.lenderDays,
      disputeMustBeResolvedWithinDays: DISPUTE_RULES.resolutionDays,
      compensationPerDayAfterThatRupees: DISPUTE_RULES.compensationPerDay,
      ombudsmanFilingWindowDays: OMBUDSMAN_RULES.filingWindowDays,
      ombudsmanPortal: OMBUDSMAN_RULES.portal,
    },
  };
}

export const POST = route(async (req, { user }) => {
  if (!assistantProvider()) throw new HttpError(503, "The assistant is not set up on this server.");
  const b = await body<{ question?: string }>(req, 5_000);
  const question = String(b.question ?? "").trim();
  if (!question || question.length > 1000) throw new HttpError(400, "Ask a question of up to 1,000 characters.");

  const d = await db();
  const [consent] = await d.query(
    "select 1 from consents where user_id = $1 and source = 'ai_assistant' and withdrawn_at is null and (expires_at is null or expires_at > now())",
    [user!.id],
  );
  if (!consent) throw new HttpError(403, "Turn on the assistant first. It needs your permission to send a summary of your report.");
  const [{ used }] = await d.query<{ used: number }>(
    "select count(*)::int as used from audit_log where user_id = $1 and action = 'assistant' and at > now() - interval '1 day'",
    [user!.id],
  );
  if (used >= DAILY_LIMIT) throw new HttpError(429, `You can ask ${DAILY_LIMIT} questions a day. Try again tomorrow.`);

  const today = todayIST();
  const { state } = await loadState(d, user!.id);
  let reply: { answer: string; model: string };
  try {
    reply = await ask(`My data:\n${JSON.stringify(summary(state, today))}\n\nMy question: ${question}`);
  } catch (e) {
    console.error(e);
    const detail = process.env.NODE_ENV === "production" ? "" : ` (${e instanceof Error ? e.message.slice(0, 300) : String(e)})`;
    throw new HttpError(502, `The assistant could not answer right now. Please try again later.${detail}`);
  }
  await audit(d, user!.id, "assistant", { model: reply.model });
  return json({ answer: reply.answer || "Sorry, I could not answer that. Please try asking another way." });
}, "user");
