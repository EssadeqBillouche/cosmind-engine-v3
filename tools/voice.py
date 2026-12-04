#!/usr/bin/env python3
"""Voice alignment. The engine never makes a voice: the read always comes from the producer's AI voice (ElevenLabs).

  python3 tools/voice.py align videos/<id> [--wav file]       the read → voice/voice.wav + aligned.json + voice/align.md

Alignment needs no speech recogniser: it finds the pauses in the read, maps the script's punctuation phrases onto them
(dynamic programming on expected vs measured times), then spreads each phrase's words by syllables. Phrase edges land
on real pauses, so every marker placed at the start of a phrase (where shots and chips usually sit) is exact.
Needs build/timeline.json (written by `capture.py … frames|stills`, or `node tools/build.mjs` + `capture.py … stills 0`).
"""
import argparse, json, os, re, subprocess, sys, wave
import numpy as np

SR = 48000
PAUSE = {',': 0.10, ';': 0.16, ':': 0.16, '.': 0.26, '!': 0.26, '?': 0.30, '…': 0.36}

def syllables(w):
    s = re.sub(r'[^a-z]', '', w.lower())
    if not s: return max(2, len(re.sub(r'\D', '', w)) * 0.9) if re.search(r'\d', w) else 1
    s = re.sub(r'(?:[^laeiouy]|ed|[^laeiouy]e)$', '', s); s = re.sub(r'^y', '', s)
    return max(1, len(re.findall(r'[aeiouy]{1,2}', s)))

def words_of(V):
    p = os.path.join(V, 'build', 'timeline.json')
    if not os.path.exists(p): sys.exit('no build/timeline.json — run: python3 tools/capture.py %s stills 0' % V)
    return [w['text'] for w in json.load(open(p))['words']]

def read_wav(p):
    a = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(a, np.float32)

def write_wav(p, x, sr=SR, ch=1):
    x = np.clip(x, -1, 1); os.makedirs(os.path.dirname(p), exist_ok=True)
    with wave.open(p, 'wb') as w:
        w.setnchannels(ch); w.setsampwidth(2); w.setframerate(sr); w.writeframes((x * 32767).astype('<i2').tobytes())

def pauses(x, min_pause=0.07):
    hop = int(SR * 0.01); n = len(x) // hop
    rms = np.sqrt(np.mean(x[:n * hop].reshape(n, hop) ** 2, 1) + 1e-12); db = 20 * np.log10(rms)
    loud = np.percentile(db, 95); speech = db > loud - 32
    idx = np.where(speech)[0]; s0, s1 = idx[0] * 0.01, (idx[-1] + 1) * 0.01
    out, i = [], idx[0]
    while i < idx[-1]:
        if not speech[i]:
            j = i
            while j < len(speech) and not speech[j]: j += 1
            if (j - i) * 0.01 >= min_pause: out.append((i * 0.01, j * 0.01))
            i = j
        else: i += 1
    return s0, s1, out

def align(V, wav):
    words = words_of(V); x = read_wav(wav); S, E, P = pauses(x)
    # phrases split after punctuation
    phrases, cur = [], []
    for i, w in enumerate(words):
        cur.append(i)
        if w[-1] in PAUSE or i == len(words) - 1: phrases.append(cur); cur = []
    syl = [sum(syllables(words[i]) for i in ph) for ph in phrases]
    gap = [PAUSE.get(words[ph[-1]][-1], 0) for ph in phrases]
    # expected boundary times: speech time ∝ syllables, plus nominal pauses, scaled to [S, E]
    tot = sum(syl) + sum(gap[:-1]) * 4.0
    acc, exp_b = 0.0, []
    for k in range(len(phrases) - 1):
        acc += syl[k] + gap[k] * 4.0; exp_b.append(S + (E - S) * (acc - gap[k] * 2.0) / tot)
    K, J = len(exp_b), len(P); MISS = 0.45
    mid = [(a + b) / 2 for a, b in P]
    INF = 1e9; D = np.full((K + 1, J + 1), INF); B = {}
    D[0, :] = 0
    for k in range(1, K + 1):
        for j in range(0, J + 1):
            best = (D[k - 1, j] + MISS, ('miss', j))               # boundary k-1 not on a pause
            if j > 0:
                for jj in range(0, j):
                    c = D[k - 1, jj] + abs(exp_b[k - 1] - mid[j - 1]) * (1 + 0.5 * (P[j - 1][1] - P[j - 1][0] < 0.12))
                    if c < best[0]: best = (c, ('hit', jj))
            D[k, j], B[(k, j)] = best
    j = int(np.argmin(D[K])); match = [None] * K
    for k in range(K, 0, -1):
        kind, jj = B[(k, j)]
        if kind == 'hit': match[k - 1] = j - 1; j = jj
    # phrase spans
    spans, t = [], S
    for k in range(len(phrases)):
        if k < K and match[k] is not None: end, nxt = P[match[k]]
        elif k < K:
            end = nxt = None
        else: end, nxt = E, E
        spans.append([t, end]); t = nxt
    # fill unmatched ends by syllable interpolation between known anchors
    for k in range(len(spans)):
        if spans[k][1] is None:
            j = k
            while spans[j][1] is None: j += 1
            a, b = spans[k][0], spans[j][1]; w = syl[k:j + 1]; c = a
            for m in range(k, j + 1):
                d = (b - a) * w[m - k] / sum(w); spans[m][0] = c; spans[m][1] = c + d; c += d
    out = []
    for ph, (a, b) in zip(phrases, spans):
        ws = [syllables(words[i]) for i in ph]; c = a
        for i, s in zip(ph, ws):
            d = (b - a) * s / sum(ws); out.append({'text': words[i], 't0': round(c, 3), 't1': round(c + d, 3)}); c += d
    json.dump({'source': os.path.relpath(wav, V), 'words': out}, open(os.path.join(V, 'aligned.json'), 'w'), indent=0)
    hits = sum(m is not None for m in match)
    rep = [f'# Voice alignment — {os.path.basename(V)}', '', f'- read: `{os.path.relpath(wav, V)}`, speech {S:.2f}–{E:.2f} s ({E - S:.1f} s)',
           f'- words: {len(words)} → {len(words) / (E - S) * 60:.0f} wpm', f'- phrases: {len(phrases)}; boundaries on a measured pause: {hits}/{K}; pauses found: {J}', '',
           '| # | start | end | phrase |', '|---|---|---|---|']
    rep += [f'| {k + 1} | {a:.2f} | {b:.2f} | {" ".join(words[i] for i in ph)} |' for k, (ph, (a, b)) in enumerate(zip(phrases, spans))]
    open(os.path.join(V, 'voice', 'align.md'), 'w').write('\n'.join(rep) + '\n')
    print(f'aligned {len(words)} words; {hits}/{K} phrase edges on pauses; speech {S:.2f}–{E:.2f} s -> {V}/aligned.json')

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('mode'); ap.add_argument('video'); ap.add_argument('--wav')
    a = ap.parse_args(); V = os.path.abspath(a.video)
    if a.mode != 'align': sys.exit('mode: align (the engine does not generate voices)')
    src = a.wav or os.path.join(V, 'voice', 'voice.wav')
    if a.wav:
        dst = os.path.join(V, 'voice', 'voice.wav'); os.makedirs(os.path.dirname(dst), exist_ok=True)
        lead = int(0.13 * SR); x = read_wav(a.wav); i0 = int(np.argmax(np.abs(x) > 0.01))
        write_wav(dst, np.concatenate([np.zeros(lead, np.float32), x[i0:]])); src = dst   # first word at 0.13 s, like his
    align(V, src)
