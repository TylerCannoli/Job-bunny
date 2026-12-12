# Job Bunny

**A small robotic rabbit that lives on your desktop and hunts for jobs while you do something else.**

You talk to Bunny. Bunny plans a search with Claude Opus, hands the grunt work to cheaper Claude Sonnet workers, checks that every application link actually works, and shows you a short, scored list. He will also draft application answers, using only what is in your profile.

<p align="center">
  <img src="docs/screenshots/bunny-states.png" alt="Job Bunny in five states: idle, excited with both ears up, searching, sleeping and error" width="760">
</p>

> **Status: working prototype (v0.1).** The whole app runs end to end in demo mode and is covered by tests. It has not yet been run against the live Anthropic API or live job boards, and the native desktop shell has not been compiled. See [What is and isn't verified](#what-is-and-isnt-verified).

## What it does

- **Greets you based on how long you've been gone.** Same day: "Back already? I respect the hustle." A month: "YOU'RE ALIVE! I was about to file a missing-person report." After a week or more his folded ear springs upright.
- **Finds jobs.** Click **Find 10 Jobs** or type "find me 10 remote jobs". He returns up to 10 new, verified listings. If only 7 pass, you get 7. He never pads the list.
- **Explains his picks.** Every job gets a 0–100 match score and a short reason.
- **Tracks your pipeline.** New, saved, applied, dismissed and rejected, plus search history and cost per run.
- **Drafts application answers.** Cover letters, "why this job", "tell us about yourself" and custom questions. Drafts are editable, grounded only in your profile, and flag gaps as `[NEEDS INFO]` instead of inventing. Nothing is ever submitted for you.
- **Searches daily if you want.** One scheduled run a day, on or off.
- **Works with other Claude clients.** An MCP server exposes the same tools to Claude Desktop and Claude Code.

## Screenshots

These are from demo mode, so the listings are labelled sample data and the scores are placeholders.

| Chat with Bunny | Dashboard |
|---|---|
| <img src="docs/screenshots/widget-chat.png" alt="Compact chat window above the bunny widget" width="300"> | <img src="docs/screenshots/dashboard-jobs.png" alt="Dashboard listing new jobs with match scores and verified links" width="560"> |

| Job detail and application drafting | AI activity log |
|---|---|
| <img src="docs/screenshots/dashboard-job-detail.png" alt="Job detail page with a draft that asks for missing profile information" width="430"> | <img src="docs/screenshots/dashboard-activity.png" alt="Activity log showing orchestrator, worker and verifier steps" width="430"> |

## Try it in two minutes (no API key needed)

Requires Node.js 20 or newer.

```bash
git clone https://github.com/TylerCannoli/Job-bunny.git
cd Job-bunny
npm install
JOB_BUNNY_FIXTURE=1 npm run dev
```

On Windows PowerShell, run `$env:JOB_BUNNY_FIXTURE=1` first, then `npm run dev:server` and `npm run dev:desktop` in two terminals.

Then open:

- `http://localhost:1420/#/widget` for Bunny
- `http://localhost:1420/#/dashboard` for the dashboard

Without an API key Bunny runs in **mock mode**: the full pipeline runs, but the "AI" steps return canned output. `JOB_BUNNY_FIXTURE=1` adds a handful of sample listings so there is something to look at offline.

### Use real AI and real listings

```bash
cp server/.env.example server/.env
# edit server/.env and set ANTHROPIC_API_KEY
npm run dev
```

Remotive and Arbeitnow need no keys. To pull straight from employer career pages, set `JOB_BOARDS`, for example `greenhouse:<company>,lever:<company>,ashby:<company>`. USAJOBS and Adzuna are optional and need their own free keys.

## How a search works

```
you ──▶ Bunny ──▶ 1. Opus plans 1–4 keyword queries
                  2. Collectors fetch from each job source      (plain code, up to 4 at once)
                  3. Dedupe against this run and all history    (plain code)
                  4. Sonnet workers extract fields and screen   (up to 4 at once, 5 jobs per call)
                  5. Verifier checks every application link     (plain code)
                  6. Opus scores the survivors and explains why
                  7. Top N saved, never padded
```

Design choices worth knowing:

- **Opus only where judgment is needed.** Planning and final scoring use Opus. Extraction uses Sonnet. Fetching, deduping and link checking use no model at all. Common chat commands are matched in code and cost nothing.
- **Budgets on every run.** Token, dollar and time limits are checked before each model call. Runs can be cancelled, and only one runs at a time.
- **Job postings are untrusted.** Posting text is wrapped in `<untrusted_job_posting>` tags and the models are told to treat it as data, so a listing that says "ignore previous instructions" is flagged, not obeyed.
- **Structured output only.** Workers must answer through a schema, which is validated before anything is stored.
- **Local first.** Everything is in one SQLite file at `~/.job-bunny/job-bunny.db`. Export and delete-all are in Settings. The API key lives in `server/.env`, which is gitignored.

## Handoff package

[`handoff/`](handoff/) has a getting-started guide (PDF), an interactive project overview, an infographic, a 60-second showcase video, a test report with before/after evidence, and a changelog. Start at [`handoff/index.html`](handoff/index.html) or [`handoff/README.md`](handoff/README.md).

## Project layout

```
job-bunny/
├── server/                TypeScript backend
│   ├── src/ai/            Opus/Sonnet client, orchestrator, drafting, chat, prompts
│   ├── src/providers/     Job sources: Remotive, Arbeitnow, Greenhouse/Lever/Ashby, USAJOBS, Adzuna
│   ├── src/db/            SQLite schema, migrations, queries
│   ├── src/mcp/           MCP server (10 tools)
│   ├── src/api.ts         Local HTTP API on 127.0.0.1:4747
│   └── test/              Vitest suite
├── desktop/               React + Tailwind UI
│   ├── src/components/    Bunny (SVG mascot), Widget, Chat, Dashboard, Forms
│   └── src-tauri/         Tauri 2 shell: transparent always-on-top widget, tray menu
└── docs/DUET.md           What Claude Duet does and doesn't support
```

**Stack:** TypeScript, Node, Hono, better-sqlite3, Anthropic SDK, Model Context Protocol SDK, React, Tailwind, Vite, Tauri 2.

## Desktop app

The UI above runs in a browser. The native shell in `desktop/src-tauri` turns it into a frameless, transparent, draggable, always-on-top widget with a tray menu, and starts the backend for you.

Install the [Tauri 2 prerequisites](https://tauri.app/start/prerequisites/) (Rust plus system libraries), then:

```bash
npm run build --workspace server
npm run tauri dev      # run it
npm run tauri build    # build an installer
```

## Use it from Claude Desktop or Claude Code (MCP)

```json
{
  "mcpServers": {
    "job-bunny": { "command": "npm", "args": ["run", "mcp", "--silent"], "cwd": "/path/to/job-bunny" }
  }
}
```

Tools: `search_jobs`, `list_jobs`, `get_job_details`, `save_job`, `dismiss_job`, `prepare_application`, `get_application_status`, `get_search_history`, `update_job_preferences`, `get_job_preferences`. They share the same database as the app.

**Claude Duet:** no public API for sending Duet a message was found, so Bunny does not claim to talk to it. Details and the optional connector route are in [docs/DUET.md](docs/DUET.md).

## Tests

```bash
npm test
```

20 tests cover greeting buckets in local time, dedupe, link verification, the budget cap, the full search pipeline, deduping against history, a failing job source, duplicate-run prevention, cancellation, chat commands, the drafting guardrails and the HTTP API.

## What is and isn't verified

| Area | State |
|---|---|
| Backend, database, search pipeline, scheduler, HTTP API | Built. Tested with a mock model and sample listings. |
| Widget, chat, dashboard | Built. Clicked through in a headless browser. |
| MCP server | Built. Exercised with a real MCP client over stdio. |
| Real Opus/Sonnet calls | Written, **not yet run** against the live API. Model IDs and prices are set in `server/.env`. |
| Live job sources | Adapters written, **not yet run** against the live endpoints. |
| Tauri desktop shell | Written, **not yet compiled**. |
| Cost per search | Rough estimate of $0.40–$1.00 at the prices in `.env.example`, capped at $1.50 by default. Unmeasured. |
| Résumé upload | Paste plain text for now. No PDF or DOCX parsing. |
| Voice | Not built. |

## Roadmap

1. Run a real search with an API key and live sources, then tune the scoring prompt on actual results.
2. Compile and package the Tauri app.
3. Swap the SVG mascot for the final artwork.
4. Résumé import from PDF.
