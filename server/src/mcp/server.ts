import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Repo } from "../db/repo.js";
import type { LLM } from "../ai/client.js";
import { runSearch } from "../ai/orchestrator.js";
import { prepareDraft } from "../ai/applications.js";
import { DraftKind, JobStatus, Preferences, type JobRecord } from "../types.js";

/**
 * Job Bunny MCP server. Exposes Bunny's capabilities as tools any MCP-compatible
 * Claude client can call (Claude Desktop, Claude Code, custom connectors).
 *
 * It never exposes raw résumé text or credentials; drafts are returned only when
 * explicitly requested, and nothing here submits an application.
 */
export function createMcpServer(repo: Repo, llm: LLM) {
  const server = new McpServer({ name: "job-bunny", version: "0.1.0" });
  const text = (v: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(v, null, 2) }] });
  const notFound = { error: "Job not found" };
  const publicJob = (j: JobRecord) => ({
    id: j.id, title: j.title, company: j.company, location: j.location, work_mode: j.work_mode,
    salary: j.salary_text ?? (j.salary_min ? `${j.salary_min}-${j.salary_max} ${j.salary_currency ?? ""}`.trim() : null),
    employment_type: j.employment_type, apply_url: j.apply_url, source: j.source,
    match_score: j.match_score, match_explanation: j.match_explanation, status: j.status,
    verification_status: j.verification_status, discovered_at: j.discovered_at,
  });
  const setStatus = (id: string, status: JobStatus) => {
    const j = repo.setJobStatus(id, status);
    return text(j ? publicJob(j) : notFound);
  };

  server.registerTool(
    "search_jobs",
    {
      description:
        "Run a Job Bunny search (Opus plans, Sonnet workers normalize, links verified). Returns the saved, verified jobs. May take 1-3 minutes.",
      inputSchema: {
        query: z.string().optional().describe("Natural-language request, e.g. 'remote forward deployed engineer roles'"),
        count: z.number().int().min(1).max(25).optional(),
      },
    },
    async ({ query, count }) => {
      try {
        const s = await runSearch(repo, llm, { trigger: "mcp", query: query ?? null, count });
        return text({ session: s, jobs: repo.listJobs({ sessionId: s.id, orderBy: "score" }).map(publicJob) });
      } catch (e) {
        return text({ error: e instanceof Error ? e.message : String(e) });
      }
    },
  );

  server.registerTool(
    "list_jobs",
    {
      description: "List jobs Bunny has found, optionally filtered by status (new, saved, applied, dismissed, rejected).",
      inputSchema: { status: JobStatus.optional(), limit: z.number().int().min(1).max(200).optional() },
    },
    async ({ status, limit }) => text(repo.listJobs({ status, limit: limit ?? 50, orderBy: "score" }).map(publicJob)),
  );

  server.registerTool(
    "get_job_details",
    { description: "Full details for one job, including description, requirements and drafts.", inputSchema: { job_id: z.string() } },
    async ({ job_id }) => {
      const j = repo.getJob(job_id);
      if (!j) return text(notFound);
      return text({ ...publicJob(j), description: j.description, requirements: j.requirements, source_url: j.source_url, drafts: repo.listDrafts(j.id) });
    },
  );

  server.registerTool("save_job", { description: "Mark a job as saved.", inputSchema: { job_id: z.string() } }, async ({ job_id }) => setStatus(job_id, "saved"));
  server.registerTool(
    "dismiss_job",
    { description: "Dismiss a job so it no longer appears as new.", inputSchema: { job_id: z.string() } },
    async ({ job_id }) => setStatus(job_id, "dismissed"),
  );

  server.registerTool(
    "prepare_application",
    {
      description: "Draft an editable application answer grounded ONLY in the user's stored profile. Never submits anything.",
      inputSchema: { job_id: z.string(), kind: DraftKind.optional(), question: z.string().optional() },
    },
    async ({ job_id, kind, question }) => {
      const j = repo.getJob(job_id);
      if (!j) return text(notFound);
      try {
        return text(await prepareDraft(repo, llm, j, kind ?? "cover_letter", question ?? null));
      } catch (e) {
        return text({ error: e instanceof Error ? e.message : String(e) });
      }
    },
  );

  server.registerTool("get_application_status", { description: "Counts of jobs by status plus the saved and applied lists.", inputSchema: {} }, async () =>
    text({ counts: repo.countJobs(), saved: repo.listJobs({ status: "saved" }).map(publicJob), applied: repo.listJobs({ status: "applied" }).map(publicJob) }),
  );

  server.registerTool(
    "get_search_history",
    { description: "Recent search sessions with token/cost usage.", inputSchema: { limit: z.number().int().min(1).max(100).optional() } },
    async ({ limit }) => text(repo.listSessions(limit ?? 20)),
  );

  server.registerTool(
    "update_job_preferences",
    { description: "Update target roles, keywords, locations, remote preference, salary floor, etc.", inputSchema: Preferences.partial().shape },
    async (patch) => text(repo.updatePreferences(patch as Partial<Preferences>)),
  );

  server.registerTool("get_job_preferences", { description: "Read current job preferences.", inputSchema: {} }, async () => text(repo.getPreferences()));

  return server;
}
