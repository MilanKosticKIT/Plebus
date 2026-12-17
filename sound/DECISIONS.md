# Sound decisions

One row per decision. **Status:** `decided` (Milan said so) · `proposed` (suggested, waiting for
Milan) · `open` (needs an answer or a test) · `replaced` (by the decision named). Newest
questions at the end. Change a decision by adding a new one that replaces it — do not edit old
rows, so the history stays readable.

| ID | Date | Decision | Why | Status | Ticket |
|---|---|---|---|---|---|
| S-001 | 2026-12-17 | Sound is **off by default**; one switch "Sound: on/off" in the pause menu, remembered per browser/device. | Nobody is surprised by sound; browsers block audio before the first click anyway. | decided | #37 |
| S-002 | 2026-12-17 | Music and ambience are generated with **Google Lyria** (3.5 or 4). Every track keeps its prompt in [PROMPTS.md](PROMPTS.md). | Milan's choice; prompts make tracks reproducible and consistent. | decided | #41 |
| S-003 | 2026-12-17 | Tracks **loop endlessly** and the player must **not notice the loop**. Replaces "pieces that take turns with pauses between them" in #41. | Calm, continuous atmosphere like Anno. | decided | #41 |
| S-004 | 2026-12-17 | **No fade-in or fade-out inside a file.** A track starts and ends at full intensity; fading is done by the game (start, stop, pause, layer changes). | A fade in the file would be audible at every loop. | decided | #41 |
| S-005 | 2026-12-17 | **Layers by what the camera shows**: forest, mountains, sea/shore, meadow (later town). Each has its own track; when several are in view they **play together** and blend, each turned up by its share of the visible cells. | Moving over the map changes the sound smoothly, not track by track. | decided | #112, #38 |
| S-006 | 2026-12-17 | **One musical grid for all layers**: same key (**D dorian**, centre D), same tempo (**72 BPM**), 4/4, loop length **64 bars = 213.3 s**; transition points every **16 bars** (53.3 s). Every layer is written to fit on top of the bed and the others. | Layers can only sound together "in harmony" if they share key, tempo and bar lines. D dorian is calm and medieval; 72 BPM is slow without dragging. | proposed | #112 |
| S-007 | 2026-12-17 | **Changes on the grid**: musical layers are turned up or down gradually (2–4 s) at any time but never *started* out of sync — all layers start together at bar 1 and run all the time, silent ones at gain 0. Switching tracks (e.g. a second bed) only at a transition point (S-006). | Keeps everything in sync; turning a running layer up is seamless by nature. | proposed | #112 |
| S-008 | 2026-12-17 | **Pause sound**: while the game is paused (pause button / Space, #49) the mix fades (3 s) to the **pause layer — wind and birds only, no instruments**; when the game runs again it fades back. | The pause should feel like the world holding its breath. | decided | #111 |
| S-009 | 2026-12-17 | Two groups: **Music** (instruments: bed and the musical part of layers) and **Nature** (field sounds: wind, birds, waves). Later separate volume sliders (#37). Pause layer is Nature only. | Players who dislike music can keep the nature sounds. | proposed | #37 |
| S-010 | 2026-12-17 | **Gapless loops with loop points**: files may be MP3/AAC (small), the exact musical loop (start/end in seconds, on the bar grid) is written in TRACKS.md and a manifest; the player loops between those points (Web Audio `loopStart`/`loopEnd`, iOS `AVAudioEngine` segments). | MP3/AAC add silence at the start/end (encoder padding); looping the whole file would click or gap. | proposed | #37 |
| S-011 | 2026-12-17 | **Loudness**: bed −23 LUFS integrated, each layer −28 LUFS, pause layer −26 LUFS; true peak ≤ −1 dBTP. | Layers on top of the bed must not get loud when several play together. | proposed | #37 |
| S-012 | 2026-12-17 | The first track `ambient-where-sunlight-meets-the-sea.mp3` (178 s, not on the grid) stays as the **interim bed** until the grid bed (S-006) exists. | Something to hear now; replaced later. | decided | #41 |
| S-013 | 2026-12-17 | **Memory budget** (open): decoded audio is large (64 bars stereo 44.1 kHz ≈ 75 MB as float). Options: Nature layers mono 22 kHz (≈ 19 MB each), shorter Nature loops (16 bars, they have no melody), streaming instead of decoding in the browser. Measure on the iPhone before choosing. | Five layers at full quality would be too much for a phone browser. | open | #112 |
| S-014 | 2026-12-17 | **Licence** (open): check Lyria's terms for use in a public game and keep the C2PA/SynthID marks in the files untouched. | Generated audio carries provenance marks; terms may set conditions. | open | #41 |
