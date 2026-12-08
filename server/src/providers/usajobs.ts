import { RawJob } from "../types.js";
import { config } from "../config.js";
import { fetchJson, inferWorkMode, type JobProvider } from "./index.js";

/** USAJOBS API — requires a free API key (https://developer.usajobs.gov/) sent with the registered email. */
export const usajobs: JobProvider = {
  name: "usajobs",
  available: () => !!(config.usajobsApiKey && config.usajobsEmail),
  async search({ query, location, remoteOnly, limit, signal }) {
    const params = new URLSearchParams({ Keyword: query, ResultsPerPage: String(Math.min(limit * 2, 50)) });
    if (location) params.set("LocationName", location);
    if (remoteOnly) params.set("RemoteIndicator", "True");
    const data = await fetchJson<any>(`https://data.usajobs.gov/api/search?${params}`, {
      signal,
      headers: { Host: "data.usajobs.gov", "Authorization-Key": config.usajobsApiKey!, "User-Agent": config.usajobsEmail! },
    });
    const items: any[] = data?.SearchResult?.SearchResultItems ?? [];
    return items.map((it) => {
      const d = it.MatchedObjectDescriptor;
      const pay = d.PositionRemuneration?.[0];
      const loc = d.PositionLocationDisplay as string;
      return RawJob.parse({
        title: d.PositionTitle,
        company: d.OrganizationName ?? d.DepartmentName ?? "U.S. Government",
        location: loc,
        work_mode: d.UserArea?.Details?.RemoteIndicator ? "remote" : inferWorkMode(loc),
        salary_min: pay ? Math.round(Number(pay.MinimumRange)) : null,
        salary_max: pay ? Math.round(Number(pay.MaximumRange)) : null,
        salary_currency: pay ? "USD" : null,
        salary_text: pay ? `${pay.MinimumRange}-${pay.MaximumRange} ${pay.RateIntervalCode}` : null,
        employment_type: d.PositionSchedule?.[0]?.Name ?? null,
        description: [d.UserArea?.Details?.JobSummary, d.QualificationSummary].filter(Boolean).join("\n\n").slice(0, 6000) || null,
        requirements: d.UserArea?.Details?.Requirements ? [String(d.UserArea.Details.Requirements)] : [],
        apply_url: d.ApplyURI?.[0] ?? d.PositionURI,
        source_url: d.PositionURI,
        source: "usajobs",
        posted_at: d.PublicationStartDate,
        raw: { id: d.PositionID },
      });
    });
  },
};
