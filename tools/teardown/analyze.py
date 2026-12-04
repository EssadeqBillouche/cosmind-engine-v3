# Per-frame picture + motion metrics for every frame of a video (30 fps). Frames are normalised to 576x1024 (the
# competitor's delivery size) before measuring, so sharpness/texture compare like for like.
import cv2, numpy as np, sys, json, csv, os
path, out = sys.argv[1], sys.argv[2]
cap = cv2.VideoCapture(path); fps = cap.get(cv2.CAP_PROP_FPS)
W, H = 576, 1024
prev_small = prev_hist = None
rows = []
yy, xx = np.mgrid[0:H, 0:W]
centre = ((xx - W / 2) ** 2 / (W * 0.25) ** 2 + (yy - H / 2) ** 2 / (H * 0.25) ** 2) < 1
edge = (xx < W * 0.12) | (xx > W * 0.88) | (yy < H * 0.08) | (yy > H * 0.92)
i = 0
while True:
    ok, f = cap.read()
    if not ok: break
    if f.shape[1] != W: f = cv2.resize(f, (W, H), interpolation=cv2.INTER_AREA)
    ycc = cv2.cvtColor(f, cv2.COLOR_BGR2YCrCb); Y = ycc[..., 0].astype(np.float32)
    hsv = cv2.cvtColor(f, cv2.COLOR_BGR2HSV); Hh, S, V = hsv[..., 0], hsv[..., 1].astype(np.float32), hsv[..., 2]
    b, g, r = [c.astype(np.float32) for c in cv2.split(f)]
    rg, yb = r - g, 0.5 * (r + g) - b
    colorful = np.sqrt(rg.std() ** 2 + yb.std() ** 2) + 0.3 * np.sqrt(rg.mean() ** 2 + yb.mean() ** 2)
    lap = cv2.Laplacian(Y, cv2.CV_32F)
    edges = cv2.Canny(Y.astype(np.uint8), 60, 150)
    # noise: median absolute of high-pass residual in flat areas
    blur = cv2.GaussianBlur(Y, (0, 0), 1.0); hp = Y - blur
    flat = np.abs(lap) < 4
    noise = float(np.median(np.abs(hp[flat]))) * 1.4826 if flat.any() else 0
    sat_mask = S > 40
    hue = Hh[sat_mask].astype(np.float32) * 2  # degrees
    hist = cv2.calcHist([hsv], [0, 1], None, [30, 16], [0, 180, 0, 256]); cv2.normalize(hist, hist, 1, 0, cv2.NORM_L1)
    small = cv2.resize(Y, (144, 256), interpolation=cv2.INTER_AREA)
    row = dict(f=i, t=round(i / fps, 4), y_mean=float(Y.mean()), y_std=float(Y.std()), y_p1=float(np.percentile(Y, 1)), y_p50=float(np.median(Y)),
               y_p99=float(np.percentile(Y, 99)), below16=float((Y < 16).mean() * 100), above235=float((Y > 235).mean() * 100),
               centre_edge=float(Y[centre].mean() / max(1.0, Y[edge].mean())), sat_mean=float(S.mean()), sat_p90=float(np.percentile(S, 90)),
               colorful=float(colorful), r=float(r.mean()), g=float(g.mean()), b=float(b.mean()),
               blue_share=float(((hue > 180) & (hue < 260)).mean()) if hue.size else 0.0, warm_share=float(((hue < 60) | (hue > 330)).mean()) if hue.size else 0.0,
               sat_px=float(sat_mask.mean() * 100), lap_var=float(lap.var()), edge_density=float((edges > 0).mean() * 100), noise=noise)
    if prev_small is not None:
        row['mad'] = float(np.abs(small - prev_small).mean())
        row['hist_d'] = float(cv2.compareHist(prev_hist, hist, cv2.HISTCMP_BHATTACHARYYA))
        flow = cv2.calcOpticalFlowFarneback(prev_small.astype(np.uint8), small.astype(np.uint8), None, 0.5, 3, 15, 3, 5, 1.2, 0)
        fx, fy = flow[..., 0], flow[..., 1]
        mag = np.sqrt(fx ** 2 + fy ** 2)
        # global affine (pan + zoom) by least squares on a grid
        ys, xs = np.mgrid[0:256:8, 0:144:8]; u = fx[::8, ::8].ravel(); v = fy[::8, ::8].ravel()
        X = np.stack([np.ones(xs.size), xs.ravel() - 72, ys.ravel() - 128], 1)
        cu, *_ = np.linalg.lstsq(X, u, rcond=None); cv_, *_ = np.linalg.lstsq(X, v, rcond=None)
        resid = np.sqrt((u - X @ cu) ** 2 + (v - X @ cv_) ** 2)
        scale = 256 / 1024  # flow px at 256 tall → fraction of frame height per frame
        row.update(flow_mag=float(mag.mean() / 256), pan_x=float(cu[0] / 256), pan_y=float(cv_[0] / 256), zoom=float((cu[1] + cv_[2]) / 2),
                   rot=float((cv_[1] - cu[2]) / 2), local=float(np.median(resid) / 256), moving_px=float((mag > 0.5).mean() * 100))
    prev_small, prev_hist = small, hist
    rows.append(row); i += 1
keys = sorted({k for r in rows for k in r}, key=lambda k: list(rows[-1].keys()).index(k) if k in rows[-1] else 0)
with open(out, 'w', newline='') as fh:
    w = csv.DictWriter(fh, fieldnames=list(rows[-1].keys())); w.writeheader(); [w.writerow(r) for r in rows]
print(path, i, 'frames')
