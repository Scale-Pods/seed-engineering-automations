import Anthropic from "@anthropic-ai/sdk";
import { buildAssistantContext } from "@/lib/assistant/context";
import { getRepo } from "@/lib/data/repo";
import { COST_PER_M_IN_INR, COST_PER_M_OUT_INR } from "@/lib/data/seed";
import { create, nextId } from "@/lib/data/store";
import type { Department } from "@/lib/types";

export const maxDuration = 60;

/** Separates an answer from an error that happened part-way through the stream. */
const ERR_MARK = "\u001eERR:";
const json = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(req: Request) {
  const repo = await getRepo();
  if (!repo) return json(401, "Please sign in again.");

  let body: { messages?: { role: string; content: string }[] };
  try { body = await req.json(); } catch { return json(400, "Invalid request."); }
  const messages = (body.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-12)
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content.slice(0, 4000) }));
  if (!messages.length || messages[messages.length - 1].role !== "user") return json(400, "Ask a question first.");

  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return json(503, "The assistant is not switched on yet: no ANTHROPIC_API_KEY is configured on the server. Add it to .env.local and restart.");

  // Metered budget per department (proposal: "granular token allocation and cost caps").
  const me = repo.db.people.find((p) => p.id === repo.meId)!;
  const dept: Department = me.department;
  const month = repo.today.slice(0, 7);
  const used = repo.db.aiUsage.filter((u) => u.department === dept && u.date.startsWith(month));
  const tokens = used.reduce((a, u) => a + u.tokensIn + u.tokensOut, 0);
  const cost = used.reduce((a, u) => a + (u.tokensIn / 1e6) * COST_PER_M_IN_INR + (u.tokensOut / 1e6) * COST_PER_M_OUT_INR, 0);
  const cap = repo.db.config.aiBudgets[dept];
  if (cap && (tokens >= cap.monthlyTokenCap || cost >= cap.costCapInr)) {
    return json(429, `The ${dept} department has used its AI budget for this month. Ask the Master Admin to raise the cap under AI Usage.`);
  }

  const { system } = buildAssistantContext(repo);
  const model = process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-5-5";
  const client = new Anthropic({ apiKey });
  const enc = new TextEncoder();
  const personId = repo.meId;
  const role = repo.role;
  const today = repo.today;
  const question = messages[messages.length - 1].content;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let tokensIn = 0;
      let tokensOut = 0;
      try {
        const s = client.messages.stream({
          model, max_tokens: 1400,
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          messages,
        });
        s.on("text", (t) => controller.enqueue(enc.encode(t)));
        const final = await s.finalMessage();
        tokensIn = final.usage.input_tokens + (final.usage.cache_creation_input_tokens ?? 0) + (final.usage.cache_read_input_tokens ?? 0);
        tokensOut = final.usage.output_tokens;
      } catch (e) {
        const msg = e instanceof Anthropic.APIError ? (e.status === 401 ? "The configured API key was rejected." : e.status === 429 ? "The AI provider is rate-limiting requests. Try again in a moment." : "The AI provider returned an error.") : "The answer was interrupted.";
        controller.enqueue(enc.encode(`${ERR_MARK}${msg}`)); // the client turns this into an error bubble
      } finally {
        try {
          create("aiUsage", { id: nextId("AI"), date: today, department: dept, personId, tokensIn, tokensOut, queries: 1, model });
          create("audit", { id: nextId("AU"), at: new Date().toISOString(), actorId: personId, role, action: "assistant.query", entity: "assistant", entityId: "", detail: question.slice(0, 160) });
        } catch { /* logging must never break the answer */ }
        controller.close();
      }
    },
  });

  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
