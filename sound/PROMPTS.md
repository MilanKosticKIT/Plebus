# Prompt library (Google Lyria)

Every track = **master prompt + one layer prompt**. Copy both into Lyria. If the tool has fields
for tempo, key/scale, density or brightness, set them to the values in the master prompt rather
than relying on the text. Generate more than you need (several takes, longer than 64 bars) and
cut the best 64 bars on the grid (see [CHECKLIST.md](CHECKLIST.md)).

Write a new prompt version instead of changing an old one (`P-FOREST-02`), so TRACKS.md can
say which prompt made which file.

## Master prompt (for every track)

```
Calm ambient soundtrack for a peaceful medieval city-building game on an island.
Key: D dorian (D as the home note). Tempo: 72 BPM, 4/4. Constant intensity from the first
second to the last: no intro, no outro, no build-up, no fade-in, no fade-out, no ending,
no silence at the start or end — it must loop seamlessly, the last bar flows into the first.
No drums, no percussion hits, no vocals, no choir words, no sudden loud events, no solo that
stands out. Warm, soft, spacious, natural reverb, gentle stereo width. Instruments acoustic and
period-appropriate: lute, harp, wooden flute, recorder, hurdy-gurdy drone, soft low strings.
It must sit underneath other layers in the same key and tempo, so leave space: sparse notes,
long sustained tones, no busy melodies.
```

## Layer prompts

### P-BED-01 · Bed (always playing, Music)
```
The foundation layer. A soft hurdy-gurdy or string drone on D and A, slow lute and harp
patterns that repeat with small variations every 4 bars, very gentle, like a quiet afternoon.
Medium-low brightness. This layer alone should already feel complete but plain.
```

### P-FOREST-01 · Forest (Music + Nature)
```
The forest layer, to be played on top of the bed. Birdsong in the canopy (blackbird, chaffinch,
woodpecker far away, never loud), leaves rustling in a light breeze, now and then a short
wooden-flute phrase in D dorian that answers itself, high register, plenty of space between
phrases. Feels green, shaded, alive. No new drone, no bass.
```

### P-MOUNTAIN-01 · Mountains (Music + Nature)
```
The mountain layer, to be played on top of the bed. High cold wind over rocks, a distant
long horn or low recorder holding open fifths (D and A) for many bars, slow low-string swells,
a rare distant bird of prey call. Feels high, wide and quiet. No rhythm, no busy notes.
```

### P-SEA-01 · Sea and shore (Music + Nature)
```
The sea layer, to be played on top of the bed. Gentle waves rolling onto a sandy shore at a
slow steady pace, distant gulls, soft harp arpeggios in D dorian that rise and fall like
water, long gaps between them. Feels open and bright. No storm, no crashing surf.
```

### P-MEADOW-01 · Meadow and fields (Music + Nature)
```
The meadow layer, to be played on top of the bed. Warm summer air, grass in the wind, bees and
crickets very softly, a light fiddle or recorder melody fragment in D dorian now and then,
playful but slow. Feels sunny and open. No percussion.
```

### P-TOWN-01 · Town (later, Music + Nature) — planned with #40
```
The town layer, to be played on top of the bed. Distant, soft life of a small medieval town:
murmur of voices without words, a cart on cobblestones far away, a well bucket, very soft and
blurred so nothing stands out. A gentle lute strum pattern in D dorian. No bells, no hammering
(those come from the buildings themselves).
```

### P-PAUSE-01 · Pause (Nature only) — S-008
```
Field recording feel, no instruments at all, no melody, no drone with a pitch. Wind moving
softly over grass and through trees, a few songbirds near and far, calm and sparse. The world
holding its breath while time stands still. Constant from start to end, loops seamlessly.
```
(For the pause layer the key/tempo lines of the master prompt do not matter; leave them in so
Lyria keeps the calm character, or use only the first and second paragraph.)

## One-off pieces (not looped, not on the grid)

### P-MENU-01 · Main menu — #41
```
Main theme for the title screen of a calm medieval island city-builder: lute and wooden flute
carry a simple, memorable melody in D dorian at 72 BPM, harp and soft strings underneath,
hopeful and warm. May loop like the others (no fade, no ending).
```

### P-VICTORY-01 · Victory — #41
```
A short victory piece (about 20 seconds) for a calm medieval city-builder: lute, harp and
recorder rise to a warm, proud cadence in D major, ends on a held chord. Not loud, no drums.
```
