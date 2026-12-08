/**
 * Ordered, idempotent migrations. Each entry runs once; the version is tracked
 * in the `schema_migrations` table. Never edit an applied migration — add a new one.
 */
export const migrations: { version: number; name: string; sql: string }[] = [
  {
    version: 1,
    name: "init",
    sql: `
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );

    CREATE TABLE IF NOT EXISTS profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      full_name TEXT, email TEXT, phone TEXT, location TEXT,
      headline TEXT, summary TEXT,
      resume_text TEXT,
      work_history TEXT NOT NULL DEFAULT '[]',     -- JSON array
      education TEXT NOT NULL DEFAULT '[]',        -- JSON array
      skills TEXT NOT NULL DEFAULT '[]',           -- JSON array of strings
      certifications TEXT NOT NULL DEFAULT '[]',   -- JSON array
      links TEXT NOT NULL DEFAULT '{}',            -- JSON object
      work_authorization TEXT,                     -- voluntary, free text
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    INSERT OR IGNORE INTO profile (id) VALUES (1);

    CREATE TABLE IF NOT EXISTS preferences (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      target_roles TEXT NOT NULL DEFAULT '[]',
      keywords TEXT NOT NULL DEFAULT '[]',
      excluded_keywords TEXT NOT NULL DEFAULT '[]',
      locations TEXT NOT NULL DEFAULT '[]',
      remote_preference TEXT NOT NULL DEFAULT 'any', -- any|remote|hybrid|onsite
      min_salary INTEGER,
      employment_types TEXT NOT NULL DEFAULT '["full-time"]',
      seniority TEXT NOT NULL DEFAULT '[]',
      notes TEXT,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    INSERT OR IGNORE INTO preferences (id) VALUES (1);

    CREATE TABLE IF NOT EXISTS search_sessions (
      id TEXT PRIMARY KEY,
      trigger TEXT NOT NULL,                 -- manual|scheduled|mcp
      query TEXT,
      status TEXT NOT NULL,                  -- running|completed|cancelled|failed
      plan TEXT,                             -- JSON orchestrator plan
      started_at TEXT NOT NULL,
      finished_at TEXT,
      jobs_found INTEGER NOT NULL DEFAULT 0,
      jobs_verified INTEGER NOT NULL DEFAULT 0,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      estimated_cost_usd REAL NOT NULL DEFAULT 0,
      error TEXT
    );

    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      fingerprint TEXT NOT NULL UNIQUE,      -- normalized company+title+location hash for dedupe
      session_id TEXT REFERENCES search_sessions(id),
      title TEXT NOT NULL,
      company TEXT NOT NULL,
      location TEXT,
      work_mode TEXT,                        -- remote|hybrid|onsite|unknown
      salary_min INTEGER, salary_max INTEGER, salary_currency TEXT, salary_text TEXT,
      employment_type TEXT,
      description TEXT,
      requirements TEXT NOT NULL DEFAULT '[]',
      apply_url TEXT NOT NULL,
      source_url TEXT NOT NULL,
      source TEXT NOT NULL,
      discovered_at TEXT NOT NULL,
      verified_at TEXT,
      verification_status TEXT NOT NULL DEFAULT 'unverified', -- verified|unverified|dead
      verification_http_status INTEGER,
      match_score REAL,
      match_explanation TEXT,
      status TEXT NOT NULL DEFAULT 'new',    -- new|saved|applied|dismissed|rejected
      status_changed_at TEXT,
      raw TEXT                               -- JSON of original provider record
    );
    CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
    CREATE INDEX IF NOT EXISTS idx_jobs_session ON jobs(session_id);

    CREATE TABLE IF NOT EXISTS application_drafts (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,                    -- summary|cover_letter|why_this_job|about_yourself|experience|skills|custom
      question TEXT,
      content TEXT NOT NULL,
      missing_info TEXT NOT NULL DEFAULT '[]', -- JSON array of questions Bunny needs answered
      approved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_drafts_job ON application_drafts(job_id);

    CREATE TABLE IF NOT EXISTS reusable_answers (
      id TEXT PRIMARY KEY,
      question_key TEXT NOT NULL UNIQUE,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS worker_activity (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT REFERENCES search_sessions(id),
      worker TEXT NOT NULL,                  -- orchestrator|worker-1..n|verifier|system
      model TEXT,
      task TEXT NOT NULL,
      status TEXT NOT NULL,                  -- started|done|failed|skipped
      detail TEXT,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL,                    -- user|bunny
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );

    CREATE TABLE IF NOT EXISTS scheduled_tasks (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,                    -- daily_search
      enabled INTEGER NOT NULL DEFAULT 0,
      cron TEXT NOT NULL,
      last_run_at TEXT,
      next_run_at TEXT,
      updated_at TEXT NOT NULL
    );
    INSERT OR IGNORE INTO scheduled_tasks (id, kind, enabled, cron, updated_at)
      VALUES ('daily_search', 'daily_search', 0, '0 9 * * *', strftime('%Y-%m-%dT%H:%M:%fZ','now'));
    `,
  },
];
