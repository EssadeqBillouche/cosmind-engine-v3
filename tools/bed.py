#!/usr/bin/env python3
"""Procedural sound bed in the competitor's style, driven by the timeline (no music licence needed).

  python3 tools/bed.py videos/<id> [--key 49] [--seed 1]   → videos/<id>/audio/bed.wav (stereo, 48 kHz)

Layers (all measured in the teardown): a sub-bass drone (20–90 Hz) under everything; held pad tones near 470/880 Hz that
change chord on section shots; a soft whoosh on every shot change; risers under counters ({counter}) and {sfx:riser};
impacts on {sfx:impact}; airy whooshes on {sfx:whoosh}; a pop when the Follow pill is tapped; a sparkle on {share}.
"""
import argparse, json, os, wave
import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000

def bp(x, lo, hi, order=2): return sosfilt(butter(order, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
def lp(x, f, order=2): return sosfilt(butter(order, f, 'lowpass', fs=SR, output='sos'), x)
def hp(x, f, order=2): return sosfilt(butter(order, f, 'highpass', fs=SR, output='sos'), x)
def env(n, a, r):
    e = np.ones(n); A = max(1, int(a * SR)); R = max(1, int(r * SR))
    e[:A] = np.linspace(0, 1, A) ** 2; e[-R:] *= np.linspace(1, 0, R) ** 2; return e

def place(buf, x, t, pan=0.0, gain=1.0):
    i = int(t * SR)
    if i < 0: x = x[-i:]; i = 0
    n = min(len(x), buf.shape[1] - i)
    if n <= 0: return
    buf[0, i:i + n] += x[:n] * gain * np.sqrt(0.5 * (1 - pan)); buf[1, i:i + n] += x[:n] * gain * np.sqrt(0.5 * (1 + pan))

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('video'); ap.add_argument('--key', type=float, default=49.0); ap.add_argument('--seed', type=int, default=1)
    a = ap.parse_args(); V = os.path.abspath(a.video); R = np.random.default_rng(a.seed)
    tl = json.load(open(os.path.join(V, 'build', 'timeline.json'))); ev = tl['events']; shots = tl['shots']
    dur = shots[-1]['t1']; N = int(dur * SR) + SR; t = np.arange(N) / SR
    buf = np.zeros((2, N))
    # 1 · sub drone: two sines a fifth apart + low noise, slow breathing
    f0 = a.key
    drone = 0.55 * np.sin(2 * np.pi * f0 * t) + 0.3 * np.sin(2 * np.pi * f0 * 1.5 * t + 1) + 0.25 * np.sin(2 * np.pi * f0 * 2 * t + 2)
    drone += 2.2 * lp(R.standard_normal(N), 90)
    drone *= 0.75 + 0.25 * np.sin(2 * np.pi * t / 7.3)
    drone *= np.minimum(1, t / 0.08) * np.minimum(1, (dur + 0.6 - t) / 0.8).clip(0, 1)
    place(buf, drone, 0, 0, 0.1)
    # 2 · pad: held tones that change per section (each section starts at a 'section' shot)
    chords = [[466.2, 698.5, 880.0], [440.0, 659.3, 880.0], [392.0, 587.3, 932.3], [415.3, 622.3, 830.6]]
    sect = [0.0] + [s['t0'] for s in shots[1:] if s['index'] % 3 == 0] + [dur + 1]
    for k in range(len(sect) - 1):
        a0, a1 = sect[k], min(dur + 0.6, sect[k + 1] + 0.5); n = int((a1 - a0) * SR)
        if n <= 0: continue
        tt = np.arange(n) / SR; x = np.zeros(n)
        for j, f in enumerate(chords[k % len(chords)]):
            vib = 1 + 0.003 * np.sin(2 * np.pi * (0.21 + 0.07 * j) * tt + j)
            x += np.sin(2 * np.pi * f * np.cumsum(vib) / SR) * (0.5 if j else 0.8) + 0.2 * np.sin(2 * np.pi * f * 2.003 * tt)
        x = lp(x, 2600) * env(n, 0.5, 0.6)
        place(buf, x, a0, -0.3 + 0.6 * (k % 2), 0.018)
    # 3 · air bed: very soft band-limited noise so there is never true silence
    air = bp(R.standard_normal(N), 1200, 5000) * (0.6 + 0.4 * np.sin(2 * np.pi * t / 5.1)); place(buf, air, 0, 0, 0.006)
    # 4 · shot-change whooshes
    def whoosh(d=0.42, lo=500, hi=3500, peak=0.7):
        n = int(d * SR); x = R.standard_normal(n); x = bp(x, lo, hi); e = np.exp(-((np.arange(n) / n - peak) / 0.22) ** 2); return x * e
    for s in shots[1:]: place(buf, whoosh(), s['t0'] - 0.3, R.uniform(-0.5, 0.5), 0.05)
    # 5 · cues
    def riser(d):
        n = int(d * SR); tt = np.arange(n) / SR; f = 600 + 500 * (tt / d) ** 1.5
        x = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.5 * np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR)
        x = x * (tt / d) ** 1.2 + 0.6 * bp(R.standard_normal(n), 2000, 7000) * (tt / d) ** 3; return x * env(n, 0.02, 0.08)
    def impact():
        n = int(1.2 * SR); tt = np.arange(n) / SR; f = 34 + 30 * np.exp(-tt * 9)
        x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 3.2) + 0.5 * lp(R.standard_normal(n), 1800) * np.exp(-tt * 18); return x
    def pop():
        n = int(0.09 * SR); tt = np.arange(n) / SR; return np.sin(2 * np.pi * (1800 - 900 * tt / 0.09) * tt) * np.exp(-tt * 55)
    def sparkle():
        n = int(0.8 * SR); tt = np.arange(n) / SR; x = np.zeros(n)
        for j, f in enumerate([1568, 2093, 2637, 3136]): x += np.sin(2 * np.pi * f * tt) * np.exp(-np.maximum(0, tt - j * 0.07) * 7) * (tt > j * 0.07)
        return x
    for e in ev:
        ty, arg, at = e['type'], e.get('arg', ''), e['t']
        if ty == 'sfx' and arg == 'impact': place(buf, impact(), at, 0, 0.55)
        elif ty == 'sfx' and arg == 'whoosh': place(buf, whoosh(0.8, 300, 6000, 0.75), at - 0.6, 0, 0.12)
        elif ty == 'sfx' and arg == 'riser': place(buf, riser(1.3), at, 0, 0.05)
        elif ty == 'counter': place(buf, riser(1.6), at, 0.2, 0.045)
        elif ty == 'follow': place(buf, pop(), at + 1.1, 0, 0.35)
        elif ty == 'share': place(buf, sparkle(), at, 0.3, 0.08)
        elif ty in ('chip', 'title') and arg != '-': place(buf, pop(), at, -0.2, 0.12)
    buf = buf[:, :int((dur + 0.0) * SR)]
    out = os.path.join(V, 'audio', 'bed.wav'); os.makedirs(os.path.dirname(out), exist_ok=True)
    pk = np.abs(buf).max(); buf = buf * (0.7 / pk) if pk > 0.7 else buf
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((buf.T.clip(-1, 1) * 32767).astype('<i2').tobytes())
    print('bed ->', out, f'{buf.shape[1] / SR:.2f} s')

if __name__ == '__main__':
    main()
