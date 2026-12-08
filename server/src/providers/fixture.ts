import { RawJob } from "../types.js";
import type { JobProvider } from "./index.js";

/**
 * Offline fixture provider for tests and demos (JOB_BUNNY_FIXTURE=1 or sandboxed networks).
 * The URLs point at a local verification server when JOB_BUNNY_FIXTURE_BASE is set,
 * otherwise at example.com. These are clearly-labelled sample records, never shown as real.
 */
export function fixtureProvider(base = process.env.JOB_BUNNY_FIXTURE_BASE ?? "https://example.com/jobs"): JobProvider {
  const mk = (i: number, partial: Partial<RawJob>) =>
    RawJob.parse({
      title: "Sample Role",
      company: `SampleCo ${i}`,
      location: "Remote (US)",
      work_mode: "remote",
      description:
        "SAMPLE LISTING for offline testing. Build AI agent systems with the Claude API, TypeScript and Python. Requirements: 2+ years software engineering, LLM tooling, SQL.",
      requirements: ["2+ years software engineering", "LLM tooling", "SQL"],
      apply_url: `${base}/${i}`,
      source_url: `${base}/${i}`,
      source: "fixture",
      ...partial,
    });
  const jobs: RawJob[] = [
    mk(1, { title: "Forward Deployed Engineer (Sample)", salary_min: 150000, salary_max: 190000, salary_currency: "USD" }),
    mk(2, { title: "AI Engineer, Agents (Sample)", location: "Austin, TX", work_mode: "hybrid" }),
    mk(3, { title: "Solutions Engineer, LLM Platform (Sample)" }),
    mk(4, { title: "Machine Learning Engineer (Sample)", salary_text: "$140k–$170k" }),
    mk(5, { title: "SAP S/4HANA Consultant (Sample)", work_mode: "onsite", location: "Dallas, TX" }),
    mk(6, { title: "Full-Stack Engineer, Next.js (Sample)" }),
    mk(7, { title: "Data Engineer, Azure (Sample)" }),
    mk(8, { title: "Senior Accountant (Sample — irrelevant)", description: "Prepare financial statements. CPA required." }),
    mk(9, { title: "AI Engineer, Agents (Sample)", company: "SampleCo 2", location: "Austin, TX", work_mode: "hybrid" }), // duplicate of #2 → deduped
    mk(10, { title: "Developer Advocate, AI (Sample)" }),
    mk(11, { title: "Dead Link Role (Sample)", apply_url: `${base}/dead`, source_url: `${base}/dead` }),
  ];
  return {
    name: "fixture",
    available: () => true,
    async search({ query, limit }) {
      const q = query.toLowerCase();
      const filtered = jobs.filter((j) => !q || q.split(/\s+/).some((w) => w.length > 2 && `${j.title} ${j.description}`.toLowerCase().includes(w)));
      return (filtered.length ? filtered : jobs).slice(0, limit * 2);
    },
  };
}
