# Checklist for a new track

Tick everything before a file goes into `client/src/assets/audio/` and gets status `exists` in
[TRACKS.md](TRACKS.md). Write the result in the commit message or the ticket.

## Alone
- [ ] **No fade** at the start or the end: the first and the last second are as full as the middle (S-004).
- [ ] **Seamless loop**: play the loop 3 times in a row (e.g. Audacity: select the loop, Loop Play,
      or `ffplay -loop 0`). No click, no gap, no jump in loudness, rhythm or harmony at the seam.
- [ ] **Length on the grid** (S-006): 64 bars at 72 BPM = 213.333 s; start and end on a bar line
      (cut at zero crossings). Pause layer: any length ≥ 90 s, but seamless.
- [ ] **Nothing sticks out**: no single loud bird, no solo, no event you would recognise on the
      third loop. If the player can say "here it starts again", it fails (S-003).
- [ ] **Key and tempo** (S-006): plays in D dorian at 72 BPM (check with a tuner/BPM tool or by
      playing it over the bed).
- [ ] **Loudness** (S-011): measured (e.g. `ffmpeg -i file -af ebur128 -f null -`), within ±1 LU of
      the target, true peak ≤ −1 dBTP.

## Together
- [ ] **Over the bed**: bed + this layer at the same start sound like one piece, no clash.
- [ ] **With the neighbours**: e.g. forest + mountains + bed together (the view above both) —
      still calm, no muddy low end, melodies do not fight (S-005).
- [ ] **Transition points** (S-007): at bar 17, 33, 49 nothing starts that would sound cut off if
      another track took over there.
- [ ] **Pause layer** (S-008): fading from the full mix to the pause layer and back over 3 s
      sounds natural.

## File
- [ ] MP3 192 kbps (or AAC), 44.1 kHz; Nature-only layers may be mono (S-013).
- [ ] Name like the TRACKS.md row; loop points (s) written there (S-010).
- [ ] Prompt id in TRACKS.md; the prompt is in PROMPTS.md.
- [ ] Provenance marks (C2PA, SynthID) left untouched (S-014).
