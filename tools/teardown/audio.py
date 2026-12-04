import subprocess, re, json, sys, numpy as np, librosa
res = {}
for n in sys.argv[1:]:
    f = n + '.mp4'
    o = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', f, '-af', 'ebur128=peak=true:framelog=verbose', '-f', 'null', '-'], capture_output=True, text=True).stderr
    I = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', o)[-1]); LRA = float(re.findall(r'LRA:\s+([\d.]+) LU', o)[-1]); TP = float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', o)[-1])
    st = [float(x) for x in re.findall(r'S:\s*(-?[\d.]+)', o)]  # short-term 3 s (10 Hz)
    mom = np.array([float(x) for x in re.findall(r'M:\s*(-?[\d.]+)', o)])  # momentary 400 ms
    mom = mom[mom > -70]
    y, sr = librosa.load('audio/' + n + '.wav', sr=22050, mono=True)
    # 50 ms RMS envelope → dB; floor = level of the quietest 10 % of moments after the first second
    hop = int(sr * 0.05); rms = librosa.feature.rms(y=y, frame_length=hop * 2, hop_length=hop)[0]; db = 20 * np.log10(rms + 1e-9)
    act = db[20:]
    p10, p50, p95 = np.percentile(act, [10, 50, 95])
    silence_pct = float((act < p95 - 40).mean() * 100)
    onset = librosa.onset.onset_detect(y=y, sr=sr, units='time', backtrack=False)
    cent = librosa.feature.spectral_centroid(y=y, sr=sr)[0]
    # low band (<120 Hz) energy share: sub-bass hits / drones
    S = np.abs(librosa.stft(y, n_fft=2048, hop_length=512)) ** 2; freqs = librosa.fft_frequencies(sr=sr, n_fft=2048)
    low = S[freqs < 120].sum() / S.sum(); high = S[freqs > 6000].sum() / S.sum()
    dur = len(y) / sr
    res[n] = dict(dur=round(dur, 2), lufs=I, lra=LRA, true_peak=TP, floor_db_rel=round(p10 - p95, 1), median_rel=round(p50 - p95, 1), near_silence_pct=round(silence_pct, 1),
                  onsets_per_min=round(len(onset) / dur * 60, 1), centroid_hz=round(float(np.median(cent))), low_share_pct=round(float(low) * 100, 2), high_share_pct=round(float(high) * 100, 2))
    print(n, res[n], flush=True)
json.dump(res, open('audio/audio_metrics.json', 'w'), indent=1)
