#!/usr/bin/env python3
"""Parity check: measure a render with the same teardown code used on the competitor and compare to his bands.

  python3 tools/parity.py videos/<id> [file.mp4]   → videos/<id>/qa/parity.json + parity.md

A metric is IN when it sits inside his p10–p90 band, NEAR when inside his min–max, OUT otherwise. Some metrics are
"direction" metrics (higher is fine, e.g. sharpness) — those are marked and only fail on the wrong side.
"""
import csv, glob, json, os, re, subprocess, sys
import numpy as np, pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V = os.path.abspath(sys.argv[1]); MP4 = sys.argv[2] if len(sys.argv) > 2 else sorted(glob.glob(os.path.join(V, 'out', '*.mp4')), key=os.path.getmtime)[-1]
QA = os.path.join(V, 'qa'); os.makedirs(QA, exist_ok=True)
base = json.load(open(os.path.join(ROOT, 'knowledge', 'competitor-baseline.json')))
csvp = os.path.join(QA, 'frames.csv')
subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'teardown', 'analyze.py'), MP4, csvp], check=True, capture_output=True)
d = pd.read_csv(csvp); dur = d.t.iloc[-1] + 1 / 30
# --- picture + motion (same formulas as teardown/summarize.py)
ev = (d.hist_d > 0.3) | (d.mad > 12); events, cur = [], None
for i, f in enumerate(ev):
    if f:
        if cur and i - cur[1] <= 9: cur[1] = i
        else: cur = [i, i]; events.append(cur)
ev_t = [round(d.t.iloc[a], 2) for a, b in events]; ev_len = [(b - a + 1) / 30 for a, b in events]; shots = np.diff([0] + ev_t + [dur])
cam = np.sqrt(d.pan_x.fillna(0) ** 2 + d.pan_y.fillna(0) ** 2) + d.zoom.fillna(0).abs() * 0.5; calm = ~ev; camm = cam[calm]
m = {'picture': dict(dur=dur, y_mean=d.y_mean.mean(), y_std=d.y_std.mean(), below16=d.below16.mean(), above235=d.above235.mean(), centre_edge=d.centre_edge.median(),
        sat=d.sat_mean.mean(), colorful=d.colorful.mean(), sat_px=d.sat_px.mean(), blue_share=d.blue_share.mean() * 100, warm_share=d.warm_share.mean() * 100,
        lap_var=d.lap_var.median(), edge_density=d.edge_density.mean(), noise=d.noise.median()),
     'motion': dict(transitions_per_min=len(events) / dur * 60, median_shot_s=float(np.median(shots)), transition_len_s=float(np.median(ev_len)) if ev_len else 0,
        first_transition_s=ev_t[0] if ev_t else None, cam_static_pct=float((camm < 0.0005).mean() * 100), cam_speed_p90=float(camm.quantile(0.9) * 30),
        zoom_frames_pct=float((d.zoom[calm].abs() > 0.002).mean() * 100), pan_frames_pct=float((np.sqrt(d.pan_x[calm] ** 2 + d.pan_y[calm] ** 2) > 0.0005).mean() * 100),
        moving_px=d.moving_px[calm].mean(), mad=d.mad[calm].mean())}
# --- looks (teardown/looks.py)
import cv2
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', MP4, '-vf', 'fps=6,scale=144:256', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True).stdout
fr = np.frombuffer(raw, np.uint8).reshape(-1, 256, 144, 3)[:, :170]; H = []
for f in fr:
    h = cv2.calcHist([cv2.cvtColor(f, cv2.COLOR_BGR2HSV)], [0, 1, 2], None, [12, 6, 6], [0, 180, 0, 256, 0, 256]); cv2.normalize(h, h, 1, 0, cv2.NORM_L1); H.append(h)
dd = np.array([cv2.compareHist(H[i - 6], H[i], cv2.HISTCMP_BHATTACHARYYA) for i in range(6, len(H))]); lev, i = [], 0
while i < len(dd):
    if dd[i] > 0.4: lev.append(round((i + 6) / 6, 1)); i += 6
    else: i += 1
