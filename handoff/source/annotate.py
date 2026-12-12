# Adds numbered callouts to real screenshots. Originals are kept; annotated copies get an "-annotated" suffix.
from PIL import Image, ImageDraw, ImageFont
import os, pathlib
os.chdir(pathlib.Path(__file__).resolve().parent.parent)  # run from anywhere
F=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',30)
AMB=(251,191,36)
def ann(src, boxes):
    im=Image.open(f'screenshots/{src}').convert('RGB'); d=ImageDraw.Draw(im)
    for n,(x0,y0,x1,y1) in enumerate(boxes,1):
        d.rounded_rectangle((x0-6,y0-6,x1+6,y1+6),radius=10,outline=AMB,width=5)
        cx,cy=x0-6,y0-6
        d.ellipse((cx-24,cy-24,cx+24,cy+24),fill=AMB)
        d.text((cx,cy),str(n),fill=(11,15,20),font=F,anchor='mm')
    im.save(f'screenshots/{src[:-4]}-annotated.png')
ann('05-dashboard-new-jobs.png',[(24,130,334,184),(1818,126,1862,156),(860,200,975,226),(1503,168,1862,210)])
ann('07-draft-needs-info.png',[(746,662,914,712),(436,788,1700,868)])
ann('09-draft-approved.png',[(438,456,1700,640),(566,662,670,700),(1550,420,1640,444)])
ann('02-chat-suggestions.png',[(166,300,652,595),(157,787,643,851)])
