import { RawJob } from "../types.js";
import { fetchJson, inferWorkMode, matchesQuery, stripHtml, type JobProvider } from "./index.js";

/**
 * Employer career pages via public ATS board APIs. These are the JSON feeds the
 * companies themselves publish for their career sites — the best possible link quality.
 *   greenhouse:<board>  -> https://boards-api.greenhouse.io/v1/boards/<board>/jobs?content=true
 *   lever:<company>     -> https://api.lever.co/v0/postings/<company>?mode=json
 *   ashby:<org>         -> https://api.ashbyhq.com/posting-api/job-board/<org>
 */
export function boardProviders(specs: string[]): JobProvider[] {
  return specs
    .map((spec) => {
      const [kind, slug] = spec.split(":");
      if (!kind || !slug) return null;
      if (kind === "greenhouse") return greenhouse(slug);
      if (kind === "lever") return lever(slug);
      if (kind === "ashby") return ashby(slug);
      return null;
    })
    .filter((p): p is JobProvider => !!p);
}

function greenhouse(board: string): JobProvider {
  return {
    name: `greenhouse:${board}`,
    available: () => true,
    async search({ query, limit, signal }) {
      const data = await fetchJson<any>(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`, { signal });
      const out: RawJob[] = [];
      for (const j of data.jobs ?? []) {
        // Greenhouse returns HTML-escaped HTML; unescape once, then strip.
        const desc = stripHtml(stripHtml(j.content) ?? "") ?? "";
        if (!matchesQuery(`${j.title} ${desc.slice(0, 3000)}`, query)) continue;
        out.push(
          RawJob.parse({
            title: j.title,
            company: j.company_name ?? board,
            location: j.location?.name ?? null,
            work_mode: inferWorkMode(j.location?.name, j.title, desc.slice(0, 1500)),
            description: desc.slice(0, 6000) || null,
            apply_url: j.absolute_url,
            source_url: j.absolute_url,
            source: `greenhouse:${board}`,
            posted_at: j.updated_at ?? null,
            raw: { id: j.id, departments: j.departments?.map((d: any) => d.name) },
          }),
        );
        if (out.length >= limit * 2) break;
      }
      return out;
    },
  };
}

function lever(company: string): JobProvider {
  return {
    name: `lever:${company}`,
    available: () => true,
    async search({ query, limit, signal }) {
      const data = await fetchJson<any[]>(`https://api.lever.co/v0/postings/${company}?mode=json`, { signal });
      const out: RawJob[] = [];
      for (const j of data ?? []) {
        const desc = j.descriptionPlain ?? stripHtml(j.description) ?? "";
        if (!matchesQuery(`${j.text} ${desc.slice(0, 3000)}`, query)) continue;
        out.push(
          RawJob.parse({
            title: j.text,
            company,
            location: j.categories?.location ?? null,
            work_mode:
              j.workplaceType === "remote" ? "remote" : j.workplaceType === "hybrid" ? "hybrid" : inferWorkMode(j.categories?.location, desc.slice(0, 1500)),
            employment_type: j.categories?.commitment ?? null,
            description: desc.slice(0, 6000) || null,
            requirements: (j.lists ?? [])
              .filter((l: any) => /requirement|qualification/i.test(l.text))
              .flatMap((l: any) => (stripHtml(l.content) ?? "").split("\n").filter(Boolean)),
            apply_url: j.applyUrl ?? j.hostedUrl,
            source_url: j.hostedUrl,
            source: `lever:${company}`,
            posted_at: j.createdAt ? new Date(j.createdAt).toISOString() : null,
            raw: { id: j.id, team: j.categories?.team },
          }),
        );
        if (out.length >= limit * 2) break;
      }
      return out;
    },
  };
}

function ashby(org: string): JobProvider {
  return {
    name: `ashby:${org}`,
    available: () => true,
    async search({ query, limit, signal }) {
      const data = await fetchJson<any>(`https://api.ashbyhq.com/posting-api/job-board/${org}?includeCompensation=true`, { signal });
      const out: RawJob[] = [];
      for (const j of data.jobs ?? []) {
        const desc = j.descriptionPlain ?? stripHtml(j.descriptionHtml) ?? "";
        if (!matchesQuery(`${j.title} ${desc.slice(0, 3000)}`, query)) continue;
        out.push(
          RawJob.parse({
            title: j.title,
            company: org,
            location: j.location ?? null,
            work_mode: j.isRemote ? "remote" : j.workplaceType === "Hybrid" ? "hybrid" : inferWorkMode(j.location, desc.slice(0, 1500)),
            salary_text: j.compensation?.compensationTierSummary ?? null,
            employment_type: j.employmentType ?? null,
            description: desc.slice(0, 6000) || null,
            apply_url: j.applyUrl ?? j.jobUrl,
            source_url: j.jobUrl,
            source: `ashby:${org}`,
            posted_at: j.publishedAt ?? null,
            raw: { id: j.id, department: j.department, team: j.team },
          }),
        );
        if (out.length >= limit * 2) break;
      }
      return out;
    },
  };
}
