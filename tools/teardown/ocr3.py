import cv2, numpy as np, json, sys
from rapidocr_onnxruntime import RapidOCR
e = RapidOCR()
def mask(f): return (cv2.cvtColor(f[688:778], cv2.COLOR_BGR2GRAY) > 200)
for path in sys.argv[1:]:
    n = path[:-4]; cap = cv2.VideoCapture(path); fps = cap.get(cv2.CAP_PROP_FPS)
    words, labels = [], []; i = 0; prev = None; last_read = None; ocr_calls = 0
    while True:
        ok, f = cap.read()
        if not ok: break
        m = mask(f)
        if prev is not None:
            stable = np.logical_xor(m, prev).mean() < 0.002
            new = last_read is None or np.logical_xor(m, last_read).mean() > 0.006
            if stable and new and m.mean() > 0.002:
                r, _ = e(f[688:778]); ocr_calls += 1; last_read = m
                w = ' '.join(x[1] for x in (r or []) if float(x[2]) > 0.55 and 86 < (x[0][0][0] + x[0][1][0]) / 2 < 490)
                if w and (not words or words[-1][1] != w): words.append([round(i / fps, 3), w])
        prev = m
        if i % int(fps * 3) == 0:
            r, _ = e(f); labels.append([round(i / fps, 2), [[x[1], int(x[0][0][1])] for x in (r or []) if float(x[2]) > 0.6]])
        i += 1
    json.dump({'words': words, 'labels': labels, 'frames': i, 'ocr_calls': ocr_calls}, open(f'ocr/{n}.json', 'w'))
    print(n, len(words), 'words', ocr_calls, 'calls', flush=True)
