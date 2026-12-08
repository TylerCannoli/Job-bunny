import { z } from "zod";
import pino from "pino";
import { config } from "../config.js";
import type { Repo } from "../db/repo.js";
import { fingerprintJob } from "../db/repo.js";
import type { RawJob, SearchSession } from "../types.js";
import { availableProviders, type JobProvider } from "../providers/index.js";
import { verifyAll } from "../verify.js";
import { BudgetExceeded, RunBudget, type LLM } from "./client.js";
import { ORCHESTRATOR_SYSTEM, WORKER_SYSTEM, untrusted } from "./prompts.js";

const log = pino({ name: "orchestrator", level: process.env.LOG_LEVEL ?? "info" });

// ----------------------------- schemas ------------------------------------
export const SearchPlan = z.object({
  rationale: z.string().describe("One or two sentences on the search strategy."),
  queries: z
    .array(
      z.object({
        query: z.string().describe("Short keyword query, e.g. 'forward deployed engineer'"),
        location: z.string().nullable().describe("Location filter or null"),
        remote_only: z.boolean(),
      }),
    )
    .min(1)
    .max(4),
  target_count: z.number().int().min(1).max(25),
});
export type SearchPlan = z.infer<typeof SearchPlan>;

const NormalizedBatch = z.object({
  jobs: z.array(
    z.object({
      id: z.number().int().describe("The <job id> this record refers to"),
      requirements: z.array(z.string()).describe("Concrete requirements/qualifications; empty if none stated"),
      work_mode: z.enum(["remote", "hybrid", "onsite", "unknown"]),
      employment_type: z.string().nullable(),
      salary_min: z.number().int().nullable(),
      salary_max: z.number().int().nullable(),
      salary_currency: z.string().nullable(),
      relevant: z.boolean().describe("False if clearly unrelated to the user's targets (e.g. wrong field, wrong seniority by >2 levels)"),
      relevance_note: z.string().describe("<= 20 words"),
    }),
  ),
});
type Normalized = z.infer<typeof NormalizedBatch>["jobs"][number];

const Evaluations = z.object({
  evaluations: z.array(
    z.object({
      id: z.number().int(),
      score: z.number().min(0).max(100).describe("Match score 0-100 against profile+preferences"),
      explanation: z.string().describe("2-3 specific sentences the user will read: why it fits, what's missing."),
    }),
  ),
});

// ----------------------------- run registry --------------------------------
const running = new Map<string, AbortController>();
export function cancelSearch(sessionId: string): boolean {
  const c = running.get(sessionId);
  if (!c) return false;
  c.abort();
  return true;
}
export function isSearchRunning() {
  return running.size > 0;
}

export interface SearchOptions {
  trigger: SearchSession["trigger"];
  query?: string | null;
  count?: number;
  providers?: JobProvider[]; // injectable for tests
  onProgress?: (evt: { stage: string; detail?: string }) => void;
}

