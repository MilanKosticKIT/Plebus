# Tracks

All files in `client/src/assets/audio/` (the iPhone app uses the same folder). Grid: D dorian,
72 BPM, 4/4, 64 bars = 213.3 s, transition points every 16 bars (S-006). Loop points in seconds
from the start of the file, on bar lines (S-010). Loudness in LUFS integrated (S-011).

**Status:** `exists` (in the game) · `planned` (wanted, prompt ready) · `draft` (generated,
not checked) · `retired` (replaced, file removed).

| File | Group | Layer | Key / BPM | Bars | Loop start–end (s) | LUFS | Prompt | Status |
|---|---|---|---|---|---|---|---|---|
| `ambient-where-sunlight-meets-the-sea.mp3` | Music | interim bed (S-012) | ? / ? | – (178 s) | whole file | ? | (Milan, not recorded) | exists |
| `bed-01.mp3` | Music | bed | D dorian / 72 | 64 | 0.000–213.333 | −23 | P-BED-01 | planned |
| `forest-01.mp3` | Music + Nature | forest | D dorian / 72 | 64 | 0.000–213.333 | −28 | P-FOREST-01 | planned |
| `mountain-01.mp3` | Music + Nature | mountains | D dorian / 72 | 64 | 0.000–213.333 | −28 | P-MOUNTAIN-01 | planned |
| `sea-01.mp3` | Music + Nature | sea and shore | D dorian / 72 | 64 | 0.000–213.333 | −28 | P-SEA-01 | planned |
| `meadow-01.mp3` | Music + Nature | meadow | D dorian / 72 | 64 | 0.000–213.333 | −28 | P-MEADOW-01 | planned |
| `pause-01.mp3` | Nature | pause (S-008) | – / – | – (≥ 90 s) | whole loop, seamless | −26 | P-PAUSE-01 | planned |
| `town-01.mp3` | Music + Nature | town | D dorian / 72 | 64 | 0.000–213.333 | −28 | P-TOWN-01 | planned (#40) |
| `music-main-menu.mp3` | Music | main menu | D dorian / 72 | 64 | 0.000–213.333 | −23 | P-MENU-01 | planned (#41) |
| `music-victory.mp3` | Music | victory (once) | D major / 72 | – | not looped | −23 | P-VICTORY-01 | planned (#41) |

## Which layer a cell belongs to (for #112)
| Terrain / object in view | Layer |
|---|---|
| forest cells (also planted forest) | forest |
| mountain cells | mountains |
| shallow and ocean cells, sand at the shore | sea |
| grass cells without buildings, wild patches | meadow |
| buildings (houses, workshops) | town (later; until then: meadow) |

Each layer's gain = its share of the visible cells, smoothed over ~2 s, with a small floor
so a layer that just left the view fades instead of cutting. The bed always plays.
