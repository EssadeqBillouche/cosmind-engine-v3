#!/usr/bin/env python3
"""COSMIND v3 studio: a local web UI for the producer (standard library only).

  python3 ui/server.py [--port 4317]        then open http://127.0.0.1:4317

Shows every video in videos/: phases, what is waiting for the producer, media (previews, finals, contact sheets),
docs (script, shots, voice alignment, parity, publish kit) and the feedback history. Approve / Send note buttons append
to videos/<id>/inbox.jsonl; Claude reads the inbox (python3 tools/inbox.py), acts, logs the words verbatim in
feedback.md and marks the entry handled. The server listens on 127.0.0.1 only and serves files from videos/ and
assets/fonts/ only.
"""
import argparse, json, mimetypes, os, re, time, urllib.parse
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import manage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VIDEOS = os.path.join(ROOT, 'videos')
UI = os.path.join(ROOT, 'ui')
FONTS = os.path.join(ROOT, 'assets', 'fonts')
PHASES = ['00-idea', '01-script', '02-shots', '03-preview', '04-voice', '05-final', '06-publish', '07-retro']
SKIP_DIRS = {'build', 'node_modules', '__pycache__'}
KEEP_EXT = {'.mp4', '.mp3', '.jpg', '.jpeg', '.png', '.md', '.html', '.json', '.js', '.txt'}
mimetypes.add_type('text/markdown', '.md'); mimetypes.add_type('font/woff2', '.woff2'); mimetypes.add_type('text/javascript', '.js')


def kind(path):
    e = os.path.splitext(path)[1].lower()
    return {'.mp4': 'video', '.mp3': 'audio', '.jpg': 'image', '.jpeg': 'image', '.png': 'image'}.get(e, 'doc')


def phase_of(vid, rel):
    r = rel.lower()
    rules = [
        (r'^phases/00', '00-idea'), (r'^phases/01', '01-script'), (r'^phases/02', '02-shots'),
        (r'^video\.js$', '02-shots'), (r'^phases/06|thumb', '06-publish'), (r'retro', '07-retro'),
        (r'final|frame-review', '05-final'), (rf'^out/{re.escape(vid.lower())}\.mp4$', '05-final'),
        (r'^voice/|^aligned\.json$|^audio/.*\.mp3$', '04-voice'),
        (r'preview|^out/stills/|^qa/parity', '03-preview'),
    ]
    for pat, ph in rules:
        if re.search(pat, r): return ph
    return None


def list_files(vid):
    base = os.path.join(VIDEOS, vid); out = []
    for d, dirs, files in os.walk(base):
        rel_d = os.path.relpath(d, base)
        dirs[:] = sorted(x for x in dirs if x not in SKIP_DIRS and not x.startswith('frames_') and not x.startswith('.'))
        for f in files:
            rel = os.path.normpath(os.path.join(rel_d, f)).replace(os.sep, '/')
            ext = os.path.splitext(f)[1].lower()
            if ext not in KEEP_EXT: continue
            if rel.startswith('out/stills/') and f != 'contact.jpg': continue   # single stills: the contact sheet shows them
            if f in ('mix.json', 'parity.json'): continue
            st = os.stat(os.path.join(d, f))
            out.append({'path': rel, 'kind': kind(f), 'size': st.st_size, 'mtime': st.st_mtime, 'phase': phase_of(vid, rel)})
    out.sort(key=lambda x: -x['mtime'])
    return out


def read_json(p, default=None):
    try: return json.load(open(p))
    except Exception: return default


def inbox(vid):
    p = os.path.join(VIDEOS, vid, 'inbox.jsonl'); out = []
    if os.path.exists(p):
        for line in open(p):
            line = line.strip()
            if line:
                try: out.append(json.loads(line))
                except ValueError: pass
    return out


def videos():
    out = []
    for vid in sorted(os.listdir(VIDEOS)):
        j = read_json(os.path.join(VIDEOS, vid, 'video.json'))
        if not j: continue
        ph = j.get('phases', {})
        out.append({'id': vid, 'title': j.get('title', vid), 'created': j.get('created'), 'phases': ph,
                    'waiting': [k for k, v in ph.items() if v == 'awaiting-approval'],
                    'working': [k for k, v in ph.items() if v == 'in-progress'],
                    'inbox_new': sum(1 for e in inbox(vid) if e.get('status') == 'new')})
    return out


def safe_video(vid):
    return bool(re.fullmatch(r'[\w.-]+', vid or '')) and os.path.isfile(os.path.join(VIDEOS, vid, 'video.json'))


