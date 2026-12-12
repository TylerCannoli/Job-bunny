# Prompts and briefs behind the visuals

The handout asks to keep the original source and prompts so someone else can adapt the work. Here they are.

## The request that started all of it
Tyler's instruction to Claude (Claude app, Dec 12, 2026, about 3:48 a.m. Central), with the assignment HTML attached:
> "using the job-bunny repo in my github complete this. Do whatever you can without asking permissions I am going to bed. Afterwards review your work then edit, then review from a fresh view and edit again."

Because Tyler was asleep, Claude couldn't ask him the clarifying questions the handout recommends. It answered them from the repository, the README and earlier project notes, as recorded below. **Tyler should check these answers.** If any are wrong, the overview's audience and wording should change.

## Infographic brief (Part 1A)
> Use the current source of `TylerCannoli/job-bunny` (branch `handoff/beyond-the-build`). Make an editable SVG overview infographic for a classmate or developer picking the project up. Show the 7-step search pipeline in order, coloured by who does each step, using the app's own activity-log colours: Opus = fuchsia, Sonnet = cyan, plain code = grey. Add three cards: guardrails, application drafting, and verified vs. not yet verified. Ground every label in the code (orchestrator.ts, config.ts, verify.ts, applications.ts). Don't state the unmeasured cost estimate as fact. Follow the diagram-design skill's rules: about 4/10 density, 9 nodes or fewer per row, accent on 1–2 focal nodes. Palette from `desktop/tailwind.config.js`.

Built as code (`make_infographic.py`), so labels can be edited and re-rendered. Fact-check notes:
| Label | Source |
|---|---|
| "1–4 keyword queries" | `SearchPlan.queries .min(1).max(4)` |
| "≤4 at once", "≤4 workers" | `MAX_WORKERS` default 4 |
| "5 jobs per call" | `chunk(..., 5)` in the normalize step |
| "dead / closed links dropped" | `verify.ts` 404/410 and `CLOSED_PATTERNS`. Only `verified` links are kept. |
| "never padded" | `.slice(0, target)` over verified jobs only. Observed 8/10 and 1/10. |
| "$1.50, 400k tokens, 300 s" | `config.ts` defaults |
| "10 MCP tools" | `evidence/mcp-stdio-check.txt` |

## Overview clarifying questions (Part 1B), answered from project context
| Question the handout says to ask first | Answer used |
|---|---|
| Who will use it? | A classmate or developer who wants to run Job Bunny for their own search and help take it live. |
| What purpose and decisions does it support? | "Can I try this today?" and "What has to happen before it's trustworthy live?" |
| What current information should it show? | Purpose, the 7-step pipeline, status by capability (verified / built-unverified / planned), limitations, next steps. |
| Which controls would help? | A pipeline stepper (learn the flow), a status filter (find what's unverified), a try-it checklist (do it), and a text/visual toggle (format comparison). |
| What's still unknown? | Live API behaviour and cost, live job-board behaviour, the Tauri build, and whether example.com sample links verify. |
| Look and feel to match | The real dashboard: graphite background (#0b0f14), cyan accent (#38e8ff), Inter, left sidebar, rounded cards, and the same colours per worker type. Real screenshots are embedded. |

## Video brief (Part 3)
> 60 seconds, 1080p, 6 scenes: problem → meet Bunny → real chat recording → pipeline reveal → real dashboard recording → result with an honest status line. Readable captions on every scene. Use only real recordings for product footage. Don't claim live-API results.
