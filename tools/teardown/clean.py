import json, re, glob, os
def clean_words(words):
    out = []
    for t, w in words:
        for tok in w.split():
            tok = re.sub(r'[^\x00-\x7F]', '', tok)                 # drop non-Latin OCR noise
            tok = re.sub(r"^[^A-Za-z0-9']+", '', tok)
            tok = re.sub(r"(?<=[A-Za-z])[.](?=[.?!,:]*$)", '.', tok)
            key = re.sub(r'[^a-z0-9]', '', tok.lower())
            if not key: continue
            if len(key) == 1 and key not in ('a', 'i') and not key.isdigit(): continue
            if out:
                pk = out[-1][2]
                if key == pk or (len(key) > 3 and (key.startswith(pk) or pk.startswith(key)) and abs(len(key) - len(pk)) <= 2): continue
                if key == 'i' and len(out) > 1 and out[-2][2] == pk: continue
            out.append([t, tok, key])
    return out
for p in sorted(glob.glob('ocr/sf_*.dense.json')):
    d = json.load(open(p)); c = clean_words(d['words'])
    d['clean'] = [[t, w] for t, w, _ in c]
    json.dump(d, open(p, 'w'))
    print(os.path.basename(p), len(c))
