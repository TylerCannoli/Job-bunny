# Job Bunny: Test Report

**Project:** Job Bunny v0.1 (github.com/TylerCannoli/job-bunny)
**Tested on:** December 12, 2026 (America/Chicago), between 03:49 and 03:59
**Branch tested:** `handoff/beyond-the-build`. Before fix: `6013f01`. After fix: `84b49d6`.
**Who operated the app:** an AI agent (Claude), driving a real Chrome browser with Playwright against the running app. Every result below was observed in that session. Nothing is copied from the README.

## Summary

| # | Workflow | Result |
|---|---|---|
| A | Return after time away: Bunny greets you by how long you've been gone | **FAIL before fix, PASS after fix** (bug found and fixed in this round) |
| B | Search, then search again: dedupe against history, drop dead links, never pad | **PASS**, with one finding about demo-mode scoring |
| C | First-time user, end to end (search → review → draft → approve → mark applied) | **PASS** (the user guide was written from this run) |
| D | Related checks: automated suite and MCP server | **PASS**: 20/20 tests, 10 MCP tools listed |

Remaining failures and limits are listed at the end. The biggest one: nothing here touches the live Claude API or live job boards.

## Test environment (all workflows)

| Item | Value |
|---|---|
| OS | Linux 6.18 (cloud sandbox), headless Google Chrome for Testing 158.0.8127.107 |
| Runtime | Node.js v22.23.5, Python 3.13, Playwright 1.63.0 |
| App stack (installed) | React 18.3.1, Vite 8.4.1, Hono 5.0.0, better-sqlite3 13.2.0, Anthropic SDK 1.18.0, MCP SDK 1.32.2, Vitest 5.1.2 |
| AI mode | **Mock.** No `ANTHROPIC_API_KEY`, so planning, extraction, scoring and drafting return canned output. |
| Job data | **Dummy data.** `JOB_BUNNY_FIXTURE=1` provides 11 labelled "(Sample)" listings. Their apply links point to a local stand-in career-page server ([`tools/sample-career-pages.py`](tools/sample-career-pages.py) on port 8099): `/jobs/N` returns 200, `/jobs/dead` returns 404. |
| Live sources | Remotive and Arbeitnow were enabled, but the sandbox blocks outside network calls, so both logged `fetch failed`. |
| Profile data | Made-up sample person ("Alex Rivera (sample)"). No real personal data was used. |
| Databases | Two throwaway data folders set with `JOB_BUNNY_DATA_DIR`. Workflow A used the first (already holding 8 jobs). Workflows B and C used a second, brand-new one. |

Install note: `npm install` first failed because `better-sqlite3` could not download Node headers (`403 nodejs.org/.../node-v22.23.5-headers.tar.gz`). Re-running with `npm_config_nodedir` set to the local Node install folder (the one containing `include/node`) fixed it. The guide's troubleshooting table includes this.

---

## Workflow A: time-away greeting (before/after comparison)

**Why it matters.** The greeting is Job Bunny's headline feature. The README says he "greets you based on how long you've been gone", the folded ear springs up after a week, and he reports how many new jobs he found while you were away.

**Setup.** Server and UI in demo mode (`npm run dev:server`, `npm run dev:desktop`), with the database above already holding 8 saved jobs. The test script writes `last_visit` = 10 days ago into the `settings` table, so the expected bucket is "week".

**Steps** (automated in [`tests/e2e_greeting_regression.py`](tests/e2e_greeting_regression.py), the same script before and after):
1. Set `last_visit` to now − 10 days.
2. Open `http://localhost:1420/#/widget` in Chrome (380×560 viewport, time zone America/Chicago).
3. Count requests to `/api/greeting` during the page load.
4. Wait for the speech bubble, read its text and take a screenshot.

**Expected.** One greeting request. A "week" line (for example "Long time no see! I've been busy.") with both ears up, followed by "I found 8 new jobs while you were gone."

### Before the fix (commit `6013f01`): FAIL

```
seeded last_visit = 2026-12-02T09:51:18.000Z (10 days ago)
/api/greeting requests on one page load = 2
bubble text = 'Back already? I respect the hustle.'
FAIL exactly one greeting request
FAIL week-bucket line shown
FAIL new-jobs count mentioned
RESULT: FAIL
```
Evidence: [`evidence/greeting-BEFORE.png`](evidence/greeting-BEFORE.png), [`evidence/greeting-BEFORE.txt`](evidence/greeting-BEFORE.txt)

**Root cause.** `desktop/src/main.tsx` wraps the app in `React.StrictMode`, which runs effects twice in development. The widget's greeting effect called `GET /api/greeting` twice. That endpoint also *records* the visit, so the second call always saw a visit from a few milliseconds earlier and returned a "same day" line with no new-jobs count. In dev mode, which is how the README tells people to run the app, the time-away greeting could never appear, and a first-time user never saw the "new human" introduction. This also happened in the first exploratory run: on a brand-new database, Bunny's first words were "You again! Good. I had thoughts." instead of the first-visit introduction. No screenshot of that run was kept, so the paired before/after evidence below is the record.

