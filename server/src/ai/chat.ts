import { z } from "zod";
import type { Repo } from "../db/repo.js";
import type { LLM } from "./client.js";
import { CHAT_SYSTEM } from "./prompts.js";

export const ChatOut = z.object({
  reply: z.string().describe("Bunny's spoken reply, 1-3 sentences, in character."),
  action: z.enum(["search", "show_jobs", "prepare_application", "explain_job", "schedule", "show_activity", "open_dashboard"]).nullable(),
  action_args: z.record(z.union([z.string(), z.number(), z.boolean()])).nullable(),
});
export type ChatOut = z.infer<typeof ChatOut>;

/**
 * Deterministic fast-path for common commands (no model call = no cost, instant).
 * Falls through to the model for anything conversational.
 */
export function fastIntent(text: string): ChatOut | null {
  const t = text.trim().toLowerCase();
  let m: RegExpMatchArray | null;
  if ((m = t.match(/^(find|search|get|look for)( me)? (\d+)?\s*(.*?)(jobs?|roles?|positions?|opportunities)(.*)$/))) {
    const count = m[3] ? Number(m[3]) : 10;
    const query = `${m[4]} ${m[6]}`.replace(/\b(for|me|please|now)\b/g, "").replace(/\s+/g, " ").trim();
    return {
      reply: `On it. Hunting for ${count} ${query ? query + " " : ""}jobs. Ears up.`,
      action: "search",
      action_args: { query: query || "matching my preferences", count },
    };
  }
  if (/highest[- ]paying|best paid|top salar/.test(t)) return { reply: "Follow the money. Sorting by salary.", action: "show_jobs", action_args: { sort: "salary" } };
  if (/^(show|list|open)( me)?( the| my)? (new )?jobs?/.test(t)) return { reply: "Here's the haul.", action: "show_jobs", action_args: { sort: "score" } };
  if ((m = t.match(/(prepare|draft|write)( an?| the)? application (for )?(job )?(number |#)?(\d+)/)))
    return {
      reply: `Drafting answers for job #${m[6]}. I'll only use what's in your profile — no creative fiction.`,
      action: "prepare_application",
      action_args: { job_index: Number(m[6]) },
    };
  if ((m = t.match(/why (did you|do you) (recommend|pick|choose|suggest)( job| this| position)?( number| #)?\s*(\d+)?/)))
    return { reply: "Let me pull up my reasoning.", action: "explain_job", action_args: { job_index: m[5] ? Number(m[5]) : 1 } };
  if (/(stop|disable|turn off|cancel).*(daily|schedule|tomorrow)/.test(t))
    return { reply: "Daily search disabled. I'll wait for your signal.", action: "schedule", action_args: { enabled: false } };
  if (/search again tomorrow|daily search|every day|schedule/.test(t))
    return { reply: "Daily search enabled. I'll hop to it every morning.", action: "schedule", action_args: { enabled: true } };
  if (/what (have you|you've) been doing|show me (your )?(activity|work|log)/.test(t)) return { reply: "Receipts, as requested.", action: "show_activity", action_args: null };
  if (/\bduet\b/.test(t))
    return {
      reply:
        "Honest answer: I can't message Claude Duet — it has no public inbox API. Any Claude client can call my tools over MCP (see Settings → Integrations), or I can export a summary you paste into Duet.",
      action: null,
      action_args: null,
    };
  if (/^(open|show)( the)? dashboard/.test(t)) return { reply: "Opening the big screen.", action: "open_dashboard", action_args: null };
  return null;
}

export async function chat(repo: Repo, llm: LLM, text: string): Promise<ChatOut> {
  const fast = fastIntent(text);
  if (fast) return fast;
  const counts = repo.countJobs();
  const recent = repo.listJobs({ status: "new", limit: 5, orderBy: "score" });
  const lastSession = repo.listSessions(1)[0];
  const history = repo.listChat(8) as { role: string; content: string }[];
  const res = await llm.structured({
    role: "orchestrator",
    system: CHAT_SYSTEM,
    user: `CONTEXT:
- Job counts by status: ${JSON.stringify(counts)}
- Top new jobs: ${recent.map((j, i) => `#${i + 1} ${j.title} @ ${j.company} (score ${j.match_score ?? "?"})`).join("; ") || "none yet"}
- Last search: ${lastSession ? `${lastSession.status} at ${lastSession.started_at}, ${lastSession.jobs_verified} saved` : "never"}
- Daily search: ${repo.getSchedule().enabled ? "enabled" : "disabled"}
RECENT CHAT:
${history.map((h) => `${h.role}: ${h.content}`).join("\n")}

USER SAYS: ${text}`,
    output: { name: "submit_chat_reply", description: "Reply to the user", schema: ChatOut },
    maxTokens: 400,
  });
  return res.data;
}
