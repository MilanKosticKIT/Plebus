# 33 · Sound on/off and the ambient track in the app (#37, #41) — Schreib-Session

The browser got it in MR !96 (develop): a first ambient track that loops while the sound is
on, switched in the pause menu. The app follows 1:1. **Wait until that MR is merged into
develop and develop into `app/iphone`** (check `git log origin/app/iphone -- client/src/sound.ts`).

## The track
`client/src/assets/audio/ambient-where-sunlight-meets-the-sea.mp3` — already inside the app
bundle as `assets/audio/…` through the folder reference in `project.yml`. Nothing to copy.

## Browser reference
`client/src/sound.ts` (on, off, remembered as `plebus.sound`, default off, volume 0.35, fade
1.5 s in and out, stops while the tab is hidden), `client/index.html` pause menu button
"Sound: on/off" right after "Nerd mode", `client/src/main.ts` wiring.

## Core
- Pause menu view model: a button "Sound: on" / "Sound: off" after the nerd-mode button,
  same text as the browser; event `menu.sound`; a `store` op `sound: boolean`; `init` gets it.
- `AppView` (or output) carries `sound: boolean` so Swift knows whether to play.
- Tests: toggling, persisted, default off; fixture updated.

## Swift
- `Plebus/Audio/AmbientPlayer.swift`: `AVAudioPlayer` with the bundled MP3,
  `numberOfLoops = -1`, fade with `setVolume(_:fadeDuration:)` (0 → 0.35 over 1.5 s, and back
  before `pause()`).
- Audio session: `AVAudioSession.sharedInstance().setCategory(.ambient)` — respects the silent
  switch and mixes with other apps' audio (a podcast keeps playing), like a calm game should.
- Plays while `view.sound` is true and the app is active; scene phase background → fade out and
  pause; foreground → resume. Mac Catalyst / iPad: the same code.
- No new texts in Swift (all from the core).

## Try on the Mac
Simulator and iPhone: Menu → Sound on → music fades in; silent switch on the iPhone → silent;
background the app → stops, foreground → plays on; restart → remembered.
