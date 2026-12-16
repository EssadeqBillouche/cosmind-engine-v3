# Voice alignment — 002-earth-had-rings

- read: `audio/ElevenLabs_2026-12-16T19_45_59_Cosmind_gen_s50_sim75_v4.mp3` → `voice/voice.wav`, 70.03 s, speech 0.0–69.7 s, 197 words → 170 wpm
- aligner: `voice.py align` (pause DP) put 22/33 phrase edges on pauses but slipped one pause from "First," to the closer (edges 0.5–1.8 s early).
  Replaced by faster-whisper `small.en` word timestamps (local, CPU), mapped onto the script words (466 / 21 / 30 / edge-on spread across their spoken span). Every word was recognised, in order.
- last column: how far the pause aligner was off at that phrase start

| # | start | end | pause-DP Δ | phrase |
|---|---|---|---|---|
| 1 | 0.00 | 2.88 | +0.13 | What would happen if Earth had rings like Saturn? |
| 2 | 3.58 | 5.20 | +0.03 | Would the sky ever look the same? |
| 3 | 5.78 | 6.44 | +0.03 | Let me explain. |
| 4 | 7.20 | 7.42 | -0.79 | First, |
| 5 | 7.82 | 8.40 | -0.77 | forget ice. |
| 6 | 8.96 | 10.00 | -1.25 | This close to the Sun, |
| 7 | 10.30 | 11.04 | -1.31 | it wouldn't last, |
| 8 | 11.16 | 13.46 | -0.87 | so our ring would be rock and dust, |
| 9 | 13.78 | 17.52 | -1.69 | circling the equator from about a thousand to five thousand miles up. |
| 10 | 17.88 | 18.64 | -1.51 | From the equator, |
| 11 | 18.92 | 19.94 | -1.00 | you'd see it edge-on, |
| 12 | 20.32 | 22.12 | -0.88 | a thin line straight overhead. |
| 13 | 22.58 | 23.08 | -1.35 | Head north, |
| 14 | 23.46 | 26.30 | -1.73 | and it rises into a giant arch across the sky. |
| 15 | 26.74 | 28.22 | -1.57 | For hours after sunset, |
| 16 | 28.22 | 29.82 | -1.12 | it still catches sunlight, |
| 17 | 30.40 | 31.44 | -1.87 | glowing across the night. |
| 18 | 32.00 | 32.40 | -1.82 | By the way, |
| 19 | 32.72 | 34.18 | -1.86 | this page is all about space, |
| 20 | 34.54 | 35.62 | -1.79 | so if you're not into that, |
| 21 | 35.88 | 36.40 | -1.24 | don't follow. |
| 22 | 36.88 | 38.40 | -0.96 | But here's where things get interesting. |
| 23 | 38.94 | 40.56 | -0.52 | That ring casts a shadow. |
| 24 | 41.06 | 41.50 | -1.14 | In winter, |
| 25 | 41.76 | 46.02 | -0.67 | it falls across your half of the planet and could hide the Sun for hours a day, |
| 26 | 46.32 | 47.48 | -1.07 | so winters get colder. |
| 27 | 48.06 | 50.60 | -0.85 | And some geologists think Earth really had one, |
| 28 | 50.86 | 53.58 | -0.91 | about four hundred and sixty-six million years ago. |
| 29 | 53.58 | 58.16 | -0.38 | Twenty-one ancient craters all sit within thirty degrees of the old equator, |
| 30 | 58.54 | 60.50 | -0.02 | right where falling ring rubble would land. |
| 31 | 60.98 | 61.60 | -0.02 | Around then, |
| 32 | 62.06 | 65.64 | -0.08 | Earth slid into one of its coldest spells in half a billion years. |
| 33 | 66.24 | 67.76 | -0.49 | Imagine looking up at that arch… |
| 34 | 68.24 | 69.66 | +0.03 | knowing it's slowly falling. |
