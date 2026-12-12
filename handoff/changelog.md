# Changelog

Every entry below is backed by a commit or a test result. Commit hashes are from `git log` on `github.com/TylerCannoli/job-bunny`. Entries marked *(evidence: …)* point to files in this handoff folder. Format follows Keep a Changelog: **Added**, **Improved**, **Fixed**, **Known issues**.

## [Unreleased] on branch `handoff/beyond-the-build` (2026-12-12)

### Fixed
- **Bunny's time-away greeting always said "same day" in dev mode.** React StrictMode made the widget request the greeting twice. The second request saw the visit the first one had just recorded, so the week/month greetings, the ear-up animation and the "I found N new jobs while you were gone" count never appeared, and new users never saw the first-visit introduction. The widget now requests the greeting once per page load. (`84b49d6`, refined in `8b7496c` so a remounted widget gets a fresh greeting; `desktop/src/components/Widget.tsx`) *(evidence: [test-report.md](test-report.md) Workflow A, [evidence/greeting-BEFORE.png](evidence/greeting-BEFORE.png), [evidence/greeting-AFTER.png](evidence/greeting-AFTER.png))*

### Added
- `handoff/` folder: getting-started guide (HTML + PDF), interactive project overview, infographic, 60-second showcase video and its Remotion source, test report with evidence, browser regression test for the greeting, MCP check script, sample career-page helper for offline demos, tool log, and this changelog. (the commit that adds `handoff/`)

## [0.1.0] (2026-12-07)

### Added (`d30fa5e`, "Job Bunny v0.1: desktop job-hunting companion", 80 files)
- Desktop widget with an animated SVG robot rabbit, speech bubbles, a chat panel, and greetings that depend on time away.
- Dashboard tabs: New jobs, Saved, Application drafts, Applied, Dismissed/rejected, Search history, AI activity, Preferences, Profile, Chat, Settings & integrations.
- Seven-step search pipeline: Opus plans; code collects, dedupes and verifies links; Sonnet extracts and screens; Opus scores; the top N are saved and never padded.
- Job sources: Remotive, Arbeitnow, Greenhouse/Lever/Ashby boards, USAJOBS, Adzuna, plus labelled sample fixtures for offline demos.
- Per-run budgets (tokens, dollars, time), cancellation, one search at a time, untrusted-posting wrapping, and schema-validated model output.
- Application drafting (cover letter, summary, "why this job", "about yourself", experience, skills, custom questions), grounded only in the profile, with `[NEEDS INFO]` gaps and explicit approval.
- Daily scheduled search (cron), JSON export, and delete-all-data.
- MCP server with 10 tools over stdio for Claude Desktop and Claude Code.
- Mock AI mode when no API key is set. 20 Vitest tests. Tauri 2 shell configuration (not compiled).
- `docs/DUET.md`: what Claude Duet does and doesn't support.

### Improved (`6013f01`, "Match clone command to the repository name")
- README quick-start clone command now uses the repository's name.

## Known issues (as of 2026-12-12)
- Not yet run against the live Claude API or live job boards. All verified behaviour is from demo/mock mode. *(test-report.md, Remaining issues 1–2)*
- Tauri desktop shell not yet compiled. *(README "What is and isn't verified")*
- In mock mode, scores follow list position, so an irrelevant sample job can rank #1. *(test-report.md Workflow B)*
- While the chat panel is open, the "search finished" message isn't shown. *(test-report.md Workflow C)*
- `GET /api/greeting` records a visit as a side effect, so every page reload counts as a visit.
- Dependencies are pinned to `"latest"`. `better-sqlite3` fails to build on networks that block nodejs.org unless `npm_config_nodedir` is set.
- The README quick-start's sample links (`example.com/jobs/N`) were not verified to load. Use `JOB_BUNNY_FIXTURE_BASE` with the local helper.
