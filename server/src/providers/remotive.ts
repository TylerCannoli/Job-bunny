import { RawJob } from "../types.js";
import { fetchJson, stripHtml, type JobProvider } from "./index.js";

interface RemotiveJob {
  id: number; url: string; title: string; company_name: string; category: string; job_type: string;
  publication_date: string; candidate_required_location: string; salary: string; description: string;
}

/** Remotive public API — https://remotive.com/api/remote-jobs (no key; rate-limited, be gentle). */
export const remotive: JobProvider = {
  name: "remotive",
  available: () => true,
  async search({ query, limit, signal }) {
    const url = `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(query)}&limit=${Math.min(limit * 3, 50)}`;
    const data = await fetchJson<{ jobs: RemotiveJob[] }>(url, { signal });
    return (data.jobs ?? []).slice(0, limit * 2).map((j) =>
      RawJob.parse({
        title: j.title,
        company: j.company_name,
        location: j.candidate_required_location || "Remote",
        work_mode: "remote",
        salary_text: j.salary || null,
        employment_type: j.job_type || null,
        description: stripHtml(j.description)?.slice(0, 6000) ?? null,
        apply_url: j.url,
        source_url: j.url,
        source: "remotive",
        posted_at: j.publication_date,
        raw: { id: j.id, category: j.category },
      }),
    );
  },
};