// ----------------------------- main entry ----------------------------------
export async function runSearch(repo: Repo, llm: LLM, opts: SearchOptions): Promise<SearchSession> {
  // Duplicate-run prevention
  if (repo.getRunningSession() || running.size > 0) throw new Error("A search is already running");

  const session = repo.createSession(opts.trigger, opts.query ?? null);
  const ctl = new AbortController();
  running.set(session.id, ctl);
  const budget = new RunBudget();
  const act = (worker: string, task: string, status: "started" | "done" | "failed" | "skipped", detail?: string, model?: string | null, i = 0, o = 0) =>
    repo.logActivity({ sessionId: session.id, worker, task, status, detail, model, inputTokens: i, outputTokens: o });
  const progress = (stage: string, detail?: string) => {
    opts.onProgress?.({ stage, detail });
    log.info({ session: session.id, stage, detail });
  };
  const checkCancelled = () => {
    if (ctl.signal.aborted) throw new Error("cancelled");
  };

  const finish = (patch: Partial<SearchSession>) => {
    repo.updateSession(session.id, {
      ...patch,
      finished_at: new Date().toISOString(),
      input_tokens: budget.inputTokens,
      output_tokens: budget.outputTokens,
      // Mock runs exercise the budget accounting but cost nothing, so they must not show up as spend.
      estimated_cost_usd: llm.provider === "mock" ? 0 : Number(budget.usd.toFixed(4)),
    });
    running.delete(session.id);
    return repo.getSession(session.id)!;
  };

  try {
    const prefs = repo.getPreferences();
    const profile = repo.getProfile();
    const target = Math.min(opts.count ?? config.budgets.targetJobs, 25);
    const providers = opts.providers ?? availableProviders();

    // ---- 1. PLAN (Opus) ----
    progress("planning");
    act("orchestrator", "plan search", "started", undefined, llm.modelFor("orchestrator"));
    budget.check();
    const planRes = await llm.structured({
      role: "orchestrator",
      system: ORCHESTRATOR_SYSTEM,
      user: `USER REQUEST: ${opts.query ?? `Find ${target} jobs matching my preferences`}
TARGET COUNT: ${target}
PREFERENCES: ${JSON.stringify(prefs)}
PROFILE HEADLINE: ${profile.headline ?? "(none)"}; SKILLS: ${profile.skills.slice(0, 25).join(", ") || "(none)"}; LOCATION: ${profile.location ?? "(unknown)"}
AVAILABLE SOURCES: ${providers.map((p) => p.name).join(", ")}
Produce 1-4 distinct keyword queries (not sentences) that together cover the user's target roles. Prefer specific role titles.`,
      output: { name: "submit_search_plan", description: "Submit the search plan", schema: SearchPlan },
      maxTokens: 1024,
      signal: ctl.signal,
    });
    budget.record("orchestrator", planRes.inputTokens, planRes.outputTokens);
    act("orchestrator", "plan search", "done", planRes.data.rationale, planRes.model, planRes.inputTokens, planRes.outputTokens);
    repo.updateSession(session.id, { plan: JSON.stringify(planRes.data) });
    checkCancelled();

    // ---- 2. COLLECT (deterministic provider adapters, concurrent) ----
    progress("collecting");
    const tasks: { provider: JobProvider; q: SearchPlan["queries"][number] }[] = [];
    for (const p of providers) for (const q of planRes.data.queries) tasks.push({ provider: p, q });
    const collected: RawJob[] = [];
    await runPool(tasks, config.budgets.maxWorkers, async ({ provider, q }, idx) => {
      const w = `collector-${(idx % config.budgets.maxWorkers) + 1}`;
      const label = `fetch ${provider.name}: "${q.query}"`;
      act(w, label, "started");
      try {
        const jobs = await provider.search({
          query: q.query,
          location: q.location,
          remoteOnly: q.remote_only || prefs.remote_preference === "remote",
          limit: target,
          signal: ctl.signal,
        });
        collected.push(...jobs);
        act(w, label, "done", `${jobs.length} raw listings`);
      } catch (e) {
        act(w, label, "failed", String(e instanceof Error ? e.message : e));
      }
    });
    checkCancelled();

    // ---- 3. DEDUPE (deterministic) — within run and against history ----
    const seen = new Set<string>();
    const fresh = collected.filter((j) => {
      const fp = fingerprintJob(j);
      if (seen.has(fp) || repo.hasFingerprint(fp)) return false;
      seen.add(fp);
      if (prefs.excluded_keywords.some((k) => `${j.title} ${j.description ?? ""}`.toLowerCase().includes(k.toLowerCase()))) return false;
      if (prefs.remote_preference === "remote" && j.work_mode === "onsite") return false;
      return true;
    });
    progress("deduped", `${collected.length} collected → ${fresh.length} new`);
    repo.updateSession(session.id, { jobs_found: fresh.length });

    // ---- 4. NORMALIZE + PRE-SCREEN (Sonnet workers, batched, concurrent) ----
    progress("normalizing", `${fresh.length} listings`);
    const candidates = fresh.slice(0, Math.max(target * 3, 15)); // cap model spend
    const batches = chunk(candidates.map((j, i) => ({ i, j })), 5);
    const normalized = new Map<number, Normalized>();
    await runPool(batches, config.budgets.maxWorkers, async (batch, bi) => {
      const w = `worker-${(bi % config.budgets.maxWorkers) + 1}`;
      act(w, `normalize batch ${bi + 1} (${batch.length} jobs)`, "started", undefined, llm.modelFor("worker"));
      try {
        budget.check();
        const res = await llm.structured({
          role: "worker",
          system: WORKER_SYSTEM,
          user: `USER TARGETS: roles=${JSON.stringify(prefs.target_roles)} keywords=${JSON.stringify(prefs.keywords)} seniority=${JSON.stringify(prefs.seniority)}
Extract structured fields for each posting and flag obviously irrelevant ones.

${batch
  .map(
    ({ i, j }) => `<job id="${i}">
TITLE: ${j.title}
COMPANY: ${j.company}
LOCATION: ${j.location ?? "n/a"} | STATED WORK MODE: ${j.work_mode} | SALARY TEXT: ${j.salary_text ?? "n/a"} | TYPE: ${j.employment_type ?? "n/a"}
${untrusted(j.description, 3500)}
</job>`,
  )
  .join("\n\n")}`,
          output: { name: "submit_normalized_jobs", description: "Submit normalized job records", schema: NormalizedBatch },
          maxTokens: 3000,
          signal: ctl.signal,
        });
        budget.record("worker", res.inputTokens, res.outputTokens);
        for (const n of res.data.jobs) normalized.set(n.id, n);
        act(w, `normalize batch ${bi + 1}`, "done", `${res.data.jobs.filter((x) => x.relevant).length}/${res.data.jobs.length} relevant`, res.model, res.inputTokens, res.outputTokens);
      } catch (e) {
        if (e instanceof BudgetExceeded || ctl.signal.aborted) throw e;
        act(w, `normalize batch ${bi + 1}`, "failed", String(e instanceof Error ? e.message : e));
        // Fall back to provider data for this batch rather than dropping it.
        for (const { i, j } of batch)
          normalized.set(i, {
            id: i, requirements: j.requirements, work_mode: j.work_mode, employment_type: j.employment_type,
            salary_min: j.salary_min, salary_max: j.salary_max, salary_currency: j.salary_currency,
            relevant: true, relevance_note: "normalizer failed; kept raw",
          });
      }
    });
    checkCancelled();

    const screened = candidates
      .map((j, i) => ({ i, j: mergeNormalized(j, normalized.get(i)), n: normalized.get(i) }))
      .filter(({ n }) => !n || n.relevant);

    // ---- 5. VERIFY LINKS (deterministic, concurrent) ----
    progress("verifying", `${screened.length} links`);
    act("verifier", `verify ${screened.length} application links`, "started");
    const verification = await verifyAll(screened.map((s) => s.j), config.budgets.maxWorkers);
    // Only links that positively verified are kept: "up to 10 verified jobs", never unverified filler.
    const verified = screened.filter((s) => verification.get(s.j)?.status === "verified");
    act("verifier", "verify links", "done", `${verified.length} verified, ${screened.length - verified.length} dropped (dead or unreachable)`);
    checkCancelled();

    // ---- 6. EVALUATE (Opus) ----
    progress("evaluating", `${verified.length} candidates`);
    const evals = new Map<number, { score: number; explanation: string }>();
    for (const batch of chunk(verified, 12)) {
      act("orchestrator", `evaluate ${batch.length} candidates`, "started", undefined, llm.modelFor("orchestrator"));
      budget.check();
      const res = await llm.structured({
        role: "orchestrator",
        system: ORCHESTRATOR_SYSTEM,
        user: `Score each job for THIS user. Be honest; a 90+ means a near-perfect fit on role, seniority, skills, location/remote and salary.
USER PROFILE: ${JSON.stringify({ headline: profile.headline, summary: profile.summary, skills: profile.skills, work_history: profile.work_history.map((w) => ({ title: w.title, company: w.company })), education: profile.education, location: profile.location })}
PREFERENCES: ${JSON.stringify(prefs)}

${batch
  .map(
    ({ i, j }) => `<job id="${i}">
TITLE: ${j.title} @ ${j.company} | ${j.location ?? "n/a"} | ${j.work_mode} | ${j.salary_text ?? (j.salary_min ? `${j.salary_min}-${j.salary_max} ${j.salary_currency}` : "salary n/a")} | ${j.employment_type ?? ""}
REQUIREMENTS: ${j.requirements.slice(0, 12).join(" · ") || "n/a"}
${untrusted(j.description, 1500)}
</job>`,
  )
  .join("\n\n")}`,
        output: { name: "submit_evaluations", description: "Submit match evaluations", schema: Evaluations },
        maxTokens: 4000,
        signal: ctl.signal,
      });
      budget.record("orchestrator", res.inputTokens, res.outputTokens);
      for (const e of res.data.evaluations) evals.set(e.id, { score: e.score, explanation: e.explanation });
      act("orchestrator", "evaluate batch", "done", `${res.data.evaluations.length} scored`, res.model, res.inputTokens, res.outputTokens);
    }
    checkCancelled();

    // ---- 7. PERSIST top N (never pad to target) ----
    const ranked = verified
      .map((s) => ({ ...s, ev: evals.get(s.i) ?? { score: 50, explanation: "Not scored (evaluation skipped)." } }))
      .sort((a, b) => b.ev.score - a.ev.score)
      .slice(0, target);
    let saved = 0;
    for (const s of ranked) {
      const v = verification.get(s.j)!;
      const rec = repo.insertJob(session.id, s.j, {
        match_score: s.ev.score,
        match_explanation: s.ev.explanation,
        verified_at: new Date().toISOString(),
        verification_status: v.status,
        verification_http_status: v.http,
      });
      if (rec) saved++;
    }
    progress("done", `${saved} jobs saved`);
    act("system", "persist results", "done", `${saved} saved (target ${target}; never padded)`);
    return finish({ status: "completed", jobs_verified: saved });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const cancelled = ctl.signal.aborted || msg === "cancelled";
    act("system", cancelled ? "cancelled" : "failed", "failed", msg);
    log.warn({ session: session.id, err: msg }, cancelled ? "search cancelled" : "search failed");
    return finish({ status: cancelled ? "cancelled" : "failed", error: cancelled ? null : msg });
  }
}

// ----------------------------- helpers -------------------------------------
function mergeNormalized(j: RawJob, n?: Normalized): RawJob {
  if (!n) return j;
  return {
    ...j,
    requirements: j.requirements.length ? j.requirements : n.requirements,
    work_mode: j.work_mode !== "unknown" ? j.work_mode : n.work_mode,
    employment_type: j.employment_type ?? n.employment_type,
    salary_min: j.salary_min ?? n.salary_min,
    salary_max: j.salary_max ?? n.salary_max,
    salary_currency: j.salary_currency ?? n.salary_currency,
  };
}

export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/** Bounded-concurrency pool. */
export async function runPool<T>(items: T[], concurrency: number, fn: (item: T, index: number) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        await fn(items[i], i);
      }
    }),
  );
}
