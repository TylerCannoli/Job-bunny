import { Hono } from "hono";
import { cors } from "hono/cors";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { config } from "./config.js";
import type { Repo } from "./db/repo.js";
import type { LLM } from "./ai/client.js";
import { buildGreeting } from "./greeting.js";
import { cancelSearch, runSearch } from "./ai/orchestrator.js";
import { prepareDraft } from "./ai/applications.js";
import { chat } from "./ai/chat.js";
import { DraftKind, JobStatus, Preferences, Profile } from "./types.js";
import type { Scheduler } from "./scheduler.js";
import { availableProviders } from "./providers/index.js";

export interface AppDeps {
  repo: Repo;
  llm: LLM;
  scheduler: Scheduler;
}

type Listener = (evt: { type: string; data: unknown }) => void;
const listeners = new Set<Listener>();
export function broadcast(type: string, data: unknown) {
  for (const l of listeners) l({ type, data });
}

// The server binds to 127.0.0.1 and holds résumé data, so only the local UI may call it from a browser.
const ALLOWED_ORIGIN = /^(https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?|tauri:\/\/localhost|https?:\/\/tauri\.localhost)$/;

export function createApp({ repo, llm, scheduler }: AppDeps) {
  const app = new Hono();
  app.use("*", cors({ origin: (o) => (o && ALLOWED_ORIGIN.test(o) ? o : null) }));

  app.onError((err, c) => {
    const msg = err instanceof Error ? err.message : String(err);
    const status = err instanceof z.ZodError ? 400 : /already running/.test(msg) ? 409 : /not found/i.test(msg) ? 404 : 500;
    return c.json({ error: msg }, status);
  });

  const startSearch = (query: string | null, count?: number) => {
    runSearch(repo, llm, { trigger: "manual", query, count, onProgress: (evt) => broadcast("search_progress", evt) })
      .then((s) => broadcast("search_finished", s))
      .catch((e) => broadcast("search_finished", { status: "failed", error: String(e instanceof Error ? e.message : e) }));
  };

  // ---------- status / greeting ----------
  app.get("/api/health", (c) =>
    c.json({
      ok: true,
      ai: { provider: llm.provider, orchestrator: llm.modelFor("orchestrator"), worker: llm.modelFor("worker"), hasApiKey: llm.provider === "anthropic" },
      providers: availableProviders().map((p) => p.name),
      budgets: config.budgets,
      timezone: config.timezone,
    }),
  );

  app.get("/api/greeting", (c) => {
    const tz = c.req.query("tz") || config.timezone;
    const last = repo.getLastVisit();
    const g = buildGreeting(last, new Date(), tz);
    const counts = repo.countJobs();
    const newSince = last ? repo.listJobs({ status: "new", limit: 50 }).filter((j) => j.discovered_at > last).length : (counts.new ?? 0);
    repo.recordVisit();
    return c.json({ ...g, lastVisit: last, counts, newSinceLastVisit: newSince });
  });

  // Server-sent events for live bunny state updates
  app.get("/api/events", (c) =>
    streamSSE(c, async (stream) => {
      const l: Listener = (evt) => void stream.writeSSE({ event: evt.type, data: JSON.stringify(evt.data) });
      listeners.add(l);
      await stream.writeSSE({ event: "hello", data: "{}" });
      const ping = setInterval(() => void stream.writeSSE({ event: "ping", data: "{}" }), 25_000);
      try {
        await new Promise<void>((resolve) => stream.onAbort(resolve));
      } finally {
        clearInterval(ping);
        listeners.delete(l);
      }
    }),
  );

  // ---------- profile / preferences ----------
  app.get("/api/profile", (c) => c.json(repo.getProfile()));
  app.put("/api/profile", async (c) => c.json(repo.updateProfile(Profile.partial().parse(await c.req.json()))));
  app.get("/api/preferences", (c) => c.json(repo.getPreferences()));
  app.put("/api/preferences", async (c) => c.json(repo.updatePreferences(Preferences.partial().parse(await c.req.json()))));

  // ---------- search ----------
  app.post("/api/search", async (c) => {
    const body = z
      .object({ query: z.string().nullable().optional(), count: z.number().int().min(1).max(25).optional() })
      .parse(await c.req.json().catch(() => ({})));
    if (repo.getRunningSession()) return c.json({ error: "A search is already running" }, 409);
    // Fire and forget; the client follows progress via SSE / polling. The session row is created synchronously.
    startSearch(body.query ?? null, body.count);
    return c.json({ started: true, session: repo.getRunningSession() ?? repo.listSessions(1)[0] }, 202);
  });
  app.post("/api/search/:id/cancel", (c) => c.json({ cancelled: cancelSearch(c.req.param("id")) }));
  app.get("/api/sessions", (c) => c.json(repo.listSessions(Number(c.req.query("limit") ?? 50))));
  app.get("/api/sessions/:id", (c) => {
    const s = repo.getSession(c.req.param("id"));
    if (!s) return c.json({ error: "Session not found" }, 404);
    return c.json({ ...s, jobs: repo.listJobs({ sessionId: s.id, orderBy: "score" }), activity: repo.listActivity(s.id) });
  });
  app.get("/api/activity", (c) => c.json(repo.listActivity(undefined, Number(c.req.query("limit") ?? 100))));

  // ---------- jobs ----------
  app.get("/api/jobs", (c) => {
    const status = c.req.query("status");
    const sort = c.req.query("sort");
    const statuses = status ? z.array(JobStatus).parse(status.split(",")) : undefined;
    const jobs = repo.listJobs({ status: statuses, orderBy: sort === "recent" ? "recent" : "score", limit: Number(c.req.query("limit") ?? 200) });
    if (sort === "salary") jobs.sort((a, b) => (b.salary_max ?? b.salary_min ?? 0) - (a.salary_max ?? a.salary_min ?? 0));
    return c.json(jobs);
  });
  app.get("/api/jobs/:id", (c) => {
    const j = repo.getJob(c.req.param("id"));
    return j ? c.json({ ...j, drafts: repo.listDrafts(j.id) }) : c.json({ error: "Job not found" }, 404);
  });
  app.post("/api/jobs/:id/status", async (c) => {
    const { status } = z.object({ status: JobStatus }).parse(await c.req.json());
    const j = repo.setJobStatus(c.req.param("id"), status);
    return j ? c.json(j) : c.json({ error: "Job not found" }, 404);
  });

  // ---------- application drafts ----------
  app.post("/api/jobs/:id/drafts", async (c) => {
    const job = repo.getJob(c.req.param("id"));
    if (!job) return c.json({ error: "Job not found" }, 404);
    const body = z
      .object({ kind: DraftKind.default("cover_letter"), question: z.string().nullable().optional() })
      .parse(await c.req.json().catch(() => ({})));
    const draft = await prepareDraft(repo, llm, job, body.kind, body.question ?? null);
    return c.json(draft, 201);
  });
  app.get("/api/drafts", (c) => c.json(repo.listDrafts(c.req.query("job_id") || undefined)));
  app.put("/api/drafts/:id", async (c) => {
    const body = z
      .object({ content: z.string().optional(), approved: z.boolean().optional(), save_as_reusable: z.boolean().optional() })
      .parse(await c.req.json());
    const d = repo.updateDraft(c.req.param("id"), body);
    if (!d) return c.json({ error: "Draft not found" }, 404);
    if (body.save_as_reusable && d.approved) repo.upsertAnswer(`${d.kind}:${d.question ?? ""}`, d.question ?? d.kind, d.content);
    return c.json(d);
  });
  app.delete("/api/drafts/:id", (c) => {
    repo.deleteDraft(c.req.param("id"));
    return c.body(null, 204);
  });
  app.get("/api/answers", (c) => c.json(repo.listAnswers()));

  // ---------- chat ----------
  app.get("/api/chat", (c) => c.json(repo.listChat()));
  app.post("/api/chat", async (c) => {
    const { text } = z.object({ text: z.string().min(1).max(2000) }).parse(await c.req.json());
    repo.addChat("user", text);
    const out = await chat(repo, llm, text);
    const args = out.action_args ?? {};
    const pickJob = (statuses: ("new" | "saved")[]) => {
      if (args.job_id) return repo.getJob(String(args.job_id));
      const idx = Math.max(0, Number(args.job_index ?? 1) - 1);
      return repo.listJobs({ status: statuses, orderBy: "score" })[idx];
    };
    // Execute side-effecting actions server-side; the UI handles navigation ones.
    let actionResult: unknown = null;
    if (out.action === "search") {
      if (repo.getRunningSession()) {
        out.reply = "I'm already mid-search. One hunt at a time.";
        actionResult = { started: false };
      } else {
        startSearch(String(args.query ?? text), Math.min(25, Math.max(1, Number(args.count ?? 10) || 10)));
        actionResult = { started: true };
      }
    } else if (out.action === "schedule") {
      actionResult = scheduler.setEnabled(Boolean(args.enabled));
    } else if (out.action === "explain_job") {
      const job = pickJob(["new"]);
      if (job) {
        actionResult = { job_id: job.id, explanation: job.match_explanation, score: job.match_score };
        out.reply = job.match_explanation ? `${job.title} @ ${job.company} — ${job.match_explanation}` : `${job.title} @ ${job.company} hasn't been scored yet.`;
      } else {
        actionResult = { error: "No such job" };
        out.reply = "I don't have a job with that number yet. Run a search first.";
      }
    } else if (out.action === "prepare_application") {
      const job = pickJob(["new", "saved"]);
      actionResult = job ? { job_id: job.id } : { error: "No such job" };
      if (!job) out.reply = "I don't have a job with that number yet. Run a search first.";
    }
    repo.addChat("bunny", out.reply);
    return c.json({ ...out, actionResult });
  });

  // ---------- schedule ----------
  app.get("/api/schedule", (c) => c.json(repo.getSchedule()));
  app.put("/api/schedule", async (c) => {
    const b = z.object({ enabled: z.boolean(), cron: z.string().optional() }).parse(await c.req.json());
    try {
      return c.json(scheduler.setEnabled(b.enabled, b.cron));
    } catch (e) {
      return c.json({ error: e instanceof Error ? e.message : String(e) }, 400);
    }
  });

  // ---------- data controls ----------
  app.get("/api/export", (c) => c.json(repo.exportAll()));
  app.delete("/api/data", (c) => {
    repo.deleteAllUserData();
    return c.json({ deleted: true });
  });

  return app;
}
