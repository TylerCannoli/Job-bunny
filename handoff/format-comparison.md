# Same information, two formats

The assignment asks for a text version and a visual or interactive version of the same project information, kept from different rounds, plus a comparison.

## Round 1: text summary (written first, from the README and source)

> Job Bunny v0.1 is a desktop job-search companion built with TypeScript, React and SQLite. A search runs seven steps. Opus plans and scores, Sonnet extracts fields, and plain code collects, dedupes and checks links. At most the requested number of verified jobs is saved, and the list is never padded. Drafts use only the user's profile and mark gaps as [NEEDS INFO]. Verified in demo mode: 20/20 tests, the full UI flow and 10 MCP tools. Not yet verified: live Claude API calls, live job boards and the compiled Tauri app.

(83 words. The same paragraph is the "Text summary" tab in `overview.html`.)

## Round 2: visual (`infographic.svg`)
A one-screen diagram of the 7-step pipeline, colour-coded by who does each step (Opus, Sonnet or plain code), plus three cards: guardrails, drafting, and verified vs. not yet.

## Round 3: interactive (`overview.html`)
A pipeline stepper, a status table filterable by Verified / Built-unverified / Planned, a try-it checklist, and a text/visual toggle.

## Comparison

Three questions a new teammate would ask, and where each format answers them:

| Question | Text summary | Infographic | Interactive overview |
|---|---|---|---|
| "Which steps cost money?" | Answerable, but you have to read the whole sentence and work it out | **Fastest**: the colours give it away at a glance | Fast: click through the steps or read the legend |
| "Has it been run against the real API?" | **Fast**: it's the last sentence | Fast: bottom-right card, amber dots | **Fastest and most complete**: the "Built, unverified" filter shows all 5 unverified items with the reason for each |
| "How do I try it?" | Not answered | Not answered | **Answered**: an 8-item checklist with commands |

**What each one left out.**
- The text version drops *how* things connect (it has no order of steps beyond the sentence) and all setup instructions.
- The infographic drops the reasons behind each status. It says "not yet run" but not why it matters.
- The interactive overview is the most complete, but it is long, and a reader who doesn't click the stepper never sees the step details.

**Best context for each.**
- *Text*: a commit message, a README intro, or the first paragraph of an email to a reviewer. It is copy-pasteable and searchable.
- *Infographic*: a slide, a poster, or the first 10 seconds of the video. It's for someone deciding whether to care.
- *Interactive*: the person actually picking the project up. They need the status detail and the steps to try it, and they'll spend 5 minutes, not 10 seconds.

**Practical takeaway.** The same verified facts were reused in all three (and in the video's closing chips). Writing the text version first made the visuals faster to build, because it had already settled what was true.
