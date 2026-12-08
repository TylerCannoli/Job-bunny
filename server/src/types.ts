import { z } from "zod";

export const WorkMode = z.enum(["remote", "hybrid", "onsite", "unknown"]);
export type WorkMode = z.infer<typeof WorkMode>;

export const JobStatus = z.enum(["new", "saved", "applied", "dismissed", "rejected"]);
export type JobStatus = z.infer<typeof JobStatus>;

/** The normalized record every provider adapter and Sonnet worker must return. */
export const RawJob = z.object({
  title: z.string().min(1),
  company: z.string().min(1),
  location: z.string().nullable().default(null),
  work_mode: WorkMode.default("unknown"),
  salary_min: z.number().int().nullable().default(null),
  salary_max: z.number().int().nullable().default(null),
  salary_currency: z.string().nullable().default(null),
  salary_text: z.string().nullable().default(null),
  employment_type: z.string().nullable().default(null),
  description: z.string().nullable().default(null),
  requirements: z.array(z.string()).default([]),
  apply_url: z.string().url(),
  source_url: z.string().url(),
  source: z.string().min(1),
  posted_at: z.string().nullable().default(null),
  raw: z.unknown().optional(),
});
export type RawJob = z.infer<typeof RawJob>;

export interface JobRecord extends Omit<RawJob, "raw" | "posted_at"> {
  id: string;
  fingerprint: string;
  session_id: string | null;
  discovered_at: string;
  verified_at: string | null;
  verification_status: "verified" | "unverified" | "dead";
  verification_http_status: number | null;
  match_score: number | null;
  match_explanation: string | null;
  status: JobStatus;
  status_changed_at: string | null;
}

export const Preferences = z.object({
  target_roles: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  excluded_keywords: z.array(z.string()).default([]),
  locations: z.array(z.string()).default([]),
  remote_preference: z.enum(["any", "remote", "hybrid", "onsite"]).default("any"),
  min_salary: z.number().int().nullable().default(null),
  employment_types: z.array(z.string()).default(["full-time"]),
  seniority: z.array(z.string()).default([]),
  notes: z.string().nullable().default(null),
});
export type Preferences = z.infer<typeof Preferences>;

export const Profile = z.object({
  full_name: z.string().nullable().default(null),
  email: z.string().nullable().default(null),
  phone: z.string().nullable().default(null),
  location: z.string().nullable().default(null),
  headline: z.string().nullable().default(null),
  summary: z.string().nullable().default(null),
  resume_text: z.string().nullable().default(null),
  work_history: z
    .array(
      z.object({
        company: z.string(),
        title: z.string(),
        start: z.string().nullable().default(null),
        end: z.string().nullable().default(null),
        highlights: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  education: z
    .array(
      z.object({
        school: z.string(),
        degree: z.string().nullable().default(null),
        field: z.string().nullable().default(null),
        graduation: z.string().nullable().default(null),
      }),
    )
    .default([]),
  skills: z.array(z.string()).default([]),
  certifications: z.array(z.string()).default([]),
  links: z.record(z.string()).default({}),
  work_authorization: z.string().nullable().default(null),
});
export type Profile = z.infer<typeof Profile>;

export const DraftKind = z.enum(["summary", "cover_letter", "why_this_job", "about_yourself", "experience", "skills", "custom"]);
export type DraftKind = z.infer<typeof DraftKind>;

export interface SearchSession {
  id: string;
  trigger: "manual" | "scheduled" | "mcp";
  query: string | null;
  status: "running" | "completed" | "cancelled" | "failed";
  plan: string | null;
  started_at: string;
  finished_at: string | null;
  jobs_found: number;
  jobs_verified: number;
  input_tokens: number;
  output_tokens: number;
  estimated_cost_usd: number;
  error: string | null;
}

export type BunnyState = "idle" | "greeting" | "excited" | "thinking" | "searching" | "success" | "error" | "sleeping";
