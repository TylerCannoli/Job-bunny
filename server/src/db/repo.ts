import { createHash, randomUUID } from "node:crypto";
import type { DB } from "./index.js";
import { nowIso } from "./index.js";
import {
  Preferences,
  Profile,
  type DraftKind,
  type JobRecord,
  type JobStatus,
  type RawJob,
  type SearchSession,
} from "../types.js";

const J = (v: unknown) => JSON.stringify(v);
const P = <T>(s: unknown, fallback: T): T => {
  if (typeof s !== "string") return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
};

export function fingerprintJob(j: Pick<RawJob, "title" | "company" | "location">): string {
  const norm = (s: string | null | undefined) =>
    (s ?? "")
      .toLowerCase()
      .replace(/\(.*?\)/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  return createHash("sha1").update(`${norm(j.company)}|${norm(j.title)}|${norm(j.location)}`).digest("hex");
}

export interface Draft {
  id: string;
  job_id: string;
  kind: DraftKind;
  question: string | null;
  content: string;
  missing_info: string[];
  approved: boolean;
  created_at: string;
  updated_at: string;
}

export class Repo {
  constructor(public db: DB) {}

  // ---------- settings ----------
  getSetting(key: string): string | null {
    const r = this.db.prepare("SELECT value FROM settings WHERE key=?").get(key) as { value: string } | undefined;
    return r?.value ?? null;
  }
  setSetting(key: string, value: string) {
    this.db
      .prepare(
        "INSERT INTO settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
      )
      .run(key, value, nowIso());
  }

  // ---------- visits ----------
  getLastVisit(): string | null {
    return this.getSetting("last_visit");
  }
  recordVisit(at = nowIso()) {
    this.setSetting("last_visit", at);
  }

  // ---------- profile / preferences ----------
  getProfile(): Profile {
    const r = this.db.prepare("SELECT * FROM profile WHERE id=1").get() as Record<string, unknown>;
    return Profile.parse({
      ...r,
      work_history: P(r.work_history, []),
      education: P(r.education, []),
      skills: P(r.skills, []),
      certifications: P(r.certifications, []),
      links: P(r.links, {}),
    });
  }
  updateProfile(patch: Partial<Profile>): Profile {
    const merged = Profile.parse({ ...this.getProfile(), ...patch });
    this.db
      .prepare(
        `UPDATE profile SET full_name=@full_name,email=@email,phone=@phone,location=@location,headline=@headline,
         summary=@summary,resume_text=@resume_text,work_history=@work_history,education=@education,skills=@skills,
         certifications=@certifications,links=@links,work_authorization=@work_authorization,updated_at=@updated_at WHERE id=1`,
      )
      .run({
        ...merged,
        work_history: J(merged.work_history),
        education: J(merged.education),
        skills: J(merged.skills),
        certifications: J(merged.certifications),
        links: J(merged.links),
        updated_at: nowIso(),
      });
    return merged;
  }
  getPreferences(): Preferences {
    const r = this.db.prepare("SELECT * FROM preferences WHERE id=1").get() as Record<string, unknown>;
    return Preferences.parse({
      ...r,
      target_roles: P(r.target_roles, []),
      keywords: P(r.keywords, []),
      excluded_keywords: P(r.excluded_keywords, []),
      locations: P(r.locations, []),
      employment_types: P(r.employment_types, ["full-time"]),
      seniority: P(r.seniority, []),
    });
  }
  updatePreferences(patch: Partial<Preferences>): Preferences {
    const merged = Preferences.parse({ ...this.getPreferences(), ...patch });
    this.db
      .prepare(
        `UPDATE preferences SET target_roles=@target_roles,keywords=@keywords,excluded_keywords=@excluded_keywords,
         locations=@locations,remote_preference=@remote_preference,min_salary=@min_salary,employment_types=@employment_types,
         seniority=@seniority,notes=@notes,updated_at=@updated_at WHERE id=1`,
      )
      .run({
        ...merged,
        target_roles: J(merged.target_roles),
        keywords: J(merged.keywords),
        excluded_keywords: J(merged.excluded_keywords),
        locations: J(merged.locations),
        employment_types: J(merged.employment_types),
        seniority: J(merged.seniority),
        updated_at: nowIso(),
      });
    return merged;
  }

  // ---------- sessions ----------
  createSession(trigger: SearchSession["trigger"], query: string | null): SearchSession {
    const s: SearchSession = {
      id: randomUUID(),
      trigger,
      query,
      status: "running",
      plan: null,
      started_at: nowIso(),
      finished_at: null,
      jobs_found: 0,
      jobs_verified: 0,
      input_tokens: 0,
      output_tokens: 0,
      estimated_cost_usd: 0,
      error: null,
    };
    this.db
      .prepare(`INSERT INTO search_sessions (id,trigger,query,status,started_at) VALUES (@id,@trigger,@query,@status,@started_at)`)
      .run({ id: s.id, trigger: s.trigger, query: s.query, status: s.status, started_at: s.started_at });
    return s;
  }
  updateSession(id: string, patch: Partial<SearchSession>) {
    const cur = this.getSession(id);
    if (!cur) return;
    const next = { ...cur, ...patch };
    this.db
      .prepare(
        `UPDATE search_sessions SET status=@status,plan=@plan,finished_at=@finished_at,jobs_found=@jobs_found,
         jobs_verified=@jobs_verified,input_tokens=@input_tokens,output_tokens=@output_tokens,
         estimated_cost_usd=@estimated_cost_usd,error=@error WHERE id=@id`,
      )
      .run({
        id: next.id, status: next.status, plan: next.plan, finished_at: next.finished_at, jobs_found: next.jobs_found,
        jobs_verified: next.jobs_verified, input_tokens: next.input_tokens, output_tokens: next.output_tokens,
        estimated_cost_usd: next.estimated_cost_usd, error: next.error,
      });
  }
  getSession(id: string): SearchSession | undefined {
    return this.db.prepare("SELECT * FROM search_sessions WHERE id=?").get(id) as SearchSession | undefined;
  }
  getRunningSession(): SearchSession | undefined {
    return this.db.prepare("SELECT * FROM search_sessions WHERE status='running' ORDER BY started_at DESC LIMIT 1").get() as
      | SearchSession
      | undefined;
  }
  listSessions(limit = 50): SearchSession[] {
    return this.db.prepare("SELECT * FROM search_sessions ORDER BY started_at DESC LIMIT ?").all(limit) as SearchSession[];
  }

  // ---------- jobs ----------
  private rowToJob(r: Record<string, unknown>): JobRecord {
    return { ...(r as unknown as JobRecord), requirements: P(r.requirements, []) };
  }
  hasFingerprint(fp: string): boolean {
    return !!this.db.prepare("SELECT 1 FROM jobs WHERE fingerprint=?").get(fp);
  }
  insertJob(
    sessionId: string | null,
    j: RawJob,
    extra: Partial<Pick<JobRecord, "match_score" | "match_explanation" | "verified_at" | "verification_status" | "verification_http_status">> = {},
  ): JobRecord | null {
    const fp = fingerprintJob(j);
    if (this.hasFingerprint(fp)) return null;
    const id = randomUUID();
    this.db
      .prepare(
        `INSERT INTO jobs (id,fingerprint,session_id,title,company,location,work_mode,salary_min,salary_max,salary_currency,salary_text,
          employment_type,description,requirements,apply_url,source_url,source,discovered_at,verified_at,verification_status,
          verification_http_status,match_score,match_explanation,status,raw)
         VALUES (@id,@fingerprint,@session_id,@title,@company,@location,@work_mode,@salary_min,@salary_max,@salary_currency,@salary_text,
          @employment_type,@description,@requirements,@apply_url,@source_url,@source,@discovered_at,@verified_at,@verification_status,
          @verification_http_status,@match_score,@match_explanation,'new',@raw)`,
      )
      .run({
        id,
        fingerprint: fp,
        session_id: sessionId,
        title: j.title,
        company: j.company,
        location: j.location,
        work_mode: j.work_mode,
        salary_min: j.salary_min,
        salary_max: j.salary_max,
        salary_currency: j.salary_currency,
        salary_text: j.salary_text,
        employment_type: j.employment_type,
        description: j.description,
        requirements: J(j.requirements),
        apply_url: j.apply_url,
        source_url: j.source_url,
        source: j.source,
        discovered_at: nowIso(),
        verified_at: extra.verified_at ?? null,
        verification_status: extra.verification_status ?? "unverified",
        verification_http_status: extra.verification_http_status ?? null,
        match_score: extra.match_score ?? null,
        match_explanation: extra.match_explanation ?? null,
        raw: j.raw === undefined ? null : J(j.raw),
      });
    return this.getJob(id)!;
  }
  getJob(id: string): JobRecord | undefined {
    const r = this.db.prepare("SELECT * FROM jobs WHERE id=?").get(id) as Record<string, unknown> | undefined;
    return r ? this.rowToJob(r) : undefined;
  }
  listJobs(opts: { status?: JobStatus | JobStatus[]; sessionId?: string; limit?: number; orderBy?: "score" | "recent" } = {}) {
    const where: string[] = [];
    const params: unknown[] = [];
    if (opts.status) {
      const arr = Array.isArray(opts.status) ? opts.status : [opts.status];
      where.push(`status IN (${arr.map(() => "?").join(",")})`);
      params.push(...arr);
    }
    if (opts.sessionId) {
      where.push("session_id=?");
      params.push(opts.sessionId);
    }
    const order = opts.orderBy === "score" ? "match_score DESC NULLS LAST, discovered_at DESC" : "discovered_at DESC";
    const sql = `SELECT * FROM jobs ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY ${order} LIMIT ?`;
    params.push(opts.limit ?? 100);
    return (this.db.prepare(sql).all(...params) as Record<string, unknown>[]).map((r) => this.rowToJob(r));
  }
  setJobStatus(id: string, status: JobStatus): JobRecord | undefined {
    this.db.prepare("UPDATE jobs SET status=?, status_changed_at=? WHERE id=?").run(status, nowIso(), id);
    return this.getJob(id);
  }
  countJobs(): Record<string, number> {
    const rows = this.db.prepare("SELECT status, COUNT(*) c FROM jobs GROUP BY status").all() as { status: string; c: number }[];
    return Object.fromEntries(rows.map((r) => [r.status, r.c]));
  }

  // ---------- drafts ----------
  private rowToDraft(r: Record<string, unknown>): Draft {
    return {
      id: String(r.id),
      job_id: String(r.job_id),
      kind: r.kind as DraftKind,
      question: (r.question as string | null) ?? null,
      content: String(r.content),
      missing_info: P<string[]>(r.missing_info, []),
      approved: !!r.approved,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    };
  }
  createDraft(jobId: string, kind: DraftKind, content: string, question: string | null, missing: string[]): Draft {
    const id = randomUUID();
    const t = nowIso();
    this.db
      .prepare(`INSERT INTO application_drafts (id,job_id,kind,question,content,missing_info,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)`)
      .run(id, jobId, kind, question, content, J(missing), t, t);
    return this.getDraft(id)!;
  }
  getDraft(id: string): Draft | undefined {
    const r = this.db.prepare("SELECT * FROM application_drafts WHERE id=?").get(id) as Record<string, unknown> | undefined;
    return r ? this.rowToDraft(r) : undefined;
  }
  listDrafts(jobId?: string): Draft[] {
    const rows = (
      jobId
        ? this.db.prepare("SELECT * FROM application_drafts WHERE job_id=? ORDER BY created_at DESC").all(jobId)
        : this.db.prepare("SELECT * FROM application_drafts ORDER BY created_at DESC LIMIT 200").all()
    ) as Record<string, unknown>[];
    return rows.map((r) => this.rowToDraft(r));
  }
  updateDraft(id: string, patch: { content?: string; approved?: boolean }): Draft | undefined {
    const cur = this.getDraft(id);
    if (!cur) return undefined;
    this.db
      .prepare("UPDATE application_drafts SET content=?, approved=?, updated_at=? WHERE id=?")
      .run(patch.content ?? cur.content, (patch.approved ?? cur.approved) ? 1 : 0, nowIso(), id);
    return this.getDraft(id);
  }
  deleteDraft(id: string) {
    this.db.prepare("DELETE FROM application_drafts WHERE id=?").run(id);
  }

  // ---------- reusable answers ----------
  listAnswers() {
    return this.db.prepare("SELECT * FROM reusable_answers ORDER BY updated_at DESC").all() as {
      id: string; question_key: string; question: string; answer: string; updated_at: string;
    }[];
  }
  upsertAnswer(questionKey: string, question: string, answer: string) {
    this.db
      .prepare(
        `INSERT INTO reusable_answers (id,question_key,question,answer,updated_at) VALUES (?,?,?,?,?)
         ON CONFLICT(question_key) DO UPDATE SET question=excluded.question, answer=excluded.answer, updated_at=excluded.updated_at`,
      )
      .run(randomUUID(), questionKey, question, answer, nowIso());
  }

  // ---------- activity ----------
  logActivity(a: {
    sessionId: string | null; worker: string; model?: string | null; task: string;
    status: "started" | "done" | "failed" | "skipped"; detail?: string; inputTokens?: number; outputTokens?: number;
  }) {
    this.db
      .prepare(`INSERT INTO worker_activity (session_id,worker,model,task,status,detail,input_tokens,output_tokens) VALUES (?,?,?,?,?,?,?,?)`)
      .run(a.sessionId, a.worker, a.model ?? null, a.task, a.status, a.detail ?? null, a.inputTokens ?? 0, a.outputTokens ?? 0);
  }
  listActivity(sessionId?: string, limit = 100) {
    return sessionId
      ? this.db.prepare("SELECT * FROM worker_activity WHERE session_id=? ORDER BY id DESC LIMIT ?").all(sessionId, limit)
      : this.db.prepare("SELECT * FROM worker_activity ORDER BY id DESC LIMIT ?").all(limit);
  }

  // ---------- chat ----------
  addChat(role: "user" | "bunny", content: string) {
    this.db.prepare("INSERT INTO chat_messages (role,content) VALUES (?,?)").run(role, content);
  }
  listChat(limit = 50) {
    return (this.db.prepare("SELECT * FROM chat_messages ORDER BY id DESC LIMIT ?").all(limit) as unknown[]).reverse();
  }

  // ---------- schedule ----------
  getSchedule(id = "daily_search") {
    return this.db.prepare("SELECT * FROM scheduled_tasks WHERE id=?").get(id) as {
      id: string; kind: string; enabled: number; cron: string; last_run_at: string | null; next_run_at: string | null;
    };
  }
  updateSchedule(id: string, patch: { enabled?: boolean; cron?: string; last_run_at?: string | null; next_run_at?: string | null }) {
    const cur = this.getSchedule(id);
    this.db
      .prepare("UPDATE scheduled_tasks SET enabled=?, cron=?, last_run_at=?, next_run_at=?, updated_at=? WHERE id=?")
      .run(
        patch.enabled === undefined ? cur.enabled : patch.enabled ? 1 : 0,
        patch.cron ?? cur.cron,
        patch.last_run_at === undefined ? cur.last_run_at : patch.last_run_at,
        patch.next_run_at === undefined ? cur.next_run_at : patch.next_run_at,
        nowIso(),
        id,
      );
    return this.getSchedule(id);
  }

  // ---------- data controls ----------
  exportAll() {
    const t = (name: string) => this.db.prepare(`SELECT * FROM ${name}`).all();
    return {
      exported_at: nowIso(),
      profile: this.getProfile(),
      preferences: this.getPreferences(),
      jobs: t("jobs"),
      application_drafts: t("application_drafts"),
      reusable_answers: t("reusable_answers"),
      search_sessions: t("search_sessions"),
      worker_activity: t("worker_activity"),
      chat_messages: t("chat_messages"),
      settings: t("settings"),
      scheduled_tasks: t("scheduled_tasks"),
    };
  }
  deleteAllUserData() {
    this.db.transaction(() => {
      for (const t of ["application_drafts", "jobs", "reusable_answers", "worker_activity", "search_sessions", "chat_messages", "settings"]) {
        this.db.exec(`DELETE FROM ${t}`);
      }
      this.db.exec("DELETE FROM profile; DELETE FROM preferences; INSERT INTO profile (id) VALUES (1); INSERT INTO preferences (id) VALUES (1);");
    })();
  }
}
