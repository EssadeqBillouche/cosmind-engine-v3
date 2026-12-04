import pandas as pd, numpy as np, json, glob, os
out = {}
for p in sorted(glob.glob('data/*.csv')):
    n = os.path.basename(p)[:-4]; d = pd.read_csv(p); dur = d.t.iloc[-1] + 1 / 30
    ev = (d.hist_d > 0.3) | (d.mad > 12)
    # transition events: runs of flagged frames merged across gaps < 0.3 s
    events = []; cur = None
    for i, f in enumerate(ev):
        if f:
            if cur and i - cur[1] <= 9: cur[1] = i
            else:
                cur = [i, i]; events.append(cur)
    ev_t = [round(d.t.iloc[a], 2) for a, b in events]
    ev_len = [(b - a + 1) / 30 for a, b in events]
    shots = np.diff([0] + ev_t + [dur])
    cam = np.sqrt(d.pan_x.fillna(0) ** 2 + d.pan_y.fillna(0) ** 2) + d.zoom.fillna(0).abs() * 0.5
    calm = ~ev
    camm = cam[calm]
    static = float((camm < 0.0005).mean() * 100)
    out[n] = dict(
        dur=round(dur, 2), y_mean=round(d.y_mean.mean(), 1), y_std=round(d.y_std.mean(), 1), y_p1=round(d.y_p1.mean(), 1), y_p99=round(d.y_p99.mean(), 1),
        below16=round(d.below16.mean(), 1), above235=round(d.above235.mean(), 2), centre_edge=round(d.centre_edge.median(), 2),
        sat=round(d.sat_mean.mean(), 1), colorful=round(d.colorful.mean(), 1), sat_px=round(d.sat_px.mean(), 1),
        blue_share=round(d.blue_share.mean() * 100, 1), warm_share=round(d.warm_share.mean() * 100, 1),
        rgb=[round(d.r.mean(), 1), round(d.g.mean(), 1), round(d.b.mean(), 1)],
        lap_var=round(d.lap_var.median(), 1), edge_density=round(d.edge_density.mean(), 2), noise=round(d.noise.median(), 2),
        transitions=len(events), transitions_per_min=round(len(events) / dur * 60, 1), mean_shot_s=round(float(np.mean(shots)), 2), median_shot_s=round(float(np.median(shots)), 2),
        longest_shot_s=round(float(np.max(shots)), 2), transition_len_s=round(float(np.median(ev_len)) if ev_len else 0, 2), first_transition_s=ev_t[0] if ev_t else None,
        cam_static_pct=round(static, 1), cam_speed_p50=round(float(camm.median() * 30), 4), cam_speed_p90=round(float(camm.quantile(0.9) * 30), 4),
        zoom_frames_pct=round(float((d.zoom[calm].abs() > 0.002).mean() * 100), 1), pan_frames_pct=round(float((np.sqrt(d.pan_x[calm] ** 2 + d.pan_y[calm] ** 2) > 0.0005).mean() * 100), 1),
        moving_px=round(d.moving_px[calm].mean(), 1), local_motion=round(float(d.local[calm].mean() * 30), 4), mad=round(d.mad[calm].mean(), 2),
        events=ev_t)
json.dump(out, open('summary.json', 'w'), indent=1)
cols = ['dur','y_mean','y_std','below16','above235','centre_edge','sat','colorful','blue_share','warm_share','lap_var','edge_density','noise','transitions_per_min','median_shot_s','cam_static_pct','cam_speed_p90','moving_px','mad']
print(pd.DataFrame(out).T[cols].to_string())
