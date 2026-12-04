#!/usr/bin/env python3
"""Rebuild knowledge/competitor-baseline.json from the teardown data in knowledge/competitor/data (competitor = sf_*).
Each metric gets median, p10, p90, min, max over the competitor's videos. parity.py compares a render to these bands."""
import json, os, numpy as np
D = os.path.join(os.path.dirname(__file__), '..', 'knowledge', 'competitor', 'data')
L = lambda n: json.load(open(os.path.join(D, n)))
summ, looks, audio, scripts = L('summary.json'), L('looks.json'), L('audio_metrics.json'), L('scripts.json')
ids = sorted(k for k in summ if k.startswith('sf_'))
PICK = {
  'picture': (summ, ['dur', 'y_mean', 'y_std', 'below16', 'above235', 'centre_edge', 'sat', 'colorful', 'sat_px', 'blue_share', 'warm_share', 'lap_var', 'edge_density', 'noise']),
  'motion': (summ, ['transitions_per_min', 'median_shot_s', 'transition_len_s', 'first_transition_s', 'cam_static_pct', 'cam_speed_p90', 'zoom_frames_pct', 'pan_frames_pct', 'moving_px', 'mad']),
  'looks': (looks, ['look_changes_per_min', 'mean_look_s', 'longest_look_s', 'first_change_s']),
  'sound': (audio, ['lufs', 'lra', 'true_peak', 'floor_db_rel', 'near_silence_pct', 'onsets_per_min', 'centroid_hz', 'low_share_pct', 'high_share_pct']),
  'script': (scripts, ['words', 'wpm', 'first_word_s', 'numbers', 'questions', 'words_per_sentence']),
}
out = {'source': 'competitor teardown (sf_* videos), measured with tools/teardown', 'videos': ids, 'groups': {}}
for g, (src, keys) in PICK.items():
    out['groups'][g] = {}
    for k in keys:
        v = np.array([src[i][k] for i in ids if i in src and src[i].get(k) is not None], float)
        if not len(v): continue
        out['groups'][g][k] = dict(median=round(float(np.median(v)), 4), p10=round(float(np.percentile(v, 10)), 4), p90=round(float(np.percentile(v, 90)), 4),
                                   min=round(float(v.min()), 4), max=round(float(v.max()), 4), n=int(len(v)))
# format facts from the script teardown that are not numbers in the json
out['format'] = {
  'follow_line': "By the way, this page is all about space, so if you're not into that, don't follow.",
  'follow_at_pct': {'median': 46, 'note': 'median 28 s of ~61 s'},
  'rehook': "But here's where things get interesting (11/14)",
  'explain': 'Let me explain (7/14)',
  'closers': {'imagine': 5, 'open_fear': 5, 'share_tag': 2},
  'captions': 'one word at a time, white Poppins ExtraBold + drop shadow, centred at ~70 % height',
  'labels': 'blue chips with offset shadow, big ticking counters, HUD brackets, + Follow → ✓ Following pill',
}
p = os.path.join(os.path.dirname(__file__), '..', 'knowledge', 'competitor-baseline.json'); json.dump(out, open(p, 'w'), indent=1)
for g in out['groups']:
    print(g, {k: (v['median'], v['p10'], v['p90']) for k, v in out['groups'][g].items()})
