import type { Activity, ChatMessage, Draft, Greeting, Health, Job, Schedule, Session } from "./types";

export const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "http://127.0.0.1:4747";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
  return body as T;
}

const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const put = (body: unknown): RequestInit => ({ method: "PUT", body: JSON.stringify(body) });
const post = (body?: unknown): RequestInit => ({ method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  health: () => req<Health>("/api/health"),
  greeting: () => req<Greeting>(`/api/greeting?tz=${encodeURIComponent(tz)}`),
  jobs: (status?: string, sort = "score") => req<Job[]>(`/api/jobs?sort=${sort}${status ? `&status=${status}` : ""}`),
  job: (id: string) => req<Job & { drafts: Draft[] }>(`/api/jobs/${id}`),
  setStatus: (id: string, status: string) => req<Job>(`/api/jobs/${id}/status`, post({ status })),
  search: (query?: string | null, count = 10) => req<{ started: boolean }>("/api/search", post({ query, count })),
  cancel: (id: string) => req<{ cancelled: boolean }>(`/api/search/${id}/cancel`, post()),
  sessions: () => req<Session[]>("/api/sessions"),
  activity: () => req<Activity[]>("/api/activity"),
  profile: () => req<any>("/api/profile"),
  saveProfile: (p: unknown) => req<any>("/api/profile", put(p)),
  preferences: () => req<any>("/api/preferences"),
  savePreferences: (p: unknown) => req<any>("/api/preferences", put(p)),
  drafts: (jobId?: string) => req<Draft[]>(`/api/drafts${jobId ? `?job_id=${jobId}` : ""}`),
  createDraft: (jobId: string, kind: string, question?: string) => req<Draft>(`/api/jobs/${jobId}/drafts`, post({ kind, question })),
  updateDraft: (id: string, patch: { content?: string; approved?: boolean; save_as_reusable?: boolean }) => req<Draft>(`/api/drafts/${id}`, put(patch)),
  deleteDraft: (id: string) => req<void>(`/api/drafts/${id}`, { method: "DELETE" }),
  chatHistory: () => req<ChatMessage[]>("/api/chat"),
  chat: (text: string) => req<{ reply: string; action: string | null; action_args: any; actionResult: any }>("/api/chat", post({ text })),
  schedule: () => req<Schedule>("/api/schedule"),
  setSchedule: (enabled: boolean, cron?: string) => req<Schedule>("/api/schedule", put({ enabled, cron })),
  exportData: () => req<unknown>("/api/export"),
  deleteData: () => req<{ deleted: boolean }>("/api/data", { method: "DELETE" }),
};

/** Subscribe to server events; returns an unsubscribe fn. EventSource reconnects on its own. */
export function subscribe(handlers: Record<string, (data: any) => void>): () => void {
  const es = new EventSource(`${API_BASE}/api/events`);
  for (const [evt, fn] of Object.entries(handlers)) es.addEventListener(evt, (e) => fn(JSON.parse((e as MessageEvent).data || "{}")));
  return () => es.close();
}

export const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Open the dashboard: a second Tauri window when native, otherwise navigate the SPA. */
export async function openDashboard(route = "jobs") {
  if (isTauri()) {
    const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
    const existing = await WebviewWindow.getByLabel("dashboard");
    if (existing) {
      await existing.show();
      await existing.setFocus();
      await existing.emit("navigate", route);
      return;
    }
    new WebviewWindow("dashboard", {
      url: `index.html#/dashboard/${route}`,
      title: "Job Bunny — Dashboard",
      width: 1180,
      height: 780,
      minWidth: 860,
      minHeight: 560,
      decorations: true,
      transparent: false,
      center: true,
    });
  } else {
    window.location.hash = `#/dashboard/${route}`;
  }
}

export function fmtSalary(j: { salary_min: number | null; salary_max: number | null; salary_currency: string | null; salary_text: string | null }) {
  if (j.salary_text) return j.salary_text;
  if (j.salary_min || j.salary_max) {
    const f = (n: number | null) => (n == null ? "?" : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
    return `${j.salary_currency ?? "USD"} ${f(j.salary_min)}–${f(j.salary_max)}`;
  }
  return "Salary not published";
}

export function timeAgo(iso: string | null) {
  if (!iso) return "never";
  // SQLite default timestamps carry a Z; ISO strings from JS do too.
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
