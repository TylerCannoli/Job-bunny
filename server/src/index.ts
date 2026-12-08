import { serve } from "@hono/node-server";
import pino from "pino";
import { config } from "./config.js";
import { openDb } from "./db/index.js";
import { Repo } from "./db/repo.js";
import { createLLM } from "./ai/client.js";
import { Scheduler } from "./scheduler.js";
import { broadcast, createApp } from "./api.js";

const log = pino({ name: "job-bunny", level: process.env.LOG_LEVEL ?? "info" });

const repo = new Repo(openDb(config.dbPath));

// A run that was in flight when the process last died can never finish; close it so new searches aren't blocked.
for (const s of repo.listSessions(20)) {
  if (s.status === "running") repo.updateSession(s.id, { status: "failed", error: "Interrupted by restart", finished_at: new Date().toISOString() });
}

const llm = createLLM();
const scheduler = new Scheduler(repo, llm, (session) => broadcast("search_finished", session));
scheduler.start();

const app = createApp({ repo, llm, scheduler });

serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => {
  log.info(
    { port: info.port, db: config.dbPath, ai: llm.provider, orchestrator: llm.modelFor("orchestrator"), worker: llm.modelFor("worker") },
    llm.provider === "anthropic" ? "Job Bunny server up" : "Job Bunny server up (NO API KEY — running in mock AI mode)",
  );
});

for (const sig of ["SIGINT", "SIGTERM"] as const)
  process.on(sig, () => {
    scheduler.stop();
    process.exit(0);
  });
