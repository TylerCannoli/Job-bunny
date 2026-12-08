import { useEffect, useRef, useState } from "react";
import { api, openDashboard } from "../lib/api";
import type { BunnyState, ChatMessage } from "../lib/types";

const SUGGESTIONS = ["Find me 10 remote jobs", "Show me the highest-paying opportunities", "Why did you recommend job 1?", "Search again tomorrow", "Show me what you've been doing"];

export function Chat({
  onClose,
  onBunnyState,
  onSay,
  embedded = false,
}: {
  onClose?: () => void;
  onBunnyState?: (s: BunnyState) => void;
  onSay?: (text: string, state: BunnyState, route?: string) => void;
  embedded?: boolean;
}) {
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.chatHistory().then(setMsgs).catch(() => void 0);
  }, []);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [msgs]);

  const send = async (t = text) => {
    const msg = t.trim();
    if (!msg || busy) return;
    setText("");
    setMsgs((m) => [...m, { role: "user", content: msg }]);
    setBusy(true);
    onBunnyState?.("thinking");
    try {
      const r = await api.chat(msg);
      setMsgs((m) => [...m, { role: "bunny", content: r.reply }]);
      const jobId = r.actionResult?.job_id as string | undefined;
      const route =
        r.action === "show_jobs" ? `jobs${r.action_args?.sort ? `?sort=${r.action_args.sort}` : ""}`
        : r.action === "show_activity" ? "activity"
        : r.action === "open_dashboard" ? "jobs"
        : (r.action === "prepare_application" || r.action === "explain_job") && jobId ? `job/${jobId}`
        : undefined;
      if (r.action === "search" && r.actionResult?.started) onBunnyState?.("searching");
      else onSay?.(r.reply, r.action === "schedule" ? "excited" : "greeting", route);
      // Navigation commands open the dashboard directly; "explain" just answers in chat.
      if (route && r.action !== "explain_job") void openDashboard(route);
    } catch (e) {
      setMsgs((m) => [...m, { role: "bunny", content: `Ugh, error: ${e instanceof Error ? e.message : String(e)}` }]);
      onBunnyState?.("error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`flex flex-col rounded-2xl bg-graphite-900/95 ring-1 ring-graphite-600 shadow-2xl ${embedded ? "h-full" : "h-[360px]"}`}>
      <div className="flex items-center justify-between px-3 py-2 border-b border-graphite-700">
        <div className="text-xs font-semibold tracking-wide text-bunny-cyan">JOB BUNNY</div>
        <div className="flex gap-2">
          {!embedded && (
            <button onClick={() => void openDashboard("jobs")} className="text-[11px] text-slate-400 hover:text-white">
              Dashboard
            </button>
          )}
          {onClose && (
            <button onClick={onClose} className="text-slate-400 hover:text-white" aria-label="Close chat">
              ×
            </button>
          )}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2 text-[13px]" aria-live="polite">
        {msgs.length === 0 && (
          <div className="text-slate-400">
            Talk to me. Try:
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => void send(s)} className="rounded-full bg-graphite-800 px-2.5 py-1 text-[11px] text-slate-200 ring-1 ring-graphite-600 hover:ring-bunny-cyan/60">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-2xl px-3 py-1.5 ${m.role === "user" ? "bg-bunny-blue/30 text-slate-100" : "bg-graphite-800 text-slate-200"}`}>{m.content}</div>
          </div>
        ))}
        {busy && <div className="text-slate-500 text-xs">Bunny is thinking…</div>}
        <div ref={bottom} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="flex gap-2 border-t border-graphite-700 p-2"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ask Bunny…"
          aria-label="Message Job Bunny"
          className="min-w-0 flex-1 rounded-xl bg-graphite-800 px-3 py-1.5 text-[13px] text-slate-100 outline-none ring-1 ring-graphite-600 focus:ring-bunny-cyan/60"
          autoFocus={!embedded}
        />
        <button disabled={busy || !text.trim()} className="rounded-xl bg-bunny-cyan/90 px-3 text-[13px] font-semibold text-graphite-950 disabled:opacity-40">
          Send
        </button>
      </form>
    </div>
  );
}
