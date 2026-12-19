"""Create a video, move one to the trash, put it back. Same file in both COSMIND repos (classic and v3).

The trash is <repo>/trash/ (git-ignored). Moving there is a rename: nothing is deleted, and Restore undoes it.
"""
import glob, json, os, re, subprocess, sys, threading, time, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VIDEOS, TRASH = os.path.join(ROOT, 'videos'), os.path.join(ROOT, 'trash')
CLASSIC = os.path.exists(os.path.join(ROOT, 'engine', 'tools', 'new_video.py'))
LOCK = threading.Lock()


class Refused(Exception):
    def __init__(self, msg, code=400): super().__init__(msg); self.code = code


def names(d): return os.listdir(d) if os.path.isdir(d) else []


def registry():
    if CLASSIC: subprocess.run([sys.executable, os.path.join(ROOT, 'engine', 'tools', 'registry.py')], cwd=ROOT, capture_output=True)


def create(title, notes):
    title = re.sub(r'\s+', ' ', str(title or '')).strip(); notes = str(notes or '').strip()
    # v3 writes the title into a JS template with {markers}, so those characters cannot pass through
    title = title.replace('`', "'"); title = re.sub(r'[{}\\]', '', title).strip()
    if not title: raise Refused('Write the title or question first.')
    if len(title) > 120: raise Refused('Keep the title under 120 characters.')
    if len(notes) > 5000: raise Refused('Keep the notes under 5,000 characters.')
    plain = unicodedata.normalize('NFKD', title).encode('ascii', 'ignore').decode().lower()
    slug = re.sub(r'[^a-z0-9]+', '-', plain.replace("'", '')).strip('-')[:48].strip('-') or 'video'
    with LOCK:
        # trashed numbers stay taken, so a restored video never collides with a new one
        n = max([int(d[:3]) for d in names(VIDEOS) + names(TRASH) if re.match(r'\d{3}-', d)], default=0) + 1
        vid = f'{n:03d}-{slug}'
        cmd = ([sys.executable, 'engine/tools/new_video.py', f'--slug={slug}', f'--number={n}', '--', title] if CLASSIC
               else [sys.executable, 'tools/new_video.py', vid, title])
        r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=60)
        path = os.path.join(VIDEOS, vid, 'video.json')
        if r.returncode or not os.path.isfile(path):
            raise Refused('The video could not be created: ' + ((r.stderr or r.stdout).strip().splitlines() or ['unknown error'])[-1], 500)
        phase = next(iter(json.load(open(path))['phases']))
        e = {'id': time.strftime('%Y%m%d-%H%M%S') + '-new', 'ts': time.strftime('%Y-%m-%d %H:%M:%S'), 'phase': phase, 'action': 'create',
             'text': f'New video: {title}' + (f'\n{notes}' if notes else ''), 'status': 'new'}
        with open(os.path.join(VIDEOS, vid, 'inbox.jsonl'), 'a') as f: f.write(json.dumps(e, ensure_ascii=False) + '\n')
    return {'id': vid}


def busy(vid):
    """True while a render, build or upload command is running on this video (Linux /proc)."""
    for p in glob.glob('/proc/[0-9]*/cmdline'):
        try: args = open(p, 'rb').read().decode(errors='ignore').split('\0')
        except OSError: continue
        if any(re.search(rf'(^|/)videos/{re.escape(vid)}(/|$)', a) for a in args) and re.search(r'python|node|ffmpeg|chrom', args[0]): return True
    return False


def check(vid, where, word):
    if not re.fullmatch(r'[A-Za-z0-9][\w.-]*', vid or '') or not os.path.isfile(os.path.join(where, vid, 'video.json')):
        raise Refused(f'No video called {vid} {word}.', 404)


def move(vid, src, dst, word):
    if os.path.lexists(os.path.join(dst, vid)): raise Refused(f'{vid} already exists {word}.', 409)
    os.makedirs(dst, exist_ok=True); os.rename(os.path.join(src, vid), os.path.join(dst, vid))


def trash(vid):
    with LOCK:
        check(vid, VIDEOS, 'here')
        if busy(vid): raise Refused('This video is being rendered right now. Try again when it is done.', 409)
        move(vid, VIDEOS, TRASH, 'in the trash')
        with open(os.path.join(TRASH, vid, '.trashed'), 'w') as f: f.write(str(time.time()))
        registry()
    return {'id': vid}


def restore(vid):
    with LOCK:
        check(vid, TRASH, 'in the trash'); move(vid, TRASH, VIDEOS, 'in your videos')
        try: os.remove(os.path.join(VIDEOS, vid, '.trashed'))
        except FileNotFoundError: pass
        registry()
    return {'id': vid}


def listing():
    out = []
    for vid in names(TRASH):
        d = os.path.join(TRASH, vid)
        try: title = json.load(open(os.path.join(d, 'video.json'))).get('title', vid)
        except (OSError, ValueError): continue
        try: when = float(open(os.path.join(d, '.trashed')).read())
        except (OSError, ValueError): when = os.path.getmtime(d)
        out.append({'id': vid, 'title': title, 'when': when})
    return sorted(out, key=lambda x: -x['when'])


def handle_post(h, path):
    """Answer /api/new, /api/video/<id>/trash and /api/trash/<id>/restore. False when the path is not ours."""
    t, r = re.fullmatch(r'/api/video/([\w.-]+)/trash', path), re.fullmatch(r'/api/trash/([\w.-]+)/restore', path)
    if not (t or r or path == '/api/new'): return False
    o = h.headers.get('Origin')
    if o and not re.fullmatch(r'https?://(127\.0\.0\.1|localhost)(:\d+)?', o):
        h.send_json({'error': 'Requests from other sites are refused.'}, 403); return True
    try:
        n = int(h.headers.get('Content-Length', 0) or 0)
        if not 0 <= n <= 65536: raise Refused('That message is too long.', 413)
        raw = h.rfile.read(n)
        if t: res = trash(t.group(1))
        elif r: res = restore(r.group(1))
        else:
            try: b = json.loads(raw or b'{}'); b['title']
            except (ValueError, TypeError, KeyError): raise Refused('Write the title or question first.')
            res = create(b['title'], b.get('notes'))
        h.send_json(res, 201 if path == '/api/new' else 200)
    except Refused as e: h.send_json({'error': str(e)}, e.code)
    except (OSError, subprocess.SubprocessError) as e: h.send_json({'error': f'It did not work: {e}'}, 500)
    return True