**Fix** (commit `84b49d6`, `desktop/src/components/Widget.tsx`, +10/−2 lines; refined in `8b7496c` after a fresh-eyes review found that returning to the widget from the dashboard in the same tab replayed the old greeting. The cache now clears once the request settles. Re-verified: the regression test still passes, and a remount makes exactly one new request). The widget now requests the greeting once per page load through a module-level promise. On failure the promise is cleared, so the existing "server offline" retry still works. The server API is unchanged.

**Test-first order.** The regression test was written and run against the old code first (it failed for the reason above). Then the fix was applied and the same test was rerun with the same inputs.

### After the fix (commit `84b49d6`): PASS

```
seeded last_visit = 2026-12-02T09:51:31.000Z (10 days ago)
/api/greeting requests on one page load = 1
bubble text = "Long time no see! I've been busy. I found 8 new jobs while you were gone."
PASS exactly one greeting request
PASS week-bucket line shown
PASS new-jobs count mentioned
RESULT: PASS
```
Evidence: [`evidence/greeting-AFTER.png`](evidence/greeting-AFTER.png), [`evidence/greeting-AFTER.txt`](evidence/greeting-AFTER.txt). The test was run two more times afterwards and passed both times.

| | Before (`6013f01`) | After (`84b49d6`) |
|---|---|---|
| Greeting requests per load | 2 | 1 |
| Bubble | "Back already? I respect the hustle." | "Long time no see! I've been busy. I found 8 new jobs while you were gone." |
| Ears | one folded | both up (excited) |
| Screenshot | [`evidence/greeting-BEFORE.png`](evidence/greeting-BEFORE.png) | [`evidence/greeting-AFTER.png`](evidence/greeting-AFTER.png) |

Same database, same seeded timestamp offset, same browser settings and same script. Only the commit changed.

**Related checks after the fix:**
- `npm test`: 20/20 pass ([`evidence/vitest-after-fix.txt`](evidence/vitest-after-fix.txt), [`evidence/vitest-full-output.txt`](evidence/vitest-full-output.txt)).
- `tsc --noEmit` for `desktop/`: no errors.
- Fresh database: the first-ever greeting is now "Oh hey, a new human! I'm Job Bunny…" ([`screenshots/01-first-greeting.png`](screenshots/01-first-greeting.png)).

**Not covered.** The production build (`vite build` or Tauri) doesn't double-run effects, so it was probably never affected. That was not tested. Reloading the page still counts as a new visit, because the GET endpoint has a side effect. That is a smaller design issue and is listed under remaining issues.

---

## Workflow B: repeat search (dedupe, dead links, never pad)

**Setup.** Fresh database (`data-guide`), demo mode. The first search came from Workflow C ("Find me 10 remote AI engineer jobs"), which saved 8 jobs.

**Steps** (automated in [`tests/workflow_b_repeat_search.py`](tests/workflow_b_repeat_search.py); output in [`evidence/wfB-api-results.json`](evidence/wfB-api-results.json)):
1. Open the dashboard and click **Find 10 Jobs** (no query, so it searches "matching my preferences").
2. Wait for the status banner.
3. Open **Search history**.
4. Read sessions, jobs and activity through the local API.

**Expected.** Jobs already saved are not saved again. The sample `/jobs/dead` listing is dropped. Fewer than 10 saved is fine, and nothing is padded.

**Actual.**

| Run | Query | Found new after dedupe | Verifier | Saved |
|---|---|---|---|---|
| 1 (Workflow C) | "remote ai engineer" | 9 | 8 verified, 1 dropped (dead or unreachable) | 8 of 10 requested |
| 2 (this run) | preferences (none set) | 2 | 1 verified, 1 dropped (dead or unreachable) | 1 of 10 requested |

- Total jobs went from 8 to 9. None of the first run's 8 were saved again.
- `dead_link_job_saved: false`. `all_saved_jobs_verified: true`.
- Banner: "Search finished: 1 new verified job(s) saved." ([`evidence/wfB-repeat-search-notice.png`](evidence/wfB-repeat-search-notice.png))
- History shows both runs at $0.000 (mock mode) ([`evidence/wfB-history-two-runs.png`](evidence/wfB-history-two-runs.png)).

**Result: PASS** for dedupe, link verification and never padding.

**Finding (reported, not fixed).** The one new job saved in run 2 was **"Senior Accountant (Sample — irrelevant)"**, and it ranked **#1 with a score of 95**. This is because mock mode marks every listing as relevant and scores by position. It is labelled "(mock)" in the UI, but a demo viewer could still be misled. Real Opus and Sonnet screening is expected to filter this listing, but that has not been verified. Suggested follow-up: make the mock screener reject listings whose title contains "irrelevant", or show a banner in mock mode saying scores are placeholders.

---

## Workflow C: first-time user, end to end

**Setup.** Fresh database, demo mode, widget viewport 400×600, dashboard 1280×800. Automated in [`tests/workflow_c_first_user_walkthrough.py`](tests/workflow_c_first_user_walkthrough.py). Screen recordings are in [`evidence/recordings/`](evidence/recordings/).

