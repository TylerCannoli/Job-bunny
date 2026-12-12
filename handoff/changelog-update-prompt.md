# Keeping the changelog up to date

Run this whenever you merge work or before a demo. It takes about 5 minutes.

## 1. Collect the evidence (copy and paste; macOS/Linux or Git Bash on Windows)

```bash
# commits since the last changelog update (change the date or tag)
SINCE="2026-12-12"
git log --since="$SINCE" --date=short --format='%h %ad %s%n%b' --stat > /tmp/changes.txt
# current test status
npm test 2>&1 | grep -E "Tests|Test Files" >> /tmp/changes.txt
```

## 2. Prompt (paste into Claude together with `/tmp/changes.txt` and the current `changelog.md`)

> You are updating `changelog.md` for Job Bunny. Use ONLY the git log, diff stats and test output I pasted. Do not describe anything they don't show.
>
> 1. Add a new section at the top: `## [Unreleased] on <branch> (<today's date>)`, or a version number if I give one.
> 2. Sort each commit into **Added**, **Improved**, **Fixed** or **Known issues**. One plain-English line per user-visible change, then the short commit hash in parentheses. Merge commits that are the same change.
> 3. Skip commits that only touch formatting, comments or the handoff docs, unless they change what a user sees.
> 4. If a commit message is ambiguous, write the entry anyway and add `(?) REVIEW:` with what is unclear. Don't guess.
> 5. Update **Known issues**: remove an issue only if a commit clearly fixes it, and cite that commit. Add issues only if the pasted material shows them, for example a failing test.
> 6. Return the full updated `changelog.md` and nothing else.

## 3. Check before committing
- [ ] Every new line has a commit hash, or a `REVIEW:` flag that you resolved by hand.
- [ ] The test count matches what `npm test` printed.
- [ ] No feature is described as "working live" unless it was run with a real API key and live sources.
- [ ] Commit with: `git commit -m "Update changelog"`.
