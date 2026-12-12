import base64, io, pathlib
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parent.parent
def jpg(png, box, w):
    im = Image.open(ROOT / 'screenshots' / png).convert('RGB')
    if box: im = im.crop(box)
    im.thumbnail((w, w * 2)); b = io.BytesIO(); im.save(b, 'JPEG', quality=78); return base64.b64encode(b.getvalue()).decode()
t=open(ROOT / 'source' / 'overview.template.html').read()
mascot='''<svg width="40" height="50" viewBox="0 0 120 150" aria-hidden="true"><path d="M38 48C30 30 32 8 42 6c10 2 10 26 4 42Z" fill="#eef2f6"/><rect x="40.5" y="16" width="3" height="26" rx="1.5" fill="#38e8ff"/><path d="M74 48c-6-16-6-40 4-42 10 2 12 24 4 42Z" fill="#eef2f6" transform="rotate(68 78 49)"/><rect x="24" y="44" width="72" height="52" rx="22" fill="#eef2f6"/><rect x="28" y="54" width="64" height="32" rx="16" fill="#0f151c"/><rect x="40" y="63" width="14" height="12" rx="4" fill="#38e8ff"/><rect x="66" y="63" width="14" height="12" rx="4" fill="#38e8ff"/><rect x="52" y="95" width="16" height="9" rx="3" fill="#2b3442"/><path d="M34 103h52a10 10 0 0 1 10 10v18a10 10 0 0 1-10 10H34a10 10 0 0 1-10-10v-18a10 10 0 0 1 10-10z" fill="#eef2f6"/><circle cx="60" cy="122" r="5" fill="#38e8ff"/></svg>'''
t=t.replace('__MASCOT__',mascot).replace('__WIDGET__',jpg('04-widget-search-done.png',(40,690,800,1200),440)).replace('__JOBS__',jpg('05-dashboard-new-jobs.png',None,900))
t=t.replace("['Daily scheduled search','unver','The schedule toggle and cron field work in the UI. A scheduled run firing at its set time was not observed.']",
            "['Daily scheduled search','unver','Turning the schedule on and off is covered by an API test. A run actually firing at its scheduled time was not observed.']")
t=t.replace('</head>','<noscript><style>#fmt-vis{display:block!important}</style></noscript>\n</head>')
open(ROOT / 'overview.html','w').write(t)
print(len(t))
