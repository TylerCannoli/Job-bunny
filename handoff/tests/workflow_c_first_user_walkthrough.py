import asyncio
from playwright.async_api import async_playwright
import os
# Uses Playwright's bundled Chromium unless CHROME points to a browser binary.
LAUNCH = {'executable_path': os.environ['CHROME'], 'args': ['--no-sandbox']} if os.environ.get('CHROME') else {}
import pathlib
HERE = pathlib.Path(__file__).resolve().parent.parent
G = str(HERE / 'screenshots') + '/'
REC = str(HERE / 'evidence' / 'recordings') + '/'
UI='http://localhost:1420/'
async def pause(pg, ms=900): await pg.wait_for_timeout(ms)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH)
        # ---------------- widget ----------------
        w = await b.new_context(viewport={'width':400,'height':600}, device_scale_factor=2, timezone_id='America/Chicago',
                                record_video_dir=REC+'widget', record_video_size={'width':800,'height':1200})
        wp = await w.new_page()
        await wp.add_init_script("document.addEventListener('DOMContentLoaded',()=>document.body.style.background='#1f2a36')")
        await wp.goto(UI+'#/widget'); await wp.wait_for_selector('.speech-bubble'); await pause(wp,1800)
        await wp.screenshot(path=G+'01-first-greeting.png')
        await wp.get_by_role('button', name='Job Bunny is').first.click(); await pause(wp,1200)
        await wp.screenshot(path=G+'02-chat-suggestions.png')
        inp = wp.get_by_label('Message Job Bunny')
        await inp.type('Find me 10 remote AI engineer jobs', delay=45); await pause(wp,500)
        await wp.get_by_role('button', name='Send').click(); await pause(wp,1500)
        await wp.screenshot(path=G+'03-chat-search-started.png')
        await pause(wp,2500)
        await wp.get_by_role('button', name='Close chat').click(); await pause(wp,2000)
        await wp.screenshot(path=G+'04-widget-search-done.png')
        await pause(wp,1500)
        await w.close()
        # ---------------- dashboard ----------------
        d = await b.new_context(viewport={'width':1280,'height':800}, device_scale_factor=1.5, timezone_id='America/Chicago',
                                record_video_dir=REC+'dash', record_video_size={'width':1280,'height':800})
        dp = await d.new_page()
        await dp.goto(UI+'#/dashboard/jobs'); await dp.wait_for_selector('li'); await pause(dp,1800)
        await dp.screenshot(path=G+'05-dashboard-new-jobs.png')
        await dp.get_by_role('button', name='Forward Deployed Engineer (Sample)').click(); await pause(dp,1500)
        await dp.screenshot(path=G+'06-job-detail.png')
        await dp.get_by_role('button', name='Draft answer').click(); await pause(dp,1800)
        await dp.mouse.wheel(0,600); await pause(dp,800)
        await dp.screenshot(path=G+'07-draft-needs-info.png')
        # fill the profile with dummy data
        await dp.goto(UI+'#/dashboard/profile'); await pause(dp,1200)
        async def field(label, value, textarea=False):
            loc = dp.locator('label', has_text=label).locator('textarea' if textarea else 'input').first
            await loc.fill(value)
        await field('Full name','Alex Rivera (sample)')
        await field('Headline','Information Systems senior · AI engineering')
        await field('Location','Fayetteville, AR')
        await dp.locator('label', has_text='Summary').locator('textarea').fill('Senior building small AI agent tools in Python and TypeScript.')
        await dp.locator('label', has_text='Skills').locator('textarea').fill('Python, TypeScript, SQL, Claude API')
        await pause(dp,600)
        await dp.screenshot(path=G+'08-profile-filled.png')
        await dp.get_by_role('button', name='Save profile').click(); await pause(dp,1200)
        # back to job, draft again
        await dp.goto(UI+'#/dashboard/jobs'); await dp.wait_for_selector('li'); await pause(dp,800)
        await dp.get_by_role('button', name='Forward Deployed Engineer (Sample)').click(); await pause(dp,1000)
        await dp.get_by_role('button', name='Draft answer').click(); await pause(dp,1800)
        await dp.mouse.wheel(0,900); await pause(dp,800)
        ta = dp.get_by_label('Draft text').first
        await ta.click(); await ta.press('End'); await ta.type(' Edited by me before approving.', delay=25); await pause(dp,500)
        await dp.get_by_role('button', name='Approve', exact=True).first.click(); await pause(dp,1500)
        await dp.screenshot(path=G+'09-draft-approved.png')
        await dp.mouse.wheel(0,-2000); await pause(dp,500)
        await dp.get_by_role('button', name='Mark applied').click(); await pause(dp,1200)
        await dp.screenshot(path=G+'10-marked-applied.png')
        await dp.goto(UI+'#/dashboard/applied'); await pause(dp,1500)
        await dp.screenshot(path=G+'11-applied-tab.png')
        await dp.goto(UI+'#/dashboard/activity'); await pause(dp,1800)
        await dp.screenshot(path=G+'12-activity-log.png')
        await dp.goto(UI+'#/dashboard/history'); await pause(dp,1500)
        await dp.screenshot(path=G+'13-search-history.png')
        await dp.goto(UI+'#/dashboard/settings'); await pause(dp,1500)
        await dp.screenshot(path=G+'14-settings.png')
        await d.close(); await b.close()
asyncio.run(main())
