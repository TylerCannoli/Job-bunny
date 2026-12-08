export type BunnyState = "idle" | "greeting" | "excited" | "thinking" | "searching" | "success" | "error" | "sleeping";

export interface Greeting {
  text: string;
  state: BunnyState;
  excited: boolean;
  awayMs: number | null;
  bucket: string;
  lastVisit: string | null;
  counts: Record<string, number>;
  newSinceLastVisit: number;
}

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string | null;
  work_mode: string;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_text: string | null;
  employment_type: string | null;
  description: string | null;
  requirements: string[];
  apply_url: string;
  source_url: string;
  source: string;
  discovered_at: string;
  verified_at: string | null;
  verification_status: "verified" | "unverified" | "dead";
  match_score: number | null;
  match_explanation: string | null;
  status: "new" | "saved" | "applied" | "dismissed" | "rejected";
}

export interface Draft {
  id: string;
  job_id: string;
  kind: string;
  question: string | null;
  content: string;
  missing_info: string[];
  approved: boolean;
  created_at: string;
  updated_at: string;
}

export interface Session {
  id: string;
  trigger: string;
  query: string | null;
  status: string;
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

export interface Activity {
  id: number;
  session_id: string | null;
  worker: string;
  model: string | null;
  task: string;
  status: string;
  detail: string | null;
  input_tokens: number;
  output_tokens: number;
  created_at: string;
}

export interface Health {
  ok: boolean;
  ai: { provider: string; orchestrator: string; worker: string; hasApiKey: boolean };
  providers: string[];
  budgets: Record<string, number>;
  timezone: string;
}

export interface ChatMessage {
  id?: number;
  role: "user" | "bunny";
  content: string;
  created_at?: string;
}

export interface Schedule {
  id: string;
  enabled: number;
  cron: string;
  last_run_at: string | null;
  next_run_at: string | null;
}
