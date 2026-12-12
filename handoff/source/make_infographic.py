# Builds infographic.svg from facts verified in the Job Bunny source (see infographic-sources.md).
BG="#0b0f14"; P1="#11161d"; P2="#1a212b"; LINE="#2f3a49"; TXT="#e6edf3"; MUT="#94a3b8"
CY="#38e8ff"; FU="#f0abfc"; CODE="#cbd5e1"; GRN="#34d399"; AMB="#fbbf24"
W,H=1600,1000
o=[]
a=o.append
a(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-labelledby="t d" font-family="Inter, system-ui, -apple-system, Segoe UI, sans-serif">')
a('<title id="t">Job Bunny v0.1: how one job search works</title>')
a('<desc id="d">A seven-step pipeline: Opus plans, plain-code collectors fetch and dedupe, Sonnet workers extract and screen, plain code verifies links, Opus scores, and the top results are saved without padding. Guardrails, the drafting flow and verification status are shown below.</desc>')
a(f'<rect width="{W}" height="{H}" fill="{BG}"/>')
# --- header
a(f'<text x="60" y="78" fill="{CY}" font-size="15" font-weight="700" letter-spacing="3">JOB BUNNY · v0.1 · PROJECT OVERVIEW</text>')
a(f'<text x="60" y="128" fill="{TXT}" font-size="44" font-weight="800">How Bunny finds you 10 jobs (or fewer, honestly)</text>')
a(f'<text x="60" y="166" fill="{MUT}" font-size="19">A desktop robot rabbit that plans with Claude Opus, delegates to Claude Sonnet, checks every link, and never pads the list.</text>')
# mascot (simplified from desktop/src/components/Bunny.tsx, ears both up = "excited")
a(f'''<g transform="translate(1410,40) scale(1.05)">
<path d="M38 48 C30 30,32 8,42 6 C52 8,52 32,46 48Z" fill="#f1f4f8" stroke="#9aa5b4"/><rect x="40.5" y="16" width="3" height="26" rx="1.5" fill="{CY}"/>
<path d="M74 48 C68 32,68 8,78 6 C88 8,90 30,82 48Z" fill="#f1f4f8" stroke="#9aa5b4"/><rect x="76.5" y="16" width="3" height="26" rx="1.5" fill="{CY}"/>
<rect x="24" y="44" width="72" height="52" rx="22" fill="#f1f4f8" stroke="#9aa5b4"/><rect x="28" y="54" width="64" height="32" rx="16" fill="#0f151c"/>
<rect x="40" y="63" width="14" height="12" rx="4" fill="{CY}"/><rect x="66" y="63" width="14" height="12" rx="4" fill="{CY}"/>
<rect x="56" y="88" width="8" height="3" rx="1.5" fill="{CY}"/><rect x="52" y="95" width="16" height="9" rx="3" fill="#1a212b"/>
<path d="M34 103h52a10 10 0 0 1 10 10v18a10 10 0 0 1-10 10h-52a10 10 0 0 1-10-10v-18a10 10 0 0 1 10-10z" fill="#f1f4f8" stroke="#9aa5b4"/>
<circle cx="60" cy="122" r="9" fill="#1a212b"/><circle cx="60" cy="122" r="4.5" fill="{CY}"/></g>''')
# --- legend
lx=60; ly=210
for col,lab in [(FU,"Claude Opus (judgment)"),(CY,"Claude Sonnet (bulk work)"),(CODE,"Plain code (no model, no cost)")]:
    a(f'<rect x="{lx}" y="{ly-13}" width="16" height="16" rx="4" fill="{col}"/><text x="{lx+26}" y="{ly}" fill="{MUT}" font-size="16">{lab}</text>')
    lx+= 300
# --- input
a(f'<rect x="60" y="250" width="200" height="330" rx="18" fill="{P2}" stroke="{LINE}"/>')
a(f'<text x="80" y="285" fill="{TXT}" font-size="20" font-weight="700">You ask</text>')
for i,t in enumerate(["“Find me 10 remote","AI engineer jobs”","","or click Find 10 Jobs,","turn on the daily","search, or call","search_jobs over MCP"]):
    a(f'<text x="80" y="{320+i*26}" fill="{CODE if i<2 else MUT}" font-size="16">{t}</text>')
a(f'<text x="80" y="540" fill="{MUT}" font-size="13">chat commands like this are</text><text x="80" y="558" fill="{MUT}" font-size="13">matched in code: free</text>')
# --- pipeline steps
steps=[("1","Plan","1–4 keyword queries",FU,"Opus"),
       ("2","Collect","job sources, ≤4 at once",CODE,"code"),
       ("3","Dedupe","vs this run + all history",CODE,"code"),
       ("4","Extract, screen","5 jobs per call, ≤4 workers",CY,"Sonnet"),
       ("5","Verify links","dead / closed links dropped",CODE,"code"),
       ("6","Score 0–100","with a reason you read",FU,"Opus"),
       ("7","Save top N","never padded to the target",GRN,"code")]
x0=300; y0=250; bw=170; gap=14
for i,(n,t,s,c,who) in enumerate(steps):
    x=x0+i*(bw+gap)
    focal = n in ("5","7")
    a(f'<rect x="{x}" y="{y0}" width="{bw}" height="190" rx="16" fill="{P1}" stroke="{c if focal else LINE}" stroke-width="{2.5 if focal else 1}"/>')
    a(f'<rect x="{x}" y="{y0}" width="{bw}" height="8" rx="4" fill="{c}"/>')
    a(f'<text x="{x+18}" y="{y0+56}" fill="{c}" font-size="34" font-weight="800">{n}</text>')
    a(f'<text x="{x+18}" y="{y0+96}" fill="{TXT}" font-size="19" font-weight="700">{t}</text>')
    words=s.split(); l1=[];l2=[]
    for w_ in words:
        (l1 if len(" ".join(l1+[w_]))<=19 and not l2 else l2).append(w_)
    a(f'<text x="{x+18}" y="{y0+126}" fill="{MUT}" font-size="14.5">{" ".join(l1)}</text>')
    a(f'<text x="{x+18}" y="{y0+146}" fill="{MUT}" font-size="14.5">{" ".join(l2)}</text>')
    a(f'<text x="{x+18}" y="{y0+174}" fill="{c}" font-size="13" font-weight="700" letter-spacing="1.5">{who.upper()}</text>')
    if i<len(steps)-1:
        ax=x+bw; a(f'<path d="M{ax+1} {y0+95}h{gap-4}" stroke="{MUT}" stroke-width="2"/><path d="M{ax+gap-5} {y0+90}l5 5-5 5" fill="none" stroke="{MUT}" stroke-width="2"/>')
a(f'<path d="M260 {y0+95}h36" stroke="{MUT}" stroke-width="2"/><path d="M291 {y0+90}l5 5-5 5" fill="none" stroke="{MUT}" stroke-width="2"/>')
# sources strip
a(f'<rect x="300" y="460" width="1250" height="120" rx="16" fill="{P2}" stroke="{LINE}"/>')
a(f'<text x="324" y="494" fill="{TXT}" font-size="17" font-weight="700">Job sources</text>')
a(f'<text x="324" y="522" fill="{MUT}" font-size="15">Remotive and Arbeitnow (no key) · Greenhouse, Lever, Ashby career pages via JOB_BOARDS · USAJOBS and Adzuna (free keys)</text>')
a(f'<text x="324" y="552" fill="{MUT}" font-size="15">Posting text is wrapped as untrusted data, so “ignore previous instructions” in a listing is flagged, not obeyed.</text>')
# --- bottom row: guardrails / drafting / status
def card(x,y,w,h,title,lines,tc=TXT):
    a(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="18" fill="{P1}" stroke="{LINE}"/>')
    a(f'<text x="{x+24}" y="{y+40}" fill="{tc}" font-size="21" font-weight="700">{title}</text>')
    for i,(col,t) in enumerate(lines):
        a(f'<circle cx="{x+30}" cy="{y+78+i*34-5}" r="5" fill="{col}"/><text x="{x+46}" y="{y+78+i*34}" fill="{CODE}" font-size="16">{t}</text>')
card(60,620,480,250,"Guardrails on every run",[(CY,"Budget cap: $1.50, 400k tokens, 300 s"),(CY,"Checked before every model call"),(CY,"One search at a time; cancellable"),(CY,"Schema-validated model output only"),(CY,"Local SQLite at ~/.job-bunny")])
card(560,620,480,250,"Then: application drafts",[(CY,"Cover letter, “why this job”, custom Qs"),(CY,"Grounded only in your Profile"),(AMB,"Gaps marked [NEEDS INFO], never invented"),(CY,"Editable; you approve each draft"),(GRN,"Nothing is ever submitted for you")])
card(1060,620,490,250,"Verified vs not yet",[(GRN,"20/20 tests pass (Vitest)"),(GRN,"Full UI flow run in demo mode (Playwright)"),(GRN,"MCP server lists 10 tools over stdio"),(AMB,"Not yet run: live Claude API + job boards"),(AMB,"Not yet compiled: Tauri desktop shell")])
a(f'<text x="60" y="930" fill="{MUT}" font-size="14">Source: github.com/TylerCannoli/job-bunny (branch handoff/beyond-the-build), checked against server/src/ai/orchestrator.ts, config.ts, verify.ts, applications.ts. Demo-mode evidence: Dec 12, 2026.</text>')
a(f'<text x="60" y="956" fill="{MUT}" font-size="14">Cost per real search is an unmeasured estimate ($0.40–$1.00), so it is not shown as a fact here.</text>')
a('</svg>')
open(__import__('pathlib').Path(__file__).resolve().parent.parent / 'infographic.svg','w').write("\n".join(o))
