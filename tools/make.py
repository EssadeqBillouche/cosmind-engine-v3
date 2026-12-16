#!/usr/bin/env python3
"""One command from video.js to a measured MP4.

  python3 tools/make.py videos/<id> [--quality preview|final] [--align] [--jobs 2] [--bed-gain dB, default -3]

  build → (align voice/voice.wav) → rebuild → frames → bed → mix → encode → delete frames → parity
The engine never generates a voice. With no voice/voice.wav yet, the preview is timed at the script's wpm estimate
and carries the sound bed only; the producer's ElevenLabs read is added with tools/voice.py align.
"""
import argparse, os, shutil, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('video'); ap.add_argument('--quality', default='preview'); ap.add_argument('--align', action='store_true'); ap.add_argument('--jobs', default='2'); ap.add_argument('--bed-gain', default=None)
a = ap.parse_args(); V = os.path.abspath(a.video); vid = os.path.basename(V)
def run(*c): print('$', ' '.join(c), flush=True); subprocess.run(c, check=True, cwd=ROOT)
py = sys.executable
run('node', 'tools/build.mjs', V); run(py, 'tools/capture.py', V, 'stills', '0')
if a.align: run(py, 'tools/voice.py', 'align', V); run('node', 'tools/build.mjs', V)
if not os.path.exists(os.path.join(V, 'voice', 'voice.wav')): print('no voice/voice.wav yet: bed-only preview at the wpm estimate', flush=True)
fdir = os.path.join(V, 'out', f'frames_{a.quality}'); shutil.rmtree(fdir, ignore_errors=True)
run(py, 'tools/capture.py', V, 'frames', '--quality', a.quality, '--jobs', a.jobs)
run(py, 'tools/bed.py', V); run(py, 'tools/mix.py', V, *(['--bed-gain', a.bed_gain] if a.bed_gain else []))
name = f'{vid}.mp4' if a.quality == 'final' else f'{vid}-preview.mp4'
run(py, 'tools/capture.py', V, 'encode', '--quality', a.quality, '--audio', os.path.join(V, 'audio', 'mix.wav'), '--name', name, '--crf', '20')
shutil.rmtree(fdir, ignore_errors=True)
run(py, 'tools/parity.py', V, os.path.join(V, 'out', name))
