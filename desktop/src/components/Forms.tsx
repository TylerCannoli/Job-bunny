import { useEffect, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import type { Health, Schedule } from "../lib/types";

const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => (
  <label className="block">
    <div className="text-xs font-semibold text-slate-300">{label}</div>
    {hint && <div className="text-[11px] text-slate-500">{hint}</div>}
    <div className="mt-1">{children}</div>
  </label>
);
const inp = "w-full rounded-lg bg-graphite-800 px-3 py-1.5 text-sm text-slate-100 ring-1 ring-graphite-600 outline-none focus:ring-bunny-cyan/60";
const card = "rounded-xl bg-graphite-900 p-4 ring-1 ring-graphite-800";
const list = (s: string) => s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);

/**
 * A textarea/input for a string list. It keeps the raw text while typing (so commas and
 * newlines aren't eaten mid-keystroke) and commits the parsed list on every change.
 */
function ListInput({ value, onChange, rows, sep = "\n" }: { value: string[]; onChange: (v: string[]) => void; rows?: number; sep?: string }) {
  const [raw, setRaw] = useState(value.join(sep));
  const set = (t: string) => {
    setRaw(t);
    onChange(list(t));
  };
  return rows ? <textarea className={inp} rows={rows} value={raw} onChange={(e) => set(e.target.value)} /> : <input className={inp} value={raw} onChange={(e) => set(e.target.value)} />;
}

function useSaver(save: () => Promise<unknown>) {
  const [status, setStatus] = useState<"idle" | "saved" | string>("idle");
  const run = async () => {
    try {
      await save();
      setStatus("saved");
      setTimeout(() => setStatus("idle"), 1500);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e));
    }
  };
  return { run, status };
}

export function PreferencesForm() {
  const [p, setP] = useState<any>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    api.preferences().then(setP).catch((e) => setErr(String(e.message ?? e)));
  }, []);
  const saver = useSaver(() => api.savePreferences(p));
  if (!p) return <p className="text-slate-400">{err || "Loading…"}</p>;
  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-xl font-bold">Job preferences</h1>
      <p className="text-sm text-slate-400">Opus uses these to plan searches and score matches.</p>
      <Field label="Target roles" hint="One per line or comma-separated">
        <ListInput rows={3} value={p.target_roles} onChange={(v) => setP({ ...p, target_roles: v })} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Keywords">
          <ListInput rows={3} value={p.keywords} onChange={(v) => setP({ ...p, keywords: v })} />
        </Field>
        <Field label="Exclude keywords" hint="Listings containing these are dropped">
          <ListInput rows={3} value={p.excluded_keywords} onChange={(v) => setP({ ...p, excluded_keywords: v })} />
        </Field>
        <Field label="Locations">
          <ListInput rows={2} value={p.locations} onChange={(v) => setP({ ...p, locations: v })} />
        </Field>
        <Field label="Remote preference">
          <select className={inp} value={p.remote_preference} onChange={(e) => setP({ ...p, remote_preference: e.target.value })}>
            <option value="any">Any</option>
            <option value="remote">Remote only</option>
            <option value="hybrid">Hybrid</option>
            <option value="onsite">On-site</option>
          </select>
        </Field>
        <Field label="Minimum salary (USD)">
          <input className={inp} type="number" min={0} value={p.min_salary ?? ""} onChange={(e) => setP({ ...p, min_salary: e.target.value ? Math.round(Number(e.target.value)) : null })} />
        </Field>
        <Field label="Seniority" hint="e.g. entry, mid, senior">
          <ListInput sep=", " value={p.seniority} onChange={(v) => setP({ ...p, seniority: v })} />
        </Field>
        <Field label="Employment types">
          <ListInput sep=", " value={p.employment_types} onChange={(v) => setP({ ...p, employment_types: v })} />
        </Field>
      </div>
      <Field label="Notes for Bunny" hint="Anything else that should influence matching">
        <textarea className={inp} rows={2} value={p.notes ?? ""} onChange={(e) => setP({ ...p, notes: e.target.value || null })} />
      </Field>
      <SaveButton saver={saver} label="Save preferences" />
    </div>
  );
}

