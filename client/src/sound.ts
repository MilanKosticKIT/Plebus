// Game sound (#37, #41): switched on and off in the pause menu, remembered per browser. For now
// one ambient track that loops while the sound is on; it fades in and out and stops while the
// tab is hidden. Browsers only start audio after a click or key press, so a sound that was on
// from the last visit starts with the first one.
import ambientUrl from './assets/audio/ambient-where-sunlight-meets-the-sea.mp3?url';

const KEY = 'plebus.sound';
const VOLUME = 0.35;
const FADE_MS = 1500;

let on = (() => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
})();

/** Made on first use, so nobody downloads the track who never switches the sound on. */
let audio: HTMLAudioElement | undefined;
let fading: number | undefined;
let waiting = false;

export const isSound = () => on;

export function setSound(value: boolean): void {
  on = value;
  try {
    localStorage.setItem(KEY, value ? '1' : '0');
  } catch {
    // Private mode: on for this page only.
  }
  for (const el of document.querySelectorAll<HTMLElement>('[data-sound-state]')) el.textContent = value ? 'on' : 'off';
  apply();
}

function track(): HTMLAudioElement {
  if (!audio) {
    audio = new Audio(ambientUrl);
    audio.loop = true;
    audio.volume = 0;
  }
  return audio;
}

function apply(): void {
  if (on && !document.hidden) start();
  else stop();
}

function start(): void {
  const a = track();
  a.play().then(
    () => fade(VOLUME),
    // Not allowed yet (no click since the page loaded): try again with the first one.
    () => waitForGesture(),
  );
}

function stop(): void {
  if (!audio || audio.paused) return;
  const a = audio;
  fade(0, () => a.pause());
}

/** Moves the volume to `target` over FADE_MS (iOS ignores the volume: there it just starts and stops). */
function fade(target: number, done?: () => void): void {
  const a = track();
  if (fading !== undefined) cancelAnimationFrame(fading);
  const from = a.volume;
  const begin = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - begin) / FADE_MS);
    a.volume = from + (target - from) * t;
    if (t < 1) fading = requestAnimationFrame(step);
    else {
      fading = undefined;
      done?.();
    }
  };
  fading = requestAnimationFrame(step);
}

function waitForGesture(): void {
  if (waiting) return;
  waiting = true;
  const go = () => {
    waiting = false;
    window.removeEventListener('pointerdown', go, true);
    window.removeEventListener('keydown', go, true);
    apply();
  };
  window.addEventListener('pointerdown', go, true);
  window.addEventListener('keydown', go, true);
}

document.addEventListener('visibilitychange', apply);
