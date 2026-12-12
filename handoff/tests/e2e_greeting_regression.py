"""
Regression test: Bunny's time-away greeting (Job Bunny widget).

Seeds the local database so the last visit was 10 days ago, opens the widget in a
real browser, and checks that:
  1. the widget asks the server for a greeting exactly once per page load, and
  2. the speech bubble shows a "week" line (both ears up) plus the new-jobs count,
     not a "same day" line.

Usage: python3 e2e_greeting_regression.py <db_path> <screenshot_path> [ui_url]
Exit code 0 = pass, 1 = fail. Requires the dev server + UI to be running.
"""
import asyncio, sqlite3, sys, datetime as dt
from playwright.async_api import async_playwright
import os
# Uses Playwright's bundled Chromium unless CHROME points to a browser binary.
LAUNCH = {'executable_path': os.environ['CHROME'], 'args': ['--no-sandbox']} if os.environ.get('CHROME') else {}

WEEK_LINES = ["Long time no see! I've been busy.", "A whole week! I've been holding down the fort.",
              "There you are. I kept the lights on and the listings warm."]
SAME_DAY_LINES = ["Back already? I respect the hustle.", "Twice in one day. Someone's motivated.", "You again! Good. I had thoughts."]

db, shot = sys.argv[1], sys.argv[2]
ui = sys.argv[3] if len(sys.argv) > 3 else "http://localhost:1420/#/widget"

def seed_last_visit(days_ago: int):
    ts = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=days_ago)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    c = sqlite3.connect(db)
    c.execute("INSERT INTO settings(key,value,updated_at) VALUES('last_visit',?,?) "
              "ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at", (ts, ts))
    c.commit(); c.close()
    return ts

async def main():
    seeded = seed_last_visit(10)
    calls = []
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH)
        ctx = await b.new_context(viewport={"width": 380, "height": 560}, device_scale_factor=2, timezone_id="America/Chicago")
        pg = await ctx.new_page()
        pg.on("request", lambda r: calls.append(r.url) if "/api/greeting" in r.url else None)
        await pg.goto(ui)
        await pg.wait_for_selector(".speech-bubble", timeout=10000)
        await pg.wait_for_timeout(800)
        await pg.evaluate("document.body.style.background='#1f2a36'")
        text = (await pg.inner_text(".speech-bubble")).strip()
        await pg.screenshot(path=shot)
        await b.close()
    week = any(text.startswith(l) for l in WEEK_LINES)
    same = any(text.startswith(l) for l in SAME_DAY_LINES)
    print(f"seeded last_visit = {seeded} (10 days ago)")
    print(f"/api/greeting requests on one page load = {len(calls)}")
    print(f"bubble text = {text!r}")
    checks = {"exactly one greeting request": len(calls) == 1,
              "week-bucket line shown": week and not same,
              "new-jobs count mentioned": "while you were gone" in text}
    for k, v in checks.items(): print(("PASS " if v else "FAIL ") + k)
    ok = all(checks.values()); print("RESULT:", "PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)

asyncio.run(main())