function SaveButton({ saver, label }: { saver: ReturnType<typeof useSaver>; label: string }) {
  return (
    <div className="flex items-center gap-3">
      <button onClick={saver.run} className="rounded-lg bg-bunny-cyan px-4 py-2 text-sm font-semibold text-graphite-950">
        {saver.status === "saved" ? "Saved ✓" : label}
      </button>
      {saver.status !== "idle" && saver.status !== "saved" && <span className="text-sm text-red-300">{saver.status}</span>}
    </div>
  );
}

export function ProfileForm() {
  const [p, setP] = useState<any>(null);
  const [err, setErr] = useState("");
  const [links, setLinks] = useState("{}");
  useEffect(() => {
    api
      .profile()
      .then((v) => {
        setP(v);
        setLinks(JSON.stringify(v.links));
      })
      .catch((e) => setErr(String(e.message ?? e)));
  }, []);
  const saver = useSaver(() => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(links || "{}");
    } catch {
      throw new Error("Links must be valid JSON, e.g. {\"linkedin\": \"https://…\"}");
    }
    return api.saveProfile({ ...p, links: parsed });
  });
  if (!p) return <p className="text-slate-400">{err || "Loading…"}</p>;
  const text = (k: string) => ({ className: inp, value: p[k] ?? "", onChange: (e: { target: { value: string } }) => setP({ ...p, [k]: e.target.value || null }) });
  const row = (key: "work_history" | "education", i: number, k: string, v: unknown) => {
    const w = [...p[key]];
    w[i] = { ...w[i], [k]: v };
    setP({ ...p, [key]: w });
  };
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-xl font-bold">Your profile</h1>
      <p className="text-sm text-slate-400">
        The only source of truth for application drafts. Stored locally in SQLite; sent only to the Anthropic API when you run a search or ask for a draft.
      </p>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Full name"><input {...text("full_name")} /></Field>
        <Field label="Headline" hint="e.g. Information Systems senior · AI engineering"><input {...text("headline")} /></Field>
        <Field label="Email"><input {...text("email")} /></Field>
        <Field label="Phone"><input {...text("phone")} /></Field>
        <Field label="Location"><input {...text("location")} /></Field>
        <Field label="Work authorization (optional, voluntary)"><input {...text("work_authorization")} /></Field>
      </div>
      <Field label="Summary"><textarea rows={3} {...text("summary")} /></Field>
      <Field label="Résumé (paste plain text)" hint="Bunny grounds drafts in this text plus the structured fields below">
        <textarea rows={10} {...text("resume_text")} className={`${inp} font-mono text-xs`} />
      </Field>
      <Field label="Skills" hint="comma-separated">
        <ListInput rows={2} sep=", " value={p.skills} onChange={(v) => setP({ ...p, skills: v })} />
      </Field>
      <Field label="Certifications">
        <ListInput sep=", " value={p.certifications} onChange={(v) => setP({ ...p, certifications: v })} />
      </Field>
      <div>
        <div className="text-xs font-semibold text-slate-300 mb-1">Work history</div>
        {p.work_history.map((w: any, i: number) => (
          <div key={i} className="mb-2 grid grid-cols-12 gap-2 rounded-lg bg-graphite-900 p-2">
            <input className={`${inp} col-span-3`} placeholder="Company" value={w.company} onChange={(e) => row("work_history", i, "company", e.target.value)} />
            <input className={`${inp} col-span-3`} placeholder="Title" value={w.title} onChange={(e) => row("work_history", i, "title", e.target.value)} />
            <input className={`${inp} col-span-2`} placeholder="Start" value={w.start ?? ""} onChange={(e) => row("work_history", i, "start", e.target.value || null)} />
            <input className={`${inp} col-span-2`} placeholder="End" value={w.end ?? ""} onChange={(e) => row("work_history", i, "end", e.target.value || null)} />
            <button onClick={() => setP({ ...p, work_history: p.work_history.filter((_: unknown, k: number) => k !== i) })} className="col-span-2 text-xs text-slate-400 hover:text-red-300">
              remove
            </button>
            <textarea className={`${inp} col-span-12`} rows={2} placeholder="Highlights, one per line" value={w.highlights.join("\n")} onChange={(e) => row("work_history", i, "highlights", e.target.value.split("\n"))} />
          </div>
        ))}
        <button onClick={() => setP({ ...p, work_history: [...p.work_history, { company: "", title: "", start: null, end: null, highlights: [] }] })} className="text-xs text-bunny-cyan">
          + add role
        </button>
      </div>
      <div>
        <div className="text-xs font-semibold text-slate-300 mb-1">Education</div>
        {p.education.map((w: any, i: number) => (
          <div key={i} className="mb-2 grid grid-cols-12 gap-2 rounded-lg bg-graphite-900 p-2">
            <input className={`${inp} col-span-4`} placeholder="School" value={w.school} onChange={(e) => row("education", i, "school", e.target.value)} />
            <input className={`${inp} col-span-3`} placeholder="Degree" value={w.degree ?? ""} onChange={(e) => row("education", i, "degree", e.target.value || null)} />
            <input className={`${inp} col-span-2`} placeholder="Field" value={w.field ?? ""} onChange={(e) => row("education", i, "field", e.target.value || null)} />
            <input className={`${inp} col-span-2`} placeholder="Grad" value={w.graduation ?? ""} onChange={(e) => row("education", i, "graduation", e.target.value || null)} />
            <button onClick={() => setP({ ...p, education: p.education.filter((_: unknown, k: number) => k !== i) })} className="col-span-1 text-xs text-slate-400 hover:text-red-300" aria-label="Remove education">
              ×
            </button>
          </div>
        ))}
        <button onClick={() => setP({ ...p, education: [...p.education, { school: "", degree: null, field: null, graduation: null }] })} className="text-xs text-bunny-cyan">
          + add education
        </button>
      </div>
      <Field label="Links" hint='JSON object, e.g. {"linkedin": "https://…"}'>
        <input className={`${inp} font-mono text-xs`} value={links} onChange={(e) => setLinks(e.target.value)} />
      </Field>
      <SaveButton saver={saver} label="Save profile" />
    </div>
  );
}

