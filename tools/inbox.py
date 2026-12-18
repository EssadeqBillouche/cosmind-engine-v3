#!/usr/bin/env python3
"""The producer's inbox from the studio UI (ui/server.py).

  python3 tools/inbox.py                      list new messages in every video
  python3 tools/inbox.py --all                list every message
  python3 tools/inbox.py --done VIDEO ID [--reply "what was done"]   mark one handled

Claude's routine: list → act on each message (log the words verbatim in feedback.md like a chat reply) → --done.
"""
import argparse, json, os, sys

VIDEOS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'videos')


def load(vid):
    p = os.path.join(VIDEOS, vid, 'inbox.jsonl')
    if not os.path.exists(p): return p, []
    return p, [json.loads(l) for l in open(p) if l.strip()]


ap = argparse.ArgumentParser(); ap.add_argument('--all', action='store_true'); ap.add_argument('--done', nargs=2, metavar=('VIDEO', 'ID'))
ap.add_argument('--reply', default='')
a = ap.parse_args()
if a.done:
    vid, mid = a.done; p, es = load(vid); hit = False
    for e in es:
        if e['id'] == mid: e['status'] = 'handled'; e['reply'] = a.reply; hit = True
    if not hit: sys.exit(f'no message {mid} in {vid}')
    with open(p, 'w') as f:
        for e in es: f.write(json.dumps(e, ensure_ascii=False) + '\n')
    print(f'{vid} {mid}: handled')
else:
    n = 0
    for vid in sorted(os.listdir(VIDEOS)):
        for e in load(vid)[1]:
            if a.all or e.get('status') == 'new':
                n += 1; print(f"{vid}  {e['id']}  {e['ts']}  {e['phase']}  {e['action']}  [{e['status']}]  {e['text']!r}")
    if not n: print('inbox empty')
