import { RawJob } from "../types.js";
import { fetchJson, inferWorkMode, matchesQuery, stripHtml, type JobProvider } from "./index.js";

interface ArbeitnowJob {
  slug: string; company_name: string; title: string; description: string; remote: boolean; url: string;
  tags: string[]; job_types: string[]; location: string; created_at: number;
}

/** Arbeitnow public job board API — https://www.arbeitnow.com/api/job-board-api (no key). */
export const arbeitnow: JobProvider = {
  name: "arbeitnow",
  available: () => true,
  async search({ query, limit, remoteOnly, signal }) {
    const out: RawJob[] = [];
    for (let page = 1; page <= 3 && out.length < limit * 2; page++) {
      const data = await fetchJson<{ data: ArbeitnowJob[] }>(`https://www.arbeitnow.com/api/job-board-api?page=${page}`, { signal });
      for (const j of data.data ?? []) {
        if (remoteOnly && !j.remote) continue;
        if (!matchesQuery(`${j.title} ${j.tags.join(" ")} ${j.description.slice(0, 2000)}`, query)) continue;
        out.push(
          RawJob.parse({
            title: j.title,
            company: j.company_name,
            location: j.location || null,
            work_mode: j.remote ? "remote" : inferWorkMode(j.location, j.description),
            employment_type: j.job_types?.[0] ?? null,
            description: stripHtml(j.description)?.slice(0, 6000) ?? null,
            apply_url: j.url,
            source_url: j.url,
            source: "arbeitnow",
            posted_at: new Date(j.created_at * 1000).toISOString(),
            raw: { slug: j.slug, tags: j.tags },
          }),
        );
      }
      if (!data.data?.length) break;
    }
    return out;
  },
};