class H(BaseHTTPRequestHandler):
    server_version = 'CosmindStudio/1'

    def log_message(self, fmt, *a): pass

    def send_json(self, obj, code=200):
        b = json.dumps(obj).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b)))
        self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(b)

    def send_file(self, path):
        if not os.path.isfile(path): return self.send_error(404, 'Not found')
        size = os.path.getsize(path); ctype = mimetypes.guess_type(path)[0] or 'application/octet-stream'
        if ctype.startswith('text/') or ctype == 'application/json': ctype += '; charset=utf-8'
        rng = self.headers.get('Range'); start, end = 0, size - 1; code = 200
        m = re.match(r'bytes=(\d*)-(\d*)', rng or '')
        if m and size:
            if m.group(1): start = int(m.group(1)); end = int(m.group(2)) if m.group(2) else size - 1
            else: start = max(0, size - int(m.group(2) or 0))
            end = min(end, size - 1)
            if start > end: self.send_response(416); self.send_header('Content-Range', f'bytes */{size}'); self.end_headers(); return
            code = 206
        self.send_response(code); self.send_header('Content-Type', ctype); self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Length', str(end - start + 1)); self.send_header('Cache-Control', 'no-cache')
        if code == 206: self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        self.end_headers()
        if self.command == 'HEAD': return
        with open(path, 'rb') as f:
            f.seek(start); left = end - start + 1
            try:
                while left > 0:
                    chunk = f.read(min(1 << 20, left))
                    if not chunk: break
                    self.wfile.write(chunk); left -= len(chunk)
            except (BrokenPipeError, ConnectionResetError): pass

    def under(self, base, rel):
        p = os.path.realpath(os.path.join(base, rel))
        return p if p.startswith(os.path.realpath(base) + os.sep) else None

    def do_HEAD(self): self.do_GET()

    def do_GET(self):
        u = urllib.parse.urlparse(self.path); path = urllib.parse.unquote(u.path)
        if path in ('/', '/index.html'): return self.send_file(os.path.join(UI, 'index.html'))
        if path.startswith('/ui/'):
            p = self.under(UI, path[4:]); return self.send_file(p) if p else self.send_error(403)
        if path.startswith('/fonts/'):
            p = self.under(FONTS, path[7:]); return self.send_file(p) if p else self.send_error(403)
        if path.startswith('/f/'):
            p = self.under(VIDEOS, path[3:]); return self.send_file(p) if p else self.send_error(403)
        if path == '/api/videos': return self.send_json(videos())
        if path == '/api/trash': return self.send_json(manage.listing())
        m = re.fullmatch(r'/api/video/([\w.-]+)', path)
        if m:
            vid = m.group(1)
            if not safe_video(vid): return self.send_json({'error': f'No video called {vid}'}, 404)
            fb = os.path.join(VIDEOS, vid, 'feedback.md')
            return self.send_json({'id': vid, 'video': read_json(os.path.join(VIDEOS, vid, 'video.json'), {}),
                                   'feedback': open(fb).read() if os.path.exists(fb) else '', 'inbox': inbox(vid),
                                   'files': list_files(vid), 'phase_order': PHASES})
        self.send_error(404, 'Not found')

    def do_POST(self):
        if manage.handle_post(self, urllib.parse.urlparse(self.path).path): return
        m = re.fullmatch(r'/api/video/([\w.-]+)/inbox', urllib.parse.urlparse(self.path).path)
        if not m: return self.send_error(404)
        vid = m.group(1)
        if not safe_video(vid): return self.send_json({'error': f'No video called {vid}'}, 404)
        if self.headers.get('Origin') and not re.match(r'https?://(127\.0\.0\.1|localhost)(:\d+)?$', self.headers['Origin']):
            return self.send_json({'error': 'Requests from other sites are refused.'}, 403)
        try:
            body = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0)) or 0) or b'{}')
        except ValueError:
            return self.send_json({'error': 'The request was not valid JSON.'}, 400)
        action = body.get('action'); text = (body.get('text') or '').strip(); phase = body.get('phase')
        if action not in ('approve', 'note'): return self.send_json({'error': 'Action must be approve or note.'}, 400)
        if action == 'note' and not text: return self.send_json({'error': 'Write a note before sending it.'}, 400)
        if phase not in PHASES: return self.send_json({'error': 'Pick a phase for this message.'}, 400)
        e = {'id': time.strftime('%Y%m%d-%H%M%S') + f'-{int(time.time() * 1000) % 1000:03d}', 'ts': time.strftime('%Y-%m-%d %H:%M:%S'),
             'phase': phase, 'action': action, 'text': text or 'approve', 'status': 'new'}
        with open(os.path.join(VIDEOS, vid, 'inbox.jsonl'), 'a') as f: f.write(json.dumps(e, ensure_ascii=False) + '\n')
        self.send_json(e, 201)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--port', type=int, default=4317); a = ap.parse_args()
    srv = ThreadingHTTPServer(('127.0.0.1', a.port), H)
    print(f'COSMIND studio: http://127.0.0.1:{a.port}  (Ctrl+C to stop)', flush=True)
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
