import { RawJob } from "../types.js";
import { config } from "../config.js";
import { fetchJson, inferWorkMode, type JobProvider } from "./index.js";

/** Adzuna aggregator — optional; requires free app id/key (https://developer.adzuna.com/). */
export const adzuna: JobProvider = {
  name: "adzuna",
  available: () => !!(config.adzuna.appId && config.adzuna.appKey),
  async search({ query, location, limit, signal }) {
    const p = new URLSearchParams({
      app_id: config.adzuna.appId!,
      app_key: config.adzuna.appKey!,
      results_per_page: String(Math.min(limit * 2, 50)),
      what: query,
      "content-type": "application/json",
    });
    if (location) p.set("where", location);
    const data = await fetchJson<any>(`https://api.adzuna.com/v1/api/jobs/us/search/1?${p}`, { signal });
    return (data.results ?? []).map((r: any) =>
      RawJob.parse({
        title: r.title,
        company: r.company?.display_name ?? "Unknown",
        location: r.location?.display_name ?? null,
        work_mode: inferWorkMode(r.title, r.description, r.location?.display_name),
        salary_min: r.salary_min ? Math.round(r.salary_min) : null,
        salary_max: r.salary_max ? Math.round(r.salary_max) : null,
        salary_currency: r.salary_min ? "USD" : null,
        employment_type: r.contract_time ?? null,
        description: r.description ?? null,
        apply_url: r.redirect_url,
        source_url: r.redirect_url,
        source: "adzuna",
        posted_at: r.created,
        raw: { id: r.id },
      }),
    );
  },
};
