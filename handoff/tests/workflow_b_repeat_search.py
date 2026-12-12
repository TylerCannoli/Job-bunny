import asyncio, json, urllib.request
from playwright.async_api import async_playwright
import os
# Uses Playwright's bundled Chromium unless CHROME points to a browser binary.
LAUNCH = {'executable_path': os.environ['CHROME'], 'args': ['--no-sandbox']} if os.environ.get('CHROME') else {}
import pathlib
E = str(pathlib.Path(__file__).resolve().parent.parent / 'evidence') + '/'
def get(p): return json.load(urllib.request.urlopen('http://127.0.0.1:4747'+p))
async def main():
    before = len(get('/api/jobs'))
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH)
        c = await b.new_context(viewport={'width':1280,'height':800}, device_scale_factor=1.5)
        pg = await c.new_page()
        await pg.goto('http://localhost:1420/#/dashboard/jobs'); await pg.wait_for_timeout(1500)
        await pg.get_by_role('button', name='Find 10 Jobs').click()
        await pg.wait_for_selector('[role=status]', timeout=60000); await pg.wait_for_timeout(800)
        await pg.screenshot(path=E+'wfB-repeat-search-notice.png')
        await pg.goto('http://localhost:1420/#/dashboard/history'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=E+'wfB-history-two-runs.png')
        await b.close()
    s = get('/api/sessions')
    jobs = get('/api/jobs')
    act = get('/api/activity?limit=200')
    out = {'jobs_before_repeat': before, 'jobs_after_repeat': len(jobs),
           'sessions': [{k: x[k] for k in ('trigger','query','status','jobs_found','jobs_verified','input_tokens','output_tokens','estimated_cost_usd')} for x in s],
           'dead_link_job_saved': any(j['title'].startswith('Dead Link') for j in jobs),
           'all_saved_jobs_verified': all(j['verification_status']=='verified' for j in jobs),
           'verifier_lines': [a['detail'] for a in act if a['worker']=='verifier' and a['status']=='done']}
    print(json.dumps(out, indent=1))
asyncio.run(main())
