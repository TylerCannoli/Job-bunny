#!/usr/bin/env python3
# Job Bunny demo helper: serves stand-in "career pages" so demo-mode link checks pass offline.
# Usage: python3 sample-career-pages.py 8099   then start Job Bunny with
#   JOB_BUNNY_FIXTURE=1 JOB_BUNNY_FIXTURE_BASE=http://127.0.0.1:8099/jobs npm run dev
# Local stand-in for employer career pages (same behaviour as the repo's test server):
# /jobs/<n> -> 200 HTML, /jobs/dead -> 404
import http.server, sys
class H(http.server.BaseHTTPRequestHandler):
    def _go(self, body=True):
        if self.path.endswith('/dead'):
            self.send_response(404); self.end_headers(); body and self.wfile.write(b'not found'); return
        self.send_response(200); self.send_header('content-type','text/html'); self.end_headers()
        body and self.wfile.write(b'<html><body><h1>Apply now (sample career page)</h1></body></html>')
    def do_GET(self): self._go()
    def do_HEAD(self): self._go(False)
    def log_message(self,*a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