| Step | Expected | Actual | Evidence |
|---|---|---|---|
| Open widget | First-visit greeting | "Oh hey, a new human! I'm Job Bunny…" | [`screenshots/01-first-greeting.png`](screenshots/01-first-greeting.png) |
| Click Bunny | Chat with suggestions | Chat opened with 5 suggestions | [`screenshots/02-chat-suggestions.png`](screenshots/02-chat-suggestions.png) |
| Send "Find me 10 remote AI engineer jobs" | Code-matched command starts a search | "On it. Hunting for 10 remote ai engineer jobs. Ears up." | [`screenshots/03-chat-search-started.png`](screenshots/03-chat-search-started.png) |
| Close chat | Completion bubble | "Done! 8 verified jobs ready." with both ears up | [`screenshots/04-widget-search-done.png`](screenshots/04-widget-search-done.png) |
| Dashboard → New jobs | ≤10 verified, scored jobs | 8 jobs, all "✓ link verified" | [`screenshots/05-dashboard-new-jobs.png`](screenshots/05-dashboard-new-jobs.png) |
| Open job → Draft answer (empty profile) | No invented letter | `[NEEDS INFO …]` plus the "won't guess" box | [`screenshots/07-draft-needs-info.png`](screenshots/07-draft-needs-info.png) |
| Fill and save profile | Saved | "Saved ✓" | [`screenshots/08-profile-filled.png`](screenshots/08-profile-filled.png) |
| Draft again → edit → Approve | Edited text saved and marked approved | Edited text kept, label "approved" | [`screenshots/09-draft-approved.png`](screenshots/09-draft-approved.png) |
| Mark applied | Status changes, job moves tabs | "Status: Applied", job listed under Applied (1) | `screenshots/10-…`, `11-…` |
| AI activity / Search history | Steps logged, cost shown | All 7 stages logged. 2 live sources failed and the run continued. $0.000 | `screenshots/12-…`, `13-…` |

**Result: PASS.** Two observations:
- **UX issue (not fixed):** while the chat panel is open, the "Done! N verified jobs" message doesn't appear anywhere. The bubble is hidden while the chat is open, and the chat doesn't add a completion message. You have to close the chat to see the result.
- The "Approve" button stays clickable after a draft is approved. This is harmless (it re-saves) but could confuse someone.

---

## Workflow D: related checks

| Check | Result | Evidence |
|---|---|---|
| `npm test` (Vitest, 20 tests: greeting buckets, dedupe, link verification, budget cap, pipeline, history dedupe, failing source, duplicate-run prevention, cancellation, chat intents, drafting guardrails, HTTP API) | 20 passed | [`evidence/vitest-full-output.txt`](evidence/vitest-full-output.txt) |
| MCP server over stdio, with a real MCP SDK client | 10 tools listed. `list_jobs` returned 9 jobs, the same count the app showed | [`evidence/mcp-stdio-check.txt`](evidence/mcp-stdio-check.txt), [`tests/mcp_stdio_check.mjs`](tests/mcp_stdio_check.mjs) |

---

## Remaining failures, limits and known issues

1. **Not tested against the live Claude API.** All AI output was mock output. Model IDs `claude-opus-5-5` and `claude-sonnet-5-5` are read from config and were never called.
2. **Live job boards not tested.** Remotive and Arbeitnow were unreachable from the sandbox. Greenhouse, Lever, Ashby, USAJOBS and Adzuna were not configured.
3. **Tauri desktop shell not compiled.** The always-on-top transparent widget, the tray menu and the second-window dashboard were not exercised. The browser fallback was tested instead.
4. **Demo scores are meaningless** and can rank irrelevant jobs first (Workflow B finding).
5. **The README's quick-start may not verify links.** Without `JOB_BUNNY_FIXTURE_BASE`, sample links point to `https://example.com/jobs/N`. Whether those return 200 could not be checked from the sandbox. If they don't, a first demo search would save 0 jobs. The guide uses the local helper instead.
6. **Search-finished message is hidden while chat is open** (Workflow C).
7. **`GET /api/greeting` has a side effect** (it records the visit), so every page reload counts as a visit. This is acceptable now that the double call is fixed, but a separate `POST /api/visit` would be cleaner.
8. **Dependencies are pinned to `"latest"`** in both `package.json` files, so installs aren't repeatable.
9. **Scheduled daily search** was not observed firing at its scheduled time. Only the on/off toggle is covered (by an API test).

## How to rerun

```bash
# terminal 1: stand-in career pages
python3 handoff/tools/sample-career-pages.py 8099
# terminal 2: app in demo mode with a throwaway database
JOB_BUNNY_FIXTURE=1 JOB_BUNNY_FIXTURE_BASE=http://127.0.0.1:8099/jobs JOB_BUNNY_DATA_DIR="$PWD/demo-data" npm run dev
# terminal 3: regression test (pip install playwright && playwright install chromium; or set CHROME=/path/to/chrome)
python3 handoff/tests/e2e_greeting_regression.py "$PWD/demo-data/job-bunny.db" greeting.png
npm test
```
