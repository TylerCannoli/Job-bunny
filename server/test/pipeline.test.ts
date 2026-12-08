import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import { openDb } from "../src/db/index.js";
import { Repo, fingerprintJob } from "../src/db/repo.js";
import { MockLLM, RunBudget, BudgetExceeded } from "../src/ai/client.js";
import { runSearch, cancelSearch } from "../src/ai/orchestrator.js";
import { fixtureProvider } from "../src/providers/fixture.js";
import { verifyLink } from "../src/verify.js";
import { fastIntent } from "../src/ai/chat.js";
import { prepareDraft } from "../src/ai/applications.js";
import { createApp } from "../src/api.js";
import { Scheduler } from "../src/scheduler.js";

// Local stand-in for employer career pages: /jobs/N → 200, /jobs/dead → 404
let server: http.Server;
let base = "";
beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url?.endsWith("/dead")) {
      res.writeHead(404);
      return res.end("not found");
    }
    res.writeHead(200, { "content-type": "text/html" });
    res.end("<html><body><h1>Apply now</h1></body></html>");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as any).port}/jobs`;
});
afterAll(() => server.close());

const freshRepo = () => new Repo(openDb(":memory:"));
const json = { "content-type": "application/json" };

describe("dedupe fingerprint", () => {
  it("normalizes case, punctuation and parentheticals", () => {
    const a = fingerprintJob({ title: "AI Engineer, Agents (Sample)", company: "SampleCo 2", location: "Austin, TX" });
    const b = fingerprintJob({ title: "ai engineer agents", company: "sampleco 2", location: "austin tx" });
    expect(a).toBe(b);
  });
});

describe("link verification", () => {
  it("marks live links verified and 404s dead", async () => {
    expect((await verifyLink(`${base}/1`)).status).toBe("verified");
    expect((await verifyLink(`${base}/dead`)).status).toBe("dead");
  });
  it("reports unreachable hosts as unverified, not verified", async () => {
    expect((await verifyLink("http://127.0.0.1:1/nope", 2000)).status).toBe("unverified");
  });
});

describe("budget", () => {
  it("throws when spend exceeds the per-run cap", () => {
    const b = new RunBudget({ maxWorkers: 4, targetJobs: 10, maxTokensPerRun: 1e9, maxUsdPerRun: 0.01, maxRunSeconds: 999, maxRetries: 0, requestTimeoutMs: 1000 });
    b.record("orchestrator", 1_000_000, 0); // $15 at the default price
    expect(() => b.check()).toThrow(BudgetExceeded);
  });
});

describe("end-to-end search (mock LLM + fixture provider)", () => {
  it("plans, collects, dedupes, normalizes, verifies, evaluates, persists ≤ target and never pads", async () => {
    const repo = freshRepo();
    repo.updatePreferences({ target_roles: ["AI Engineer", "Forward Deployed Engineer"], remote_preference: "any" });
    const stages: string[] = [];
    const s = await runSearch(repo, new MockLLM(), {
      trigger: "manual",
      query: "find me 10 ai engineer jobs",
      count: 10,
      providers: [fixtureProvider(base)],
      onProgress: (e) => stages.push(e.stage),
    });
    expect(s.status).toBe("completed");
    expect(stages).toEqual(expect.arrayContaining(["planning", "collecting", "deduped", "normalizing", "verifying", "evaluating", "done"]));
    const jobs = repo.listJobs({ sessionId: s.id });
    // The query matches 10 of the 11 fixtures; 1 is an in-run duplicate and 1 has a dead link → 8 saved, not padded to 10.
    expect(jobs.length).toBe(8);
    expect(s.jobs_verified).toBe(8);
    expect(jobs.every((j) => j.verification_status === "verified")).toBe(true);
    expect(jobs.every((j) => typeof j.match_score === "number" && j.match_explanation)).toBe(true);
    expect(jobs.find((j) => j.title.startsWith("Dead Link"))).toBeUndefined();
    expect(s.input_tokens).toBeGreaterThan(0);
    expect(s.estimated_cost_usd).toBe(0); // mock runs are free
    expect(repo.listActivity(s.id).length).toBeGreaterThan(5);
  });

  it("second run dedupes against history → saves nothing new", async () => {
    const repo = freshRepo();
    await runSearch(repo, new MockLLM(), { trigger: "manual", query: "ai", providers: [fixtureProvider(base)] });
    const s2 = await runSearch(repo, new MockLLM(), { trigger: "scheduled", query: "ai", providers: [fixtureProvider(base)] });
    expect(s2.status).toBe("completed");
    expect(s2.jobs_verified).toBe(0);
  });

  it("a failing source does not fail the run", async () => {
    const repo = freshRepo();
    const broken = { name: "broken", available: () => true, search: async () => { throw new Error("HTTP 503"); } };
    const s = await runSearch(repo, new MockLLM(), { trigger: "manual", query: "ai", providers: [broken, fixtureProvider(base)] });
    expect(s.status).toBe("completed");
    expect(s.jobs_verified).toBeGreaterThan(0);
  });

  it("prevents duplicate concurrent runs and supports cancellation", async () => {
    const repo = freshRepo();
    const slow = { ...fixtureProvider(base), search: async (p: any) => (await new Promise((r) => setTimeout(r, 400)), fixtureProvider(base).search(p)) };
    const p1 = runSearch(repo, new MockLLM(), { trigger: "manual", query: "ai", providers: [slow] });
    await new Promise((r) => setTimeout(r, 50));
    await expect(runSearch(repo, new MockLLM(), { trigger: "manual", query: "ai", providers: [slow] })).rejects.toThrow(/already running/);
    const running = repo.getRunningSession()!;
    expect(cancelSearch(running.id)).toBe(true);
    const s = await p1;
    expect(s.status).toBe("cancelled");
    expect(repo.listJobs().length).toBe(0);
  });
});

describe("chat fast intents", () => {
  it("parses search commands without a model call", () => {
    const r = fastIntent("Find me 10 remote jobs")!;
    expect(r.action).toBe("search");
    expect(r.action_args).toMatchObject({ count: 10 });
    expect(String(r.action_args!.query)).toMatch(/remote/);
  });
  it("parses application prep by job number", () => {
    expect(fastIntent("Prepare an application for job number 3")!.action_args).toMatchObject({ job_index: 3 });
  });
  it("schedules and unschedules daily search", () => {
    expect(fastIntent("Search again tomorrow")!.action_args).toMatchObject({ enabled: true });
    expect(fastIntent("Turn off the daily search")!.action_args).toMatchObject({ enabled: false });
  });
  it("is honest about Duet", () => {
    const r = fastIntent("Ask Duet to review my job search")!;
    expect(r.action).toBeNull();
    expect(r.reply).toMatch(/can't message Claude Duet/);
  });
});

describe("application drafting", () => {
  it("asks for info instead of inventing when the profile is empty", async () => {
    const repo = freshRepo();
    const job = repo.insertJob(null, (await fixtureProvider(base).search({ query: "", limit: 1 }))[0])!;
    const d = await prepareDraft(repo, new MockLLM(), job, "cover_letter", null);
    expect(d.content).toMatch(/NEEDS INFO/);
    expect(d.missing_info.length).toBeGreaterThan(0);
    expect(d.approved).toBe(false);
  });
  it("drafts stay editable and need explicit approval", async () => {
    const repo = freshRepo();
    repo.updateProfile({ skills: ["Python", "TypeScript"], summary: "IS senior building AI agents." });
    const job = repo.insertJob(null, (await fixtureProvider(base).search({ query: "", limit: 1 }))[0])!;
    const d = await prepareDraft(repo, new MockLLM(), job, "why_this_job", null);
    expect(d.approved).toBe(false);
    const edited = repo.updateDraft(d.id, { content: "My own words.", approved: true })!;
    expect(edited.content).toBe("My own words.");
    expect(edited.approved).toBe(true);
  });
});

describe("HTTP API", () => {
  it("serves greeting, records visit, toggles schedule, tracks job status, exports and deletes data", async () => {
    const repo = freshRepo();
    const llm = new MockLLM();
    const scheduler = new Scheduler(repo, llm);
    const app = createApp({ repo, llm, scheduler });
    const g1 = await (await app.request("/api/greeting?tz=America/Chicago")).json();
    expect(g1.bucket).toBe("first");
    const g2 = await (await app.request("/api/greeting?tz=America/Chicago")).json();
    expect(g2.bucket).toBe("same_day");

    const sch = await (await app.request("/api/schedule", { method: "PUT", body: JSON.stringify({ enabled: true, cron: "0 9 * * *" }), headers: json })).json();
    expect(sch.enabled).toBe(1);
    expect(sch.next_run_at).toBeTruthy();
    expect((await app.request("/api/schedule", { method: "PUT", body: JSON.stringify({ enabled: true, cron: "not a cron" }), headers: json })).status).toBe(400);
    const off = await (await app.request("/api/schedule", { method: "PUT", body: JSON.stringify({ enabled: false }), headers: json })).json();
    expect(off.enabled).toBe(0);
    scheduler.stop();

    const job = repo.insertJob(null, (await fixtureProvider(base).search({ query: "", limit: 1 }))[0])!;
    const saved = await (await app.request(`/api/jobs/${job.id}/status`, { method: "POST", body: JSON.stringify({ status: "saved" }), headers: json })).json();
    expect(saved.status).toBe("saved");
    expect((await app.request(`/api/jobs/${job.id}/status`, { method: "POST", body: JSON.stringify({ status: "bogus" }), headers: json })).status).toBe(400);
    expect((await (await app.request("/api/jobs?status=saved")).json()).length).toBe(1);

    const exp = await (await app.request("/api/export")).json();
    expect(exp.settings.length).toBeGreaterThan(0);
    expect(exp.jobs.length).toBe(1);
    expect((await app.request("/api/data", { method: "DELETE" })).status).toBe(200);
    const after = await (await app.request("/api/export")).json();
    expect(after.settings.length).toBe(0);
    expect(after.jobs.length).toBe(0);
  });
});
