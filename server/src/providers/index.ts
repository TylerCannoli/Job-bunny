import type { RawJob } from "../types.js";
import { config } from "../config.js";
import { remotive } from "./remotive.js";
import { arbeitnow } from "./arbeitnow.js";
import { usajobs } from "./usajobs.js";
import { boardProviders } from "./boards.js";
import { adzuna } from "./adzuna.js";
import { fixtureProvider } from "./fixture.js";

export interface SearchParams {
  query: string;
  location?: string | null;
  remoteOnly?: boolean;
  limit: number;
  signal?: AbortSignal;
}

export interface JobProvider {
  name: string;
  /** False when a required credential/config is missing — provider is skipped, not failed. */
  available(): boolean;
  search(params: SearchParams): Promise<RawJob[]>;
}

export function allProviders(): JobProvider[] {
  const list: JobProvider[] = [remotive, arbeitnow, usajobs, adzuna, ...boardProviders(config.boards)];
  if (process.env.JOB_BUNNY_FIXTURE === "1") list.push(fixtureProvider()); // offline demo data, clearly labelled "(Sample)"
  return list;
}

export function availableProviders(): JobProvider[] {
  return allProviders().filter((p) => p.available());
}

/** Shared fetch with timeout and a polite UA. Providers must respect rate limits; we never hammer. */
export async function fetchJson<T>(url: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<T> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: init.signal ?? ctl.signal,
      headers: { "User-Agent": "JobBunny/0.1 (+local desktop companion)", Accept: "application/json", ...(init.headers ?? {}) },
    });
    if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(t);
  }
}

export function stripHtml(html: string | null | undefined): string | null {
  if (!html) return null;
  return html
    .replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>|<\/p>|<\/li>|<\/h\d>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function inferWorkMode(...texts: (string | null | undefined)[]): RawJob["work_mode"] {
  const t = texts.filter(Boolean).join(" ").toLowerCase();
  if (/\bhybrid\b/.test(t)) return "hybrid";
  if (/\bremote\b|work from home|wfh|anywhere/.test(t)) return "remote";
  if (/\bon[- ]?site\b|in[- ]office/.test(t)) return "onsite";
  return "unknown";
}

export function matchesQuery(text: string, query: string): boolean {
  const terms = query
    .toLowerCase()
    .split(/[\s,]+/)
    .filter((w) => w.length > 2);
  if (!terms.length) return true;
  const hay = text.toLowerCase();
  return terms.some((t) => hay.includes(t));
}
