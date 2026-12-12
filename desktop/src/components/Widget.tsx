import { useCallback, useEffect, useRef, useState } from "react";
import { Bunny } from "./Bunny";
import { Chat } from "./Chat";
import { api, isTauri, openDashboard, subscribe } from "../lib/api";
import type { BunnyState, Greeting } from "../lib/types";

interface Bubble {
  text: string;
  route?: string; // where clicking the bubble goes
}

const IDLE_TO_SLEEP_MS = 5 * 60_000;

// GET /api/greeting also records the visit, so it must run once per page load. React StrictMode
// runs effects twice in development; without this the second call always sees a visit from a
// few milliseconds earlier and Bunny can only ever say a "same day" line.
// The cache is cleared once the request settles: StrictMode's second effect run happens before
// then, while a later remount (e.g. navigating back from the dashboard) gets a fresh greeting.
let greetingRequest: Promise<Greeting> | null = null;
const fetchGreetingOnce = () =>
  (greetingRequest ??= api.greeting().finally(() => {
    greetingRequest = null;
  }));

export function Widget() {
  const [state, setState] = useState<BunnyState>("idle");
  const [bubble, setBubble] = useState<Bubble | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [offline, setOffline] = useState(false);
  const [reduced, setReduced] = useState(false);
  const revert = useRef<number | undefined>(undefined);
  const lastInteraction = useRef(Date.now());

  /** Show a bubble + state, then fall back to another state. A newer call replaces the pending fallback. */
  const say = useCallback((text: string, s: BunnyState, opts: { route?: string; holdMs?: number; then?: BunnyState } = {}) => {
    window.clearTimeout(revert.current);
    setBubble({ text, route: opts.route });
    setState(s);
    revert.current = window.setTimeout(() => setState(opts.then ?? "idle"), opts.holdMs ?? 2600);
  }, []);

  // Greeting on launch
  useEffect(() => {
    let cancelled = false;
    fetchGreetingOnce()
      .then((g: Greeting) => {
        if (cancelled) return;
        setOffline(false);
        const n = g.newSinceLastVisit;
        const extra = n > 0 ? ` I found ${n} new job${n === 1 ? "" : "s"} while you were gone.` : "";
        say(g.text + extra, g.excited ? "excited" : "greeting", { route: "jobs", holdMs: 3200 });
      })
      .catch(() => {
        if (cancelled) return;
        setOffline(true);
        say("Hmm, I can't reach my brain (the local server). Start it with `npm run dev:server`.", "error", { holdMs: 4000 });
      });
    return () => {
      cancelled = true;
      window.clearTimeout(revert.current);
    };
  }, [say]);

  // Live events from the server
  useEffect(() => {
    return subscribe({
      search_progress: (e: { stage: string; detail?: string }) => {
        const long = { holdMs: 300_000, route: "activity" };
        if (e.stage === "planning") say("Thinking about where to look…", "thinking", long);
        else if (e.stage === "collecting") say("Scanning job sources…", "searching", long);
        else if (e.stage === "normalizing") say(`Sorting through listings${e.detail ? ` (${e.detail})` : ""}…`, "searching", long);
        else if (e.stage === "verifying") say("Checking that application links actually work…", "searching", long);
        else if (e.stage === "evaluating") say("Scoring the finalists…", "thinking", long);
      },
      search_finished: (s: { status: string; jobs_verified?: number; error?: string }) => {
        if (s.status === "completed") {
          const n = s.jobs_verified ?? 0;
          if (n) say(`Done! ${n} verified job${n === 1 ? "" : "s"} ready. Click here to see them.`, "success", { route: "jobs", holdMs: 5000 });
          else say("Search done — nothing new passed verification. I don't pad the list.", "idle", { route: "history", holdMs: 5000 });
        } else if (s.status === "cancelled") say("Search cancelled. Rude, but fine.", "idle", { route: "history" });
        else say(`Search failed: ${s.error ?? "unknown error"}`, "error", { route: "activity", holdMs: 6000 });
      },
    });
  }, [say]);

  // Sleep when inactive
  useEffect(() => {
    const bump = () => {
      lastInteraction.current = Date.now();
      setState((s) => (s === "sleeping" ? "idle" : s));
    };
    window.addEventListener("mousemove", bump);
    window.addEventListener("keydown", bump);
    const iv = window.setInterval(() => {
      if (Date.now() - lastInteraction.current > IDLE_TO_SLEEP_MS && !chatOpen) setState((s) => (s === "idle" ? "sleeping" : s));
    }, 10_000);
    return () => {
      window.removeEventListener("mousemove", bump);
      window.removeEventListener("keydown", bump);
      clearInterval(iv);
    };
  }, [chatOpen]);

  // Reduced-motion preference (OS setting or user toggle in Settings)
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(mq.matches || localStorage.getItem("jb.reducedMotion") === "1");
    apply();
    mq.addEventListener("change", apply);
    window.addEventListener("storage", apply);
    return () => {
      mq.removeEventListener("change", apply);
      window.removeEventListener("storage", apply);
    };
  }, []);

  const onBunnyClick = () => {
    lastInteraction.current = Date.now();
    setChatOpen((o) => !o);
    setState((s) => (s === "sleeping" ? "idle" : s));
  };

  const onBubbleClick = () => {
    const route = bubble?.route;
    setBubble(null);
    void openDashboard(route ?? "jobs");
  };

  const hide = async () => {
    if (isTauri()) {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().hide();
    } else {
      setChatOpen(false);
      setBubble(null);
    }
  };

  return (
    <div className={`group h-full w-full flex flex-col items-end justify-end p-2 ${reduced ? "reduced-motion" : ""}`}>
      {chatOpen && (
        <div className="no-drag mb-2 w-[320px] max-w-full">
          <Chat onClose={() => setChatOpen(false)} onBunnyState={setState} onSay={(t, s, route) => say(t, s, { route, holdMs: 3500 })} />
        </div>
      )}
      {bubble && !chatOpen && (
        <button
          onClick={onBubbleClick}
          className="speech-bubble no-drag relative mb-2 mr-6 max-w-[260px] rounded-2xl bg-graphite-800/95 px-3.5 py-2.5 text-left text-[13px] leading-snug text-slate-100 shadow-lg ring-1 ring-bunny-cyan/30 hover:ring-bunny-cyan/70"
          title="Open dashboard"
        >
          {bubble.text}
          <span className="absolute -bottom-1.5 right-10 h-3 w-3 rotate-45 bg-graphite-800" />
        </button>
      )}
      <div className="relative drag-region" data-tauri-drag-region title="Drag to move · click Bunny to chat">
        <div className="no-drag">
          <Bunny state={state} size={120} onClick={onBunnyClick} title={offline ? "Job Bunny (server offline)" : undefined} />
        </div>
        <div className="no-drag absolute -top-1 -right-1 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <button onClick={() => void openDashboard("jobs")} className="h-6 w-6 rounded-full bg-graphite-800 text-[11px] text-slate-300 ring-1 ring-graphite-600 hover:text-white" title="Dashboard" aria-label="Open dashboard">
            ▦
          </button>
          <button onClick={() => void hide()} className="h-6 w-6 rounded-full bg-graphite-800 text-[11px] text-slate-300 ring-1 ring-graphite-600 hover:text-white" title="Hide Bunny" aria-label="Hide Bunny">
            ×
          </button>
        </div>
      </div>
    </div>
  );
}
