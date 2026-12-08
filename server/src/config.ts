import "dotenv/config";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";

function env(name: string, fallback?: string): string | undefined {
  const v = process.env[name];
  return v === undefined || v === "" ? fallback : v;
}

function num(name: string, fallback: number): number {
  const v = Number(env(name));
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

const dataDir = env("JOB_BUNNY_DATA_DIR") ?? path.join(os.homedir(), ".job-bunny");
fs.mkdirSync(dataDir, { recursive: true });

export const config = {
  port: num("JOB_BUNNY_PORT", 4747),
  host: env("JOB_BUNNY_HOST", "127.0.0.1")!,
  dataDir,
  dbPath: env("JOB_BUNNY_DB", path.join(dataDir, "job-bunny.db"))!,
  anthropicApiKey: env("ANTHROPIC_API_KEY"),
  /** Set AI_PROVIDER=mock to run the full pipeline deterministically with no API key. */
  aiProvider: (env("AI_PROVIDER", env("ANTHROPIC_API_KEY") ? "anthropic" : "mock") as "anthropic" | "mock"),
  models: {
    orchestrator: env("OPUS_MODEL", "claude-opus-5-5")!,
    worker: env("SONNET_MODEL", "claude-sonnet-5-5")!,
  },
  budgets: {
    maxWorkers: num("MAX_WORKERS", 4),
    targetJobs: num("TARGET_JOBS", 10),
    maxTokensPerRun: num("MAX_TOKENS_PER_RUN", 400_000),
    maxUsdPerRun: Number(env("MAX_USD_PER_RUN", "1.50")),
    maxRunSeconds: num("MAX_RUN_SECONDS", 300),
    maxRetries: num("MAX_RETRIES", 2),
    requestTimeoutMs: num("REQUEST_TIMEOUT_MS", 60_000),
  },
  /** USD per million tokens — override via env when pricing changes. */
  pricing: {
    opus: { input: Number(env("OPUS_IN_PER_M", "15")), output: Number(env("OPUS_OUT_PER_M", "75")) },
    sonnet: { input: Number(env("SONNET_IN_PER_M", "3")), output: Number(env("SONNET_OUT_PER_M", "15")) },
  },
  usajobsApiKey: env("USAJOBS_API_KEY"),
  usajobsEmail: env("USAJOBS_EMAIL"),
  adzuna: { appId: env("ADZUNA_APP_ID"), appKey: env("ADZUNA_APP_KEY") },
  /** Comma-separated Greenhouse/Lever/Ashby board slugs, e.g. "greenhouse:anthropic,lever:scaleai,ashby:cursor" */
  boards: (env("JOB_BOARDS", "") ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  timezone: env("JOB_BUNNY_TZ", Intl.DateTimeFormat().resolvedOptions().timeZone)!,
};

export type Config = typeof config;
