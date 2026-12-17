# Sound and music

Everything about how Plebus sounds: what was decided, how tracks are made, which tracks exist,
and how a new track is checked before it goes into the game.

| File | What |
|---|---|
| [DECISIONS.md](DECISIONS.md) | Every sound decision, numbered (S-001 …), with date, status and ticket. **Check here first.** |
| [PROMPTS.md](PROMPTS.md) | The prompt library for Google Lyria: one master prompt, one prompt per layer. |
| [TRACKS.md](TRACKS.md) | Every track: file, layer, key, tempo, bars, loop points, loudness, prompt, status. |
| [CHECKLIST.md](CHECKLIST.md) | What a new track must pass before it is added (loop, no fade, fits the others …). |

Files live in `client/src/assets/audio/`; the iPhone app takes them from there too. Code:
`client/src/sound.ts` (browser), the app follows (apple/tasks/33). Tickets: #37 basics and
settings, #38 ambience, #39 interface, #40 buildings, #41 music, #111 pause sound, #112 layers.

## The idea in one picture

```
             ┌──────────── what the camera shows ────────────┐
             │  forest 40 %   mountains 25 %   sea 20 %  …   │
             └───────┬──────────────┬──────────────┬─────────┘
gain per layer:      0.40           0.25           0.20         (smoothed over ~2 s)
                     │              │              │
  bed (always) ──────┼──────────────┼──────────────┼────► mix ──► speakers
  forest layer ──────┘              │              │
  mountain layer ───────────────────┘              │
  sea layer ───────────────────────────────────────┘
  pause layer (wind + birds) ── replaces all of it while the game is paused
```

All layers run **at the same time and in sync** (same key, tempo, bar grid, loop length), so
any mix of them sounds like one piece. What the player sees only turns layers up and down.
Nothing ever starts or stops abruptly, and no file has a fade at its start or end — the game
does the fading.

## How a new track gets in

1. Pick the layer in [TRACKS.md](TRACKS.md) (status `planned`), take its prompt from
   [PROMPTS.md](PROMPTS.md) (master prompt + layer prompt), generate with Lyria.
2. Cut the loop: a whole number of bars on the grid of [S-006](DECISIONS.md), start and end on
   a bar line, no fade (see CHECKLIST for how to test the seam).
3. Check it against [CHECKLIST.md](CHECKLIST.md) — alone and together with the bed and the
   neighbouring layers.
4. Put the file into `client/src/assets/audio/`, fill in its row in TRACKS.md (loop points,
   loudness, prompt id, status `exists`), commit with the ticket number.
5. If anything new was decided on the way (e.g. a different tempo), add it to DECISIONS.md.