gaps = np.diff([0] + lev + [len(fr) / 6])
m['looks'] = dict(look_changes_per_min=len(lev) / (len(fr) / 6) * 60, mean_look_s=float(np.mean(gaps)), longest_look_s=float(np.max(gaps)), first_change_s=lev[0] if lev else None)
# --- sound (teardown/audio.py)
o = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', MP4, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
if 'LUFS' in o:
    import librosa
    wav = os.path.join(QA, 'audio.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', MP4, '-ac', '1', '-ar', '22050', wav], check=True)
    y, sr = librosa.load(wav, sr=22050, mono=True); hop = int(sr * 0.05)
    rms = librosa.feature.rms(y=y, frame_length=hop * 2, hop_length=hop)[0]; db = 20 * np.log10(rms + 1e-9); act = db[20:]; p10, p50, p95 = np.percentile(act, [10, 50, 95])
    S = np.abs(librosa.stft(y, n_fft=2048, hop_length=512)) ** 2; fq = librosa.fft_frequencies(sr=sr, n_fft=2048)
    m['sound'] = dict(lufs=float(re.findall(r'I:\s+(-?[\d.]+) LUFS', o)[-1]), lra=float(re.findall(r'LRA:\s+([\d.]+) LU', o)[-1]), true_peak=float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', o)[-1]),
        floor_db_rel=p10 - p95, near_silence_pct=float((act < p95 - 40).mean() * 100), onsets_per_min=len(librosa.onset.onset_detect(y=y, sr=sr, units='time')) / (len(y) / sr) * 60,
        centroid_hz=float(np.median(librosa.feature.spectral_centroid(y=y, sr=sr)[0])), low_share_pct=float(S[fq < 120].sum() / S.sum() * 100), high_share_pct=float(S[fq > 6000].sum() / S.sum() * 100))
    os.remove(wav)
# --- script (timeline)
tl = json.load(open(os.path.join(V, 'build', 'timeline.json'))); W = tl['words']; text = ' '.join(w['text'] for w in W)
NUMW = r'\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|millions|billion|billions|third|half|quarter)\b|\d'
sent = [s for s in re.split(r'(?<=[.?!])\s+', text) if s.strip()]
m['script'] = dict(words=len(W), wpm=len(W) / (W[-1]['t1'] - W[0]['t0']) * 60, first_word_s=W[0]['t0'], numbers=len(re.findall(NUMW, text, re.I)),
                   questions=text.count('?'), words_per_sentence=len(W) / max(1, len(sent)))
fol = [e['t'] for e in tl['events'] if e['type'] == 'follow']
fmt = dict(follow_at_s=fol[0] if fol else None, follow_at_pct=fol[0] / dur * 100 if fol else None, follow_line=base['format']['follow_line'].lower().rstrip('.') in text.lower().replace('’', "'"),
           rehook=bool(re.search(r"here'?s where things get interesting", text, re.I)), explain=bool(re.search(r'let me explain', text, re.I)),
           captions='one word', title_chip=any(e['type'] == 'title' for e in tl['events']))
UP = {'lap_var', 'edge_density', 'colorful'}       # more detail / colour is not a defect
rows, score = [], {'IN': 0, 'NEAR': 0, 'OUT': 0}
for g, ms in m.items():
    for k, v in ms.items():
        b = base['groups'].get(g, {}).get(k)
        if b is None or v is None: continue
        st = 'IN' if b['p10'] <= v <= b['p90'] else 'NEAR' if b['min'] <= v <= b['max'] else 'OUT'
        if k in UP and v > b['p90']: st = 'IN'
        score[st] += 1; rows.append(dict(group=g, metric=k, ours=round(float(v), 3), his_median=b['median'], his_p10=b['p10'], his_p90=b['p90'], status=st))
json.dump(dict(file=os.path.relpath(MP4, V), score=score, format=fmt, rows=rows, events=ev_t), open(os.path.join(QA, 'parity.json'), 'w'), indent=1)
md = [f'# Parity vs competitor — {os.path.basename(V)}', '', f'File: `{os.path.relpath(MP4, V)}` · {dur:.2f} s', '',
      f"**{score['IN']} IN** (inside his p10–p90) · **{score['NEAR']} NEAR** (inside his min–max) · **{score['OUT']} OUT**", '',
      f"Format: follow line {'✓' if fmt['follow_line'] else '✗'} at {fmt['follow_at_s']:.1f} s ({fmt['follow_at_pct']:.0f} %, his median 46 %) · re-hook {'✓' if fmt['rehook'] else '✗'} · 'Let me explain' {'✓' if fmt['explain'] else '✗'} · title chip {'✓' if fmt['title_chip'] else '✗'}", '',
      '| group | metric | ours | his median | his p10–p90 | status |', '|---|---|---|---|---|---|']
md += [f"| {r['group']} | {r['metric']} | {r['ours']} | {r['his_median']} | {r['his_p10']} – {r['his_p90']} | {r['status']} |" for r in rows]
open(os.path.join(QA, 'parity.md'), 'w').write('\n'.join(md) + '\n'); os.remove(csvp)
print('\n'.join(md))
