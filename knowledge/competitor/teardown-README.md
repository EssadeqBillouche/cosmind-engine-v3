# Competitor teardown · "Space Facts" (17 files, 16 unique videos, 14 stories), 2026-12-03

Report (Doc): https://claude.ai/artifact/JByd24GRmLpAUsfAbuZHur

Every number in the report comes from these files:
- `data/summary.json`: per-video picture and motion stats from every frame at 30 fps (`tools/analyze.py` → `tools/summarize.py`). Prefixes: `sf_` = his videos; `cm_` = our finals; `cmp_` = ours compressed to his delivery quality.
- `data/looks.json`: scene changes, i.e. the look 1 s later differs (`tools/looks.py`).
- `data/audio_metrics.json`: EBU R128 loudness, LRA, true peak, level floor, onsets, spectrum shares (`tools/audio.py`).
- `data/scripts.json` and `data/sf_*.dense.json`: transcripts from caption OCR (`tools/ocr5.py` + `tools/clean.py`), plus speech rate, questions, numbers, you/we counts.
- `data/labels.json`: on-screen labels, and Follow/Share pills sampled every 3 s (`tools/ocr3.py`).
- `data/per_frame_csv.tgz`: the raw per-frame metrics for all 24 analysed files.

Re-run on new videos: `python3 tools/analyze.py video.mp4 out.csv`, then the summarize, looks and audio scripts (see each header).
The source videos themselves are not stored here (third-party content).
