import { z } from "zod";
import type { Repo } from "../db/repo.js";
import type { DraftKind, JobRecord } from "../types.js";
import type { LLM } from "./client.js";
import { DRAFTER_SYSTEM, untrusted } from "./prompts.js";

const DraftOut = z.object({
  content: z.string().describe("The editable draft. Use [NEEDS INFO: question] placeholders where the profile lacks a fact."),
  missing_info: z.array(z.string()).describe("Questions the user must answer before this draft is complete. Empty if none."),
  grounded_on: z.array(z.string()).describe("Which profile facts (short labels) the draft relies on."),
});

const KIND_PROMPTS: Record<DraftKind, string> = {
  summary: "Write a 3-4 sentence professional summary tailored to this role.",
  cover_letter: "Write a concise cover letter (180-260 words), 3 short paragraphs, no address block.",
  why_this_job: 'Answer "Why do you want this job?" in 90-140 words.',
  about_yourself: 'Answer "Tell us about yourself." in 90-140 words, in first person.',
  experience: "Describe the user's most relevant experience for this role in 100-160 words, with concrete examples from the profile.",
  skills: "List and briefly justify the user's most relevant skills and qualifications for this role (bullet points, max 8).",
  custom: "Answer the custom application question below in 80-160 words.",
};

export function profileIsEmpty(repo: Repo): boolean {
  const p = repo.getProfile();
  return !p.resume_text && !p.summary && p.work_history.length === 0 && p.skills.length === 0;
}

export async function prepareDraft(repo: Repo, llm: LLM, job: JobRecord, kind: DraftKind, question: string | null, signal?: AbortSignal) {
  if (profileIsEmpty(repo)) {
    // Ask, don't guess.
    return repo.createDraft(
      job.id,
      kind,
      "[NEEDS INFO: Your profile is empty. Add your résumé text, work history, and skills in Dashboard → Profile and I'll draft this properly — I won't make anything up.]",
      question,
      ["Paste your résumé or fill in work history, education, and skills."],
    );
  }
  const profile = repo.getProfile();
  const answers = repo.listAnswers();
  const label = `draft ${kind} for ${job.title} @ ${job.company}`;
  repo.logActivity({ sessionId: null, worker: "drafter", model: llm.modelFor("worker"), task: label, status: "started" });
  try {
    const res = await llm.structured({
      role: "worker", // Sonnet is sufficient and far cheaper for drafting.
      system: DRAFTER_SYSTEM,
      user: `TASK: ${KIND_PROMPTS[kind]}${question ? `\nQUESTION: ${question}` : ""}

USER PROFILE (the ONLY source of truth about the user):
${JSON.stringify(profile, null, 1)}

REUSABLE ANSWERS the user previously approved (reuse phrasing where relevant):
${answers.length ? answers.map((a) => `- ${a.question}: ${a.answer}`).join("\n") : "(none)"}

JOB: ${job.title} at ${job.company} (${job.location ?? "n/a"}, ${job.work_mode})
REQUIREMENTS: ${job.requirements.join(" · ") || "n/a"}
${untrusted(job.description, 3000)}`,
      output: { name: "submit_draft", description: "Submit the application draft", schema: DraftOut },
      maxTokens: 1500,
      signal,
    });
    repo.logActivity({
      sessionId: null, worker: "drafter", model: res.model, task: label, status: "done",
      detail: res.data.missing_info.length ? `${res.data.missing_info.length} gaps` : "complete",
      inputTokens: res.inputTokens, outputTokens: res.outputTokens,
    });
    return repo.createDraft(job.id, kind, res.data.content, question, res.data.missing_info);
  } catch (e) {
    repo.logActivity({ sessionId: null, worker: "drafter", task: label, status: "failed", detail: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}
