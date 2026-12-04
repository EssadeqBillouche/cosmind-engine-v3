#!/usr/bin/env python3
"""Mix voice + bed and master to delivery spec.

  python3 tools/mix.py videos/<id> [--voice voice/voice.wav] [--bed audio/bed.wav] [--duck 3] [--bed-gain 0]

Ducks the bed under the voice (side-chain on the voice envelope), keeps the bed loud enough that there is no silence
(competitor floor ≈ −14 dB under the peaks, LRA ≈ 2.5 LU), then two-pass loudnorm to −14 LUFS, true peak ≤ −1 dBTP.
Writes audio/mix.wav and prints the measured values.
"""
import argparse, json, os, re, subprocess, wave
import numpy as np
from scipy.signal import butter, sosfilt
SR = 48000

def load(p, ch):
    a = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(a, np.float32).reshape(-1, ch).T.astype(np.float64)

def measure(p):
    o = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return dict(lufs=float(re.findall(r'I:\s+(-?[\d.]+) LUFS', o)[-1]), lra=float(re.findall(r'LRA:\s+([\d.]+) LU', o)[-1]), tp=float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', o)[-1]))

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('video'); ap.add_argument('--voice'); ap.add_argument('--bed'); ap.add_argument('--duck', type=float, default=4.0); ap.add_argument('--bed-gain', type=float, default=-3.0)
    a = ap.parse_args(); V = os.path.abspath(a.video)
    vp = a.voice or os.path.join(V, 'voice', 'voice.wav'); b = load(a.bed or os.path.join(V, 'audio', 'bed.wav'), 2)
    v = load(vp, 1)[0] if os.path.exists(vp) else np.zeros(b.shape[1])
    if not v.any(): print('no voice yet: bed only')
    n = b.shape[1]; v = np.pad(v, (0, max(0, n - len(v))))[:n]
    # voice polish: gentle high-pass + presence lift, then compression-ish normalisation of phrase peaks
    v = sosfilt(butter(2, 80, 'highpass', fs=SR, output='sos'), v)
    v = v + 0.25 * sosfilt(butter(2, [2500, 6000], 'bandpass', fs=SR, output='sos'), v)
    e = np.sqrt(sosfilt(butter(1, 8, 'lowpass', fs=SR, output='sos'), v ** 2).clip(0)); e /= max(1e-9, np.percentile(e, 99))
    if v.any():
        v = v / (0.6 + 0.4 * np.sqrt(np.clip(e, 0.05, 1)))
        v = v / max(1e-9, np.percentile(np.abs(v), 99.9)) * 0.6
    duck = 10 ** (-a.duck * np.clip(e * 2.5, 0, 1) / 20)
    # section dynamics (competitor LRA ≈ 2.5 LU): the bed swells on the hook, the re-hook and the close, sits lower between
    tl = json.load(open(os.path.join(V, 'build', 'timeline.json'))); tt = np.arange(n) / SR; auto = np.full(n, -2.5)
    sh = {s['name']: s for s in tl['shots']}; names = [s['name'] for s in tl['shots']]
    lifts = [(0, tl['shots'][1]['t1'] if len(names) > 1 else 3)]
    lifts += [(s['t0'] - 0.3, s['t0'] + 2.5) for s in tl['shots'] if s['name'] in ('rehook',)] + [(tl['shots'][-1]['t0'], tt[-1] + 1)]
    for a0, a1 in lifts: auto = np.maximum(auto, 3.0 * np.clip(np.minimum((tt - a0) / 0.4, (a1 - tt) / 0.6), 0, 1) - 2.5 * (1 - np.clip(np.minimum((tt - a0) / 0.4, (a1 - tt) / 0.6), 0, 1)))
    mix = b * 10 ** ((a.bed_gain + auto) / 20) * duck + v[None, :] * 10 ** (np.where(auto > 0, 0.0, -2.5) / 20)
    tmp = os.path.join(V, 'audio', 'mix_pre.wav'); out = os.path.join(V, 'audio', 'mix.wav')
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix.T / max(1, np.abs(mix).max()) * 32767 * 0.98).astype('<i2').tobytes())
    o = subprocess.run(['ffmpeg', '-hide_banner', '-i', tmp, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
    m = json.loads(o[o.rindex('{'):o.rindex('}') + 1])
    af = (f"loudnorm=I=-14:TP=-1.5:LRA=7:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:"
          f"measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-af', af, '-ar', str(SR), out], check=True); os.remove(tmp)
    r = measure(out); json.dump(r, open(os.path.join(V, 'audio', 'mix.json'), 'w')); print('mix ->', out, r)

if __name__ == '__main__':
    main()
