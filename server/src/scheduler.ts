import { Cron } from "croner";
import pino from "pino";
import type { Repo } from "./db/repo.js";
import type { LLM } from "./ai/client.js";
import { runSearch } from "./ai/orchestrator.js";
import { config } from "./config.js";

const log = pino({ name: "scheduler", level: process.env.LOG_LEVEL ?? "info" });

/**
 * In-process scheduler for the daily search. Runs as long as the Job Bunny
 * server process is alive (the Tauri app spawns it as a sidecar; it can also run
 * as a user-level service so searches happen with the UI closed).
 */
export class Scheduler {
  private job: Cron | null = null;
  constructor(
    private repo: Repo,
    private llm: LLM,
    private onFinished?: (session: unknown) => void,
  ) {}

  start() {
    this.reload();
  }

  reload() {
    this.job?.stop();
    this.job = null;
    const s = this.repo.getSchedule();
    if (!s.enabled) {
      this.repo.updateSchedule(s.id, { next_run_at: null });
      return;
    }
    this.job = new Cron(s.cron, { timezone: config.timezone, protect: true }, async () => {
      if (this.repo.getRunningSession()) {
        log.warn("skipping scheduled search: another search is running");
        return;
      }
      log.info("scheduled search starting");
      try {
        const session = await runSearch(this.repo, this.llm, { trigger: "scheduled", query: null });
        this.onFinished?.(session);
        log.info({ status: session.status, saved: session.jobs_verified }, "scheduled search finished");
      } catch (e) {
        log.error({ err: e instanceof Error ? e.message : String(e) }, "scheduled search failed to start");
      }
      this.repo.updateSchedule("daily_search", { last_run_at: new Date().toISOString(), next_run_at: this.job?.nextRun()?.toISOString() ?? null });
    });
    this.repo.updateSchedule(s.id, { next_run_at: this.job.nextRun()?.toISOString() ?? null });
  }

  setEnabled(enabled: boolean, cron?: string) {
    if (cron) {
      try {
        new Cron(cron).stop(); // validate
      } catch {
        throw new Error(`Invalid cron expression: ${cron}`);
      }
    }
    this.repo.updateSchedule("daily_search", { enabled, cron });
    this.reload();
    return this.repo.getSchedule();
  }

  stop() {
    this.job?.stop();
  }
}
