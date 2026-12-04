import cv2, numpy as np, json, sys, subprocess, glob, os
res = {}
for p in sorted(glob.glob('sf_*.mp4') + glob.glob('cm_*.mp4')):
    n = p[:-4]
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-vf', 'fps=6,scale=144:256', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True).stdout
    fr = np.frombuffer(raw, np.uint8).reshape(-1, 256, 144, 3)
    fr = fr[:, :170]            # above the caption strip (captions would count as changes)
    H = []
    for f in fr:
        h = cv2.calcHist([cv2.cvtColor(f, cv2.COLOR_BGR2HSV)], [0, 1, 2], None, [12, 6, 6], [0, 180, 0, 256, 0, 256]); cv2.normalize(h, h, 1, 0, cv2.NORM_L1); H.append(h)
    d = [cv2.compareHist(H[i - 6], H[i], cv2.HISTCMP_BHATTACHARYYA) for i in range(6, len(H))]
    d = np.array(d); dur = len(fr) / 6
    ev = []; i = 0
    while i < len(d):
        if d[i] > 0.4: ev.append(round((i + 6) / 6, 1)); i += 6
        else: i += 1
    gaps = np.diff([0] + ev + [dur])
    res[n] = dict(look_changes=len(ev), look_changes_per_min=round(len(ev) / dur * 60, 1), mean_look_s=round(float(np.mean(gaps)), 2), longest_look_s=round(float(np.max(gaps)), 1),
                  change_1s_mean=round(float(d.mean()), 3), first_change_s=ev[0] if ev else None, times=ev)
    print(n, {k: v for k, v in res[n].items() if k != 'times'}, flush=True)
json.dump(res, open('looks.json', 'w'), indent=1)
