#!/usr/bin/env python3
"""Capture frames of a built video page and encode them.

  python3 tools/capture.py videos/<id> frames  [--quality preview|final] [--jobs 2] [--start S --end E]
  python3 tools/capture.py videos/<id> stills t1 t2 …  [--quality …]   → videos/<id>/out/stills/tXX.XX.png
  python3 tools/capture.py videos/<id> encode  [--quality …] [--audio mix.wav] [--name out.mp4] [--crf 18]

Frames are PNG screenshots of the page (WebGL canvas + DOM overlay) after window.__seek(t). Deterministic: the same
t gives the same pixels. Headless Chromium with SwiftShader (no GPU needed).
"""
import argparse, functools, http.server, json, os, subprocess, sys, threading
from concurrent.futures import ProcessPoolExecutor

SIZES = {'preview': (540, 960), 'final': (1080, 1920)}

def serve(directory):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=directory))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv

def open_page(p, url, w, h):
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox'])
    pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=1)
    pg.on('console', lambda m: m.type == 'error' and print('console:', m.text, file=sys.stderr))
    pg.goto(url); pg.wait_for_function('window.__ready || window.__error', timeout=300000)
    err = pg.evaluate('window.__error || null')
    if err: raise SystemExit('page error: ' + err)
    return b, pg

def shoot(job):
    vdir, quality, frames, outdir, names = job
    from playwright.sync_api import sync_playwright
    w, h = SIZES[quality]; srv = serve(os.path.join(vdir, 'build'))
    with sync_playwright() as p:
        b, pg = open_page(p, f'http://127.0.0.1:{srv.server_address[1]}/index.html?quality={quality}', w, h)
        for f, name in zip(frames, names):
            t = f / 30 if isinstance(f, int) else f
            pg.evaluate(f'window.__seek({t})')
            pg.locator('#root').screenshot(path=os.path.join(outdir, name), type='png')
        b.close()
    srv.shutdown(); return len(frames)

def duration(vdir, quality):
    from playwright.sync_api import sync_playwright
    w, h = SIZES[quality]; srv = serve(os.path.join(vdir, 'build'))
    with sync_playwright() as p:
        b, pg = open_page(p, f'http://127.0.0.1:{srv.server_address[1]}/index.html?quality={quality}', w, h)
        d = pg.evaluate('window.__duration'); tl = pg.evaluate('JSON.stringify({words: window.__timeline.words, shots: window.__timeline.shots, events: window.__timeline.events})')
        b.close()
    srv.shutdown()
    open(os.path.join(vdir, 'build', 'timeline.json'), 'w').write(tl)
    return d

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('video'); ap.add_argument('mode'); ap.add_argument('times', nargs='*', type=float)
    ap.add_argument('--quality', default='preview'); ap.add_argument('--jobs', type=int, default=2); ap.add_argument('--start', type=float); ap.add_argument('--end', type=float)
    ap.add_argument('--audio'); ap.add_argument('--name'); ap.add_argument('--crf', type=int, default=18)
    a = ap.parse_args(); V = os.path.abspath(a.video)
    fdir = os.path.join(V, 'out', f'frames_{a.quality}'); os.makedirs(fdir, exist_ok=True)
    if a.mode == 'stills':
        sd = os.path.join(V, 'out', 'stills'); os.makedirs(sd, exist_ok=True); duration(V, a.quality)
        shoot((V, a.quality, list(a.times), sd, [f't{t:06.2f}.png' for t in a.times])); print(len(a.times), 'stills ->', sd); return
    if a.mode == 'frames':
        d = duration(V, a.quality); n = int(round(d * 30))
        lo = int(round((a.start or 0) * 30)); hi = min(n, int(round(a.end * 30)) if a.end else n)
        todo = list(range(lo, hi)); chunks = [todo[i::a.jobs] for i in range(a.jobs)]
        with ProcessPoolExecutor(a.jobs) as ex:
            done = sum(ex.map(shoot, [(V, a.quality, c, fdir, [f'f{f:05d}.png' for f in c]) for c in chunks if c]))
        json.dump({'duration': d, 'frames': n}, open(os.path.join(fdir, 'meta.json'), 'w'))
        print(done, 'frames ->', fdir, f'(duration {d:.2f} s)'); return
    if a.mode == 'encode':
        meta = json.load(open(os.path.join(fdir, 'meta.json'))); name = a.name or f'{os.path.basename(V)}-{a.quality}.mp4'
        out = os.path.join(V, 'out', name)
        cmd = ['ffmpeg', '-y', '-v', 'error', '-framerate', '30', '-i', os.path.join(fdir, 'f%05d.png')]
        if a.audio: cmd += ['-i', a.audio]
        cmd += ['-frames:v', str(meta['frames']), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', str(a.crf), '-pix_fmt', 'yuv420p']
        if a.audio: cmd += ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest']
        subprocess.run(cmd + ['-movflags', '+faststart', out], check=True); print('->', out); return
    raise SystemExit('mode: frames | stills | encode')

if __name__ == '__main__':
    main()
