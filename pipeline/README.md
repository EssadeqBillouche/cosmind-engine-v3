# Pipeline v3

Seven phases, each ending at an approval gate. The producer's brief for a phase, if sent, is saved verbatim as
`videos/<id>/phases/<phase>.brief.md` and wins over this file. Every producer reply is logged verbatim in
`videos/<id>/feedback.md`; general rules go to `knowledge/lessons.md`. After each approval: set the phase in
`video.json → phases`, commit, push.

| Phase | Do | Gate checklist |
|---|---|---|
| **00 idea** | One "what would happen if…?" question (or expectation flip). Check it is answerable with real science and has 3–5 escalating consequences with numbers. `python3 tools/new_video.py <id> "<question>"`. | Producer picks the topic. |
| **01 script** | Write to `knowledge/script-template.md`: hook question in second 1, "Let me explain", escalation with numbers, follow line word for word at ~46 %, re-hook, closer. 175–200 words. Science check every claim (hedge in words). Deliver the plain script + ElevenLabs version (V1). | 169–231 words; follow line and re-hook present; every number sourced. |
| **02 shots** | Put the markers into the script in `video.js`: a shot every ~4 s (14–15 per minute), first change by ~1.5 s, chips/counters on numbers, `{follow}`, `{share}`, `{sfx:…}`. Write the scenes with the kit. | Shot list reads as a storyboard (`node tools/build.mjs` + stills contact sheet sent to the producer). |
| **03 preview** | Estimated timing (`wpm`). `python3 tools/make.py $V` → preview MP4 with the sound bed only (no voice is ever generated here); parity report. | Producer approves picture and pacing. Parity: no OUT in picture/motion/script. |
| **04 voice** | Producer sends the ElevenLabs read. `python3 tools/voice.py align $V --wav <file>`; check `voice/align.md`; then `python3 tools/make.py $V` (rebuilds on the real timing). If the read is within ±12 % of the preview per phrase, VO1 applies. | Alignment edges on pauses; beats land on their words. |
| **05 final** | `python3 tools/make.py $V --quality final`. Watch it; parity report must have no OUT except agreed ones. Loudness −14 LUFS, ≤ −1 dBTP. | Producer approves the final. |
| **06 publish kit** | Keyword-first title, description, tags (M1); 3 thumbnail options; pinned comment. | Producer approves. |
| **07 retro** | Turn notes into lessons, promote reusable scenes into `engine/kit/`, bump version + CHANGELOG, rebuild every video. | Repo builds clean; pushed. |
