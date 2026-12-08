import { useCallback, useEffect, useState } from "react";
import { api, fmtSalary, isTauri, subscribe, timeAgo } from "../lib/api";
import type { Activity, Draft, Health, Job, Session } from "../lib/types";
import { Bunny } from "./Bunny";
import { Chat } from "./Chat";
import { ProfileForm, PreferencesForm, SettingsPanel } from "./Forms";

type Tab = "jobs" | "saved" | "drafts" | "applied" | "dismissed" | "history" | "preferences" | "profile" | "activity" | "settings" | "chat";
const TABS: { id: Tab; label: string }[] = [
  { id: "jobs", label: "New jobs" },
  { id: "saved", label: "Saved" },
  { id: "drafts", label: "Application drafts" },
  { id: "applied", label: "Applied" },
  { id: "dismissed", label: "Dismissed / rejected" },
  { id: "history", label: "Search history" },
  { id: "activity", label: "AI activity" },
  { id: "preferences", label: "Preferences" },
  { id: "profile", label: "Profile" },
  { id: "chat", label: "Chat" },
  { id: "settings", label: "Settings & integrations" },
];
const go = (route: string) => (window.location.hash = `#/dashboard/${route}`);

/** The hash is the single source of truth: #/dashboard/<tab>[?sort=…] or #/dashboard/job/<id>. */
export function Dashboard({ route }: { route: string }) {
  const [path, qs] = route.split("?");
  const seg = path.split("/");
  const jobId = seg[0] === "job" && seg[1] ? seg[1] : null;
  const tab = (TABS.some((t) => t.id === seg[0]) ? seg[0] : "jobs") as Tab;
  const sort = new URLSearchParams(qs).get("sort") ?? "score";

  const [health, setHealth] = useState<Health | null>(null);
  const [running, setRunning] = useState<Session | null>(null);
  const [progress, setProgress] = useState("");
  const [notice, setNotice] = useState("");
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
    api.sessions().then((s) => setRunning(s.find((x) => x.status === "running") ?? null)).catch(() => void 0);
  }, [tick]);

  useEffect(() => {
    return subscribe({
      search_progress: (e) => {
        setProgress(`${e.stage}${e.detail ? ` — ${e.detail}` : ""}`);
        if (e.stage === "planning") refresh();
      },
      search_finished: (s) => {
        setProgress("");
        setNotice(
          s.status === "completed" ? `Search finished: ${s.jobs_verified ?? 0} new verified job(s) saved.`
          : s.status === "cancelled" ? "Search cancelled."
          : `Search failed: ${s.error ?? "unknown error"}`,
        );
        refresh();
      },
    });
  }, [refresh]);

  // Tauri: the dashboard window receives navigation from the widget window.
  useEffect(() => {
    if (!isTauri()) return;
    let un: (() => void) | undefined;
    let dead = false;
    import("@tauri-apps/api/event")
      .then(({ listen }) => listen<string>("navigate", (e) => go(e.payload)))
      .then((u) => (dead ? u() : (un = u)))
      .catch(() => void 0);
    return () => {
      dead = true;
      un?.();
    };
  }, []);

  const startSearch = async () => {
    setNotice("");
    try {
      await api.search(null, 10);
      setProgress("starting…");
      refresh();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  };

  const back = () => (window.history.length > 1 ? window.history.back() : go("jobs"));

  return (
    <div className="flex h-screen bg-graphite-950 text-slate-100">
      <aside className="w-60 shrink-0 border-r border-graphite-800 p-4 flex flex-col gap-3 overflow-y-auto">
        <div className="flex items-center gap-2">
          <Bunny state={running ? "searching" : "idle"} size={44} />
          <div>
            <div className="font-bold tracking-wide">Job Bunny</div>
            <div className="text-[11px] text-slate-400">
              {health ? (health.ai.hasApiKey ? `${health.ai.orchestrator} + ${health.ai.worker}` : "mock AI (no API key)") : "server offline"}
            </div>
          </div>
        </div>
        <button onClick={startSearch} disabled={!!running || !health} className="mt-1 rounded-xl bg-bunny-cyan px-3 py-2 text-sm font-semibold text-graphite-950 shadow-glow disabled:opacity-40">
          {running ? "Searching…" : "Find 10 Jobs"}
        </button>
        {running && (
          <div className="rounded-lg bg-graphite-900 p-2 text-[11px] text-slate-300">
            <div className="truncate">{progress || "running…"}</div>
            <button onClick={() => api.cancel(running.id).catch(() => void 0)} className="mt-1 text-red-300 hover:text-red-200">
              Cancel
            </button>
          </div>
        )}
        <nav className="mt-2 flex flex-col gap-0.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => go(t.id)}
              aria-current={tab === t.id && !jobId ? "page" : undefined}
              className={`rounded-lg px-3 py-1.5 text-left text-sm ${tab === t.id && !jobId ? "bg-graphite-800 text-white" : "text-slate-400 hover:text-white hover:bg-graphite-900"}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <div className="mt-auto text-[10px] text-slate-500">Sources: {health?.providers.join(", ") || "—"}</div>
      </aside>
      <main className="flex-1 overflow-y-auto p-6">
        {notice && (
          <div className="mb-4 flex items-center justify-between rounded-lg bg-graphite-800 px-3 py-2 text-sm text-slate-200 ring-1 ring-graphite-600" role="status">
            {notice}
            <button onClick={() => setNotice("")} className="text-slate-400 hover:text-white" aria-label="Dismiss">
              ×
            </button>
          </div>
        )}
        {jobId ? <JobDetail key={jobId} id={jobId} onBack={back} />
        : tab === "jobs" ? <JobList key={`new${tick}${sort}`} title="New jobs" status="new" sort={sort} />
        : tab === "saved" ? <JobList key={`saved${tick}`} title="Saved" status="saved" />
        : tab === "applied" ? <JobList key={`applied${tick}`} title="Applied" status="applied" />
        : tab === "dismissed" ? <JobList key={`dis${tick}`} title="Dismissed / rejected" status="dismissed,rejected" />
        : tab === "drafts" ? <DraftsList />
        : tab === "history" ? <History key={`h${tick}`} />
        : tab === "activity" ? <ActivityLog />
        : tab === "preferences" ? <PreferencesForm />
        : tab === "profile" ? <ProfileForm />
        : tab === "chat" ? (
          <div className="h-[70vh] max-w-2xl">
            <Chat embedded />
          </div>
        ) : <SettingsPanel health={health} onChange={refresh} />}
      </main>
    </div>
  );
}

// ------------------------------------------------------------------ jobs
function ScoreBadge({ score }: { score: number | null }) {
  if (score == null) return <span className="text-[11px] text-slate-500">unscored</span>;
  const c = score >= 80 ? "bg-emerald-500/20 text-emerald-300" : score >= 60 ? "bg-bunny-cyan/20 text-bunny-cyan" : "bg-slate-500/20 text-slate-300";
  return (
    <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${c}`} title="Match score (0–100)">
      {Math.round(score)}
    </span>
  );
}
function Verify({ j }: { j: Job }) {
  return j.verification_status === "verified" ? (
    <span className="text-[11px] text-emerald-400" title={`Checked ${timeAgo(j.verified_at)}`}>✓ link verified</span>
  ) : j.verification_status === "dead" ? (
    <span className="text-[11px] text-red-400">✗ link dead</span>
  ) : (
    <span className="text-[11px] text-amber-400">? unverified</span>
  );
}
const btn = "rounded-lg bg-graphite-800 px-2 py-1 text-[12px] ring-1 ring-graphite-600 hover:ring-graphite-500";

