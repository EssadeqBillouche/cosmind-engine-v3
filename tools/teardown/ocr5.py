# Caption transcript: recognition-only OCR of the fixed caption line on every 2nd frame (15 Hz). Consecutive
# identical reads collapse into one word event.
import cv2, json, re, sys
from rapidocr_onnxruntime import RapidOCR
e = RapidOCR()
norm = lambda s: re.sub(r"^[^\w']+|[^\w'?!,.%]+$", '', s.strip()).strip()
for path in sys.argv[1:]:
    n = path[:-4]; cap = cv2.VideoCapture(path); fps = cap.get(cv2.CAP_PROP_FPS); imgs, ts = [], []; i = 0
    while cap.grab():
        if i % 2 == 0: _, f = cap.retrieve(); imgs.append(f[700:768, 90:486]); ts.append(round(i / fps, 3))
        i += 1
    reads = []
    for k in range(0, len(imgs), 64):
        r = e.text_recognizer(imgs[k:k + 64])[0]
        reads += [(t, norm(x[0]) if x[1] > 0.5 else '') for t, x in zip(ts[k:k + 64], r)]
    words = []; last = None; blank = 0
    for t, w in reads:
        if not w: blank += 1; continue
        key = re.sub(r'[^\w]', '', w.lower())
        if key and (key != last or blank > 3): words.append([t, w]); last = key
        blank = 0
    json.dump({'reads': reads, 'words': words}, open(f'ocr/{n}.dense.json', 'w'))
    print(n, len(words), flush=True)
