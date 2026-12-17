# Sound and music

Not painted but generated: music with **Google Lyria** (3.5 or 4, decision Milan 2026-12-17).
Files in `client/src/assets/audio/` (MP3, 44.1 kHz, ≤ 192 kbps); the iPhone app takes them from
there too. Code: `client/src/sound.ts` (browser). Tickets: #37 (sound basics, settings), #38
(ambience), #39 (interface), #40 (buildings), #41 (music).

## Prompt

```
Calm medieval music for a relaxed city-building game on an island by the sea: lute, flute and
harp, no vocals, no drums, slow tempo, warm and peaceful, loops seamlessly (the end flows into
the beginning), about 3 minutes.
```

## Requirements

| File | Use | Status |
|---|---|---|
| `ambient-where-sunlight-meets-the-sea.mp3` | ambient track, loops while the sound is on | exists |
| `music-main-menu.mp3` | main menu | planned (#41) |
| `music-victory.mp3` | short victory piece | planned (#41) |
| more ambient tracks that take turns, with pauses between them | in the game | planned (#41) |