function JobList({ title, status, sort = "score" }: { title: string; status: string; sort?: string }) {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [err, setErr] = useState("");
  const [s, setS] = useState(sort);
  useEffect(() => {
    api.jobs(status, s).then(setJobs).catch((e) => {
      setJobs([]);
      setErr(String(e.message ?? e));
    });
  }, [status, s]);
  const act = async (id: string, st: string) => {
    try {
      await api.setStatus(id, st);
      setJobs((j) => j?.filter((x) => x.id !== id) ?? null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };
  if (!jobs) return <p className="text-slate-400">Loading…</p>;
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">
          {title} <span className="text-slate-500 text-base">({jobs.length})</span>
        </h1>
        <select value={s} onChange={(e) => setS(e.target.value)} aria-label="Sort jobs" className="rounded-lg bg-graphite-800 px-2 py-1 text-sm ring-1 ring-graphite-600">
          <option value="score">Best match</option>
          <option value="salary">Highest salary</option>
          <option value="recent">Most recent</option>
        </select>
      </div>
      {err && <p className="mb-3 text-sm text-red-300">{err}</p>}
      {jobs.length === 0 && !err && <p className="text-slate-400">Nothing here yet.{status === "new" && " Hit “Find 10 Jobs” or ask Bunny."}</p>}
      <ul className="space-y-2">
        {jobs.map((j, i) => (
          <li key={j.id} className="rounded-xl bg-graphite-900 p-4 ring-1 ring-graphite-800 hover:ring-graphite-600">
            <div className="flex items-start gap-3">
              <div className="text-slate-500 text-sm w-6 pt-0.5">#{i + 1}</div>
              <div className="flex-1 min-w-0">
                <button onClick={() => go(`job/${j.id}`)} className="text-left font-semibold hover:text-bunny-cyan truncate block max-w-full">
                  {j.title}
                </button>
                <div className="text-sm text-slate-300">
                  {j.company} · {j.location ?? "—"} · <span className="capitalize">{j.work_mode}</span>
                  {j.employment_type ? ` · ${j.employment_type}` : ""}
                </div>
                <div className="mt-1 text-sm text-slate-400">
                  {fmtSalary(j)} · via {j.source} · {timeAgo(j.discovered_at)} · <Verify j={j} />
                </div>
                {j.match_explanation && <p className="mt-2 text-sm text-slate-300 line-clamp-2">{j.match_explanation}</p>}
              </div>
              <div className="flex flex-col items-end gap-2">
                <ScoreBadge score={j.match_score} />
                <div className="flex gap-1">
                  <a href={j.apply_url} target="_blank" rel="noreferrer" className="rounded-lg bg-bunny-cyan/90 px-2 py-1 text-[12px] font-semibold text-graphite-950">
                    Apply ↗
                  </a>
                  {j.status !== "saved" && <button onClick={() => act(j.id, "saved")} className={btn}>Save</button>}
                  {j.status !== "applied" && <button onClick={() => act(j.id, "applied")} className={btn}>Applied</button>}
                  {j.status !== "dismissed" && <button onClick={() => act(j.id, "dismissed")} className={`${btn} text-slate-400`}>Dismiss</button>}
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const DRAFT_KINDS = [
  ["cover_letter", "Cover letter"],
  ["summary", "Professional summary"],
  ["why_this_job", "Why do you want this job?"],
  ["about_yourself", "Tell us about yourself"],
  ["experience", "Relevant experience"],
  ["skills", "Skills & qualifications"],
  ["custom", "Custom question…"],
] as const;

function JobDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const [job, setJob] = useState<(Job & { drafts: Draft[] }) | null>(null);
  const [kind, setKind] = useState<string>("cover_letter");
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = useCallback(
    () => api.job(id).then(setJob).catch((e) => setErr(String(e.message ?? e))),
    [id],
  );
  useEffect(() => {
    void load();
  }, [load]);
  if (!job)
    return (
      <div>
        <button onClick={onBack} className="text-sm text-slate-400 hover:text-white">← Back</button>
        <p className="mt-3 text-slate-400">{err || "Loading…"}</p>
      </div>
    );
  const gen = async () => {
    setBusy(true);
    setErr("");
    try {
      await api.createDraft(job.id, kind, kind === "custom" ? question : undefined);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const setStatus = async (s: string) => {
    try {
      await api.setStatus(job.id, s);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };
  const big = "rounded-lg bg-graphite-800 px-3 py-1.5 text-sm ring-1 ring-graphite-600";
  return (
    <div className="max-w-4xl">
      <button onClick={onBack} className="text-sm text-slate-400 hover:text-white">← Back</button>
      <div className="mt-2 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{job.title}</h1>
          <div className="text-slate-300">
            {job.company} · {job.location ?? "—"} · <span className="capitalize">{job.work_mode}</span> · {fmtSalary(job)}
          </div>
          <div className="mt-1 text-sm text-slate-400">
            Status: <span className="capitalize text-slate-200">{job.status}</span> · <Verify j={job} /> · found {timeAgo(job.discovered_at)} via {job.source}
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <ScoreBadge score={job.match_score} />
          <div className="flex gap-1">
            <a href={job.apply_url} target="_blank" rel="noreferrer" className="rounded-lg bg-bunny-cyan px-3 py-1.5 text-sm font-semibold text-graphite-950 whitespace-nowrap">
              Open application ↗
            </a>
            <button onClick={() => setStatus("saved")} className={big}>Save</button>
            <button onClick={() => setStatus("applied")} className={`${big} whitespace-nowrap`}>Mark applied</button>
            <button onClick={() => setStatus("rejected")} className={`${big} text-slate-400`}>Rejected</button>
          </div>
        </div>
      </div>
      {err && <p className="mt-3 text-sm text-red-300">{err}</p>}
      {job.match_explanation && (
        <section className="mt-5 rounded-xl bg-graphite-900 p-4 ring-1 ring-graphite-800">
          <h2 className="text-sm font-semibold text-bunny-cyan">Why Bunny recommended this</h2>
          <p className="mt-1 text-sm text-slate-200">{job.match_explanation}</p>
        </section>
      )}
      {job.requirements.length > 0 && (
        <section className="mt-4">
          <h2 className="text-sm font-semibold text-slate-300">Requirements</h2>
          <ul className="mt-1 list-disc pl-5 text-sm text-slate-300 space-y-0.5">
            {job.requirements.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </section>
      )}
      <section className="mt-4">
        <h2 className="text-sm font-semibold text-slate-300">Description</h2>
        <pre className="mt-1 whitespace-pre-wrap font-sans text-sm text-slate-300 max-h-72 overflow-y-auto rounded-xl bg-graphite-900 p-3">{job.description ?? "No description captured."}</pre>
        <a href={job.source_url} target="_blank" rel="noreferrer" className="text-xs text-slate-500 hover:text-slate-300">
          Original posting ↗
        </a>
      </section>

      <section className="mt-6 rounded-xl bg-graphite-900 p-4 ring-1 ring-graphite-800">
        <h2 className="font-semibold">Application assistance</h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Drafts are grounded only in your Profile. Bunny marks gaps as [NEEDS INFO] instead of inventing. Nothing is ever submitted for you.
        </p>
        <div className="mt-3 flex flex-wrap gap-2 items-center">
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Answer type" className="rounded-lg bg-graphite-800 px-2 py-1.5 text-sm ring-1 ring-graphite-600">
            {DRAFT_KINDS.map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </select>
          {kind === "custom" && (
            <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Paste the application question" className="flex-1 min-w-[240px] rounded-lg bg-graphite-800 px-3 py-1.5 text-sm ring-1 ring-graphite-600" />
          )}
          <button onClick={gen} disabled={busy || (kind === "custom" && !question.trim())} className="rounded-lg bg-bunny-cyan px-3 py-1.5 text-sm font-semibold text-graphite-950 disabled:opacity-40">
            {busy ? "Drafting…" : "Draft answer"}
          </button>
        </div>
        <div className="mt-4 space-y-3">
          {job.drafts.map((d) => (
            <DraftEditor key={d.id} draft={d} onChange={load} />
          ))}
        </div>
      </section>
    </div>
  );
}

function DraftEditor({ draft, onChange }: { draft: Draft; onChange: () => void }) {
  const [content, setContent] = useState(draft.content);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const dirty = content !== draft.content;
  const save = async (approved?: boolean, reusable?: boolean) => {
    setSaving(true);
    try {
      await api.updateDraft(draft.id, { content, approved, save_as_reusable: reusable });
      onChange();
    } finally {
      setSaving(false);
    }
  };
  const copy = async () => {
    await navigator.clipboard.writeText(content).catch(() => void 0);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  const b = "rounded-lg bg-graphite-700 px-2.5 py-1 disabled:opacity-40";
  return (
    <div className="rounded-xl bg-graphite-800/60 p-3 ring-1 ring-graphite-700">
      <div className="flex items-center justify-between text-xs">
        <div className="font-semibold text-slate-200">
          {draft.kind.replace(/_/g, " ")}
          {draft.question ? ` — ${draft.question}` : ""} <span className="font-normal text-slate-500">· {timeAgo(draft.created_at)}</span>
        </div>
        <div className="flex items-center gap-2">
          {draft.approved ? <span className="text-emerald-400">approved</span> : <span className="text-slate-500">draft</span>}
          <button onClick={() => api.deleteDraft(draft.id).then(onChange)} className="text-slate-500 hover:text-red-300">
            delete
          </button>
        </div>
      </div>
      {draft.missing_info.length > 0 && (
        <div className="mt-2 rounded-lg bg-amber-500/10 p-2 text-xs text-amber-200 ring-1 ring-amber-500/30">
          <div className="font-semibold">Bunny needs info from you (won't guess):</div>
          <ul className="list-disc pl-4 mt-1">
            {draft.missing_info.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        aria-label="Draft text"
        rows={Math.min(18, Math.max(5, content.split("\n").length + 2))}
        className="mt-2 w-full rounded-lg bg-graphite-900 p-3 text-sm text-slate-100 ring-1 ring-graphite-700 focus:ring-bunny-cyan/60 outline-none"
      />
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        <button disabled={saving || !dirty} onClick={() => save()} className={b}>Save edits</button>
        <button disabled={saving} onClick={() => save(true)} className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-emerald-200 ring-1 ring-emerald-500/40">Approve</button>
        <button disabled={saving} onClick={() => save(true, true)} className={b}>Approve + reuse for future apps</button>
        <button onClick={copy} className={`${b} ml-auto`}>{copied ? "Copied ✓" : "Copy"}</button>
      </div>
    </div>
  );
}

function DraftsList() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [jobs, setJobs] = useState<Record<string, Job>>({});
  useEffect(() => {
    Promise.all([api.drafts(), api.jobs(undefined, "recent")])
      .then(([d, all]) => {
        setDrafts(d);
        setJobs(Object.fromEntries(all.map((j) => [j.id, j])));
      })
      .catch(() => void 0);
  }, []);
  return (
    <div>
      <h1 className="text-xl font-bold mb-4">
        Application drafts <span className="text-slate-500 text-base">({drafts.length})</span>
      </h1>
      {drafts.length === 0 && <p className="text-slate-400">No drafts yet. Open a job and click “Draft answer”, or tell Bunny “prepare an application for job 1”.</p>}
      <ul className="space-y-2">
        {drafts.map((d) => (
          <li key={d.id} className="rounded-xl bg-graphite-900 p-3 ring-1 ring-graphite-800">
            <button onClick={() => go(`job/${d.job_id}`)} className="font-semibold hover:text-bunny-cyan text-left">
              {jobs[d.job_id] ? `${jobs[d.job_id].title} · ${jobs[d.job_id].company}` : "Job"}
            </button>
            <div className="text-xs text-slate-400">
              {d.kind.replace(/_/g, " ")} · {d.approved ? "approved" : "draft"}
              {d.missing_info.length ? ` · ${d.missing_info.length} gap(s)` : ""} · {timeAgo(d.updated_at)}
            </div>
            <p className="mt-1 text-sm text-slate-300 line-clamp-2">{d.content}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function History() {
  const [sessions, setSessions] = useState<Session[]>([]);
  useEffect(() => {
    api.sessions().then(setSessions).catch(() => void 0);
  }, []);
  const total = sessions.reduce((a, s) => a + s.estimated_cost_usd, 0);
  return (
    <div>
      <h1 className="text-xl font-bold mb-1">Search history</h1>
      <p className="text-sm text-slate-400 mb-4">
        {sessions.length} runs · est. total spend ${total.toFixed(2)}
      </p>
      {sessions.length === 0 ? (
        <p className="text-slate-400">No searches yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-slate-400 text-xs">
            <tr>
              <th className="py-1 font-medium">When</th>
              <th className="font-medium">Trigger</th>
              <th className="font-medium">Query</th>
              <th className="font-medium">Status</th>
              <th className="font-medium">New found</th>
              <th className="font-medium">Saved</th>
              <th className="font-medium">Tokens</th>
              <th className="font-medium">Est. cost</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.id} className="border-t border-graphite-800 align-top">
                <td className="py-1.5">{timeAgo(s.started_at)}</td>
                <td className="capitalize">{s.trigger}</td>
                <td className="max-w-[240px] truncate text-slate-300">{s.query ?? "(preferences)"}</td>
                <td>
                  <span className={s.status === "completed" ? "text-emerald-400" : s.status === "failed" ? "text-red-400" : "text-amber-300"}>{s.status}</span>
                  {s.error && (
                    <div className="text-[11px] text-red-300 max-w-[200px] truncate" title={s.error}>
                      {s.error}
                    </div>
                  )}
                </td>
                <td>{s.jobs_found}</td>
                <td>{s.jobs_verified}</td>
                <td>{(s.input_tokens + s.output_tokens).toLocaleString()}</td>
                <td>${s.estimated_cost_usd.toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function ActivityLog() {
  const [rows, setRows] = useState<Activity[]>([]);
  useEffect(() => {
    const load = () => api.activity().then(setRows).catch(() => void 0);
    void load();
    const iv = setInterval(load, 4000);
    return () => clearInterval(iv);
  }, []);
  const color = (w: string) => (w === "orchestrator" ? "text-fuchsia-300" : w.startsWith("worker") || w === "drafter" ? "text-bunny-cyan" : "text-slate-300");
  return (
    <div>
      <h1 className="text-xl font-bold mb-1">AI activity &amp; worker status</h1>
      <p className="text-sm text-slate-400 mb-4">What Bunny and his workers have been doing. Orchestrator = Opus, workers = Sonnet, collectors/verifier = plain code (free).</p>
      {rows.length === 0 && <p className="text-slate-400">Nothing yet.</p>}
      <ul className="space-y-1 text-[13px] font-mono">
        {rows.map((a) => (
          <li key={a.id} className="flex gap-3 rounded-lg bg-graphite-900 px-3 py-1.5">
            <span className="text-slate-500 w-16 shrink-0">{timeAgo(a.created_at)}</span>
            <span className={`w-28 shrink-0 ${color(a.worker)}`}>{a.worker}</span>
            <span className={`w-14 shrink-0 ${a.status === "failed" ? "text-red-400" : a.status === "done" ? "text-emerald-400" : "text-amber-300"}`}>{a.status}</span>
            <span className="text-slate-200 truncate" title={`${a.task}${a.detail ? ` — ${a.detail}` : ""}`}>
              {a.task}
              {a.detail ? <span className="text-slate-500"> — {a.detail}</span> : null}
            </span>
            {a.input_tokens + a.output_tokens > 0 && (
              <span className="ml-auto text-slate-500 shrink-0">
                {a.input_tokens}↑ {a.output_tokens}↓ {a.model}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