export function SettingsPanel({ health, onChange }: { health: Health | null; onChange: () => void }) {
  const [sch, setSch] = useState<Schedule | null>(null);
  const [msg, setMsg] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reduced, setReduced] = useState(localStorage.getItem("jb.reducedMotion") === "1");
  useEffect(() => {
    api.schedule().then(setSch).catch(() => void 0);
  }, []);
  const update = async (enabled: boolean, cron?: string) => {
    try {
      setSch(await api.setSchedule(enabled, cron));
      setMsg("");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
  };
  const exportData = async () => {
    const d = await api.exportData();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }));
    a.download = `job-bunny-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const del = async () => {
    await api.deleteData();
    setConfirmDelete(false);
    setMsg("All Job Bunny data deleted.");
    onChange();
  };
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-xl font-bold">Settings &amp; integrations</h1>
      {msg && <p className="text-sm text-amber-200" role="status">{msg}</p>}
      <section className={card}>
        <h2 className="font-semibold">Daily search</h2>
        <p className="text-xs text-slate-400">Runs in the Job Bunny background server, so it works with the widget closed as long as the server process is running.</p>
        {sch && (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={!!sch.enabled} onChange={(e) => update(e.target.checked)} /> Enabled
            </label>
            <label className="flex items-center gap-2 text-slate-400">
              Cron
              <input defaultValue={sch.cron} onBlur={(e) => e.target.value !== sch.cron && update(!!sch.enabled, e.target.value)} className="w-32 rounded bg-graphite-800 px-2 py-1 font-mono text-xs text-slate-100 ring-1 ring-graphite-600" />
            </label>
            <span className="text-xs text-slate-500">
              {sch.enabled && sch.next_run_at ? `next: ${new Date(sch.next_run_at).toLocaleString()}` : ""}
              {sch.last_run_at ? ` · last: ${new Date(sch.last_run_at).toLocaleString()}` : ""}
            </span>
          </div>
        )}
      </section>
      <section className={card}>
        <h2 className="font-semibold">AI configuration</h2>
        {health ? (
          <dl className="mt-2 grid grid-cols-[10rem_1fr] gap-y-1 text-sm">
            <dt className="text-slate-400">Provider</dt>
            <dd>
              {health.ai.provider}
              {!health.ai.hasApiKey && <span className="text-amber-300"> — set ANTHROPIC_API_KEY in server/.env for real results</span>}
            </dd>
            <dt className="text-slate-400">Orchestrator</dt>
            <dd className="font-mono text-xs">{health.ai.orchestrator}</dd>
            <dt className="text-slate-400">Workers</dt>
            <dd className="font-mono text-xs">{health.ai.worker} × up to {health.budgets.maxWorkers}</dd>
            <dt className="text-slate-400">Per-run budget</dt>
            <dd>
              ${health.budgets.maxUsdPerRun} · {health.budgets.maxTokensPerRun.toLocaleString()} tokens · {health.budgets.maxRunSeconds}s
            </dd>
            <dt className="text-slate-400">Job sources</dt>
            <dd>{health.providers.join(", ") || "none configured"}</dd>
            <dt className="text-slate-400">Timezone</dt>
            <dd>{health.timezone}</dd>
          </dl>
        ) : (
          <p className="text-sm text-red-300">Server offline.</p>
        )}
      </section>
      <section className={card}>
        <h2 className="font-semibold">Claude / MCP integration</h2>
        <p className="mt-1 text-sm text-slate-300">Job Bunny exposes its tools over MCP so any Claude client can use them. Add to Claude Desktop / Claude Code:</p>
        <pre className="mt-2 rounded-lg bg-graphite-950 p-3 text-[11px] text-slate-300 overflow-x-auto">{`{"mcpServers":{"job-bunny":{"command":"npm","args":["run","mcp","--silent"],"cwd":"<path-to-job-bunny>"}}}`}</pre>
        <p className="mt-2 text-xs text-slate-400">
          Claude Duet: no public API for sending it messages was found, so two-way messaging is <b>not</b> supported. See docs/DUET.md for what was checked and the optional connector path.
        </p>
      </section>
      <section className={card}>
        <h2 className="font-semibold">Mascot</h2>
        <label className="mt-2 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={reduced}
            onChange={(e) => {
              setReduced(e.target.checked);
              localStorage.setItem("jb.reducedMotion", e.target.checked ? "1" : "0");
            }}
          />
          Reduce motion (also follows your OS setting)
        </label>
      </section>
      <section className={card}>
        <h2 className="font-semibold">Your data</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button onClick={exportData} className="rounded-lg bg-graphite-800 px-3 py-1.5 text-sm ring-1 ring-graphite-600">
            Export everything (JSON)
          </button>
          {confirmDelete ? (
            <>
              <span className="text-sm text-red-200">Delete profile, jobs, drafts and history? This can't be undone.</span>
              <button onClick={del} className="rounded-lg bg-red-500/30 px-3 py-1.5 text-sm text-red-100 ring-1 ring-red-500/60">Yes, delete</button>
              <button onClick={() => setConfirmDelete(false)} className="rounded-lg bg-graphite-800 px-3 py-1.5 text-sm ring-1 ring-graphite-600">Keep</button>
            </>
          ) : (
            <button onClick={() => setConfirmDelete(true)} className="rounded-lg bg-red-500/20 px-3 py-1.5 text-sm text-red-200 ring-1 ring-red-500/40">
              Delete all data
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
