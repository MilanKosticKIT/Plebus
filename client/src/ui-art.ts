/**
 * Painted interface icons (art/areas/ui.md): `assets/ui-icons.webp`, one row of 96 px cells. As
 * long as the file is missing, every icon is its emoji. ART-FALLBACK: the emoji of ui-icons.ts stand in
 * for the painted icons until ChatGPT delivers the atlas.
 */
import { UI_ICONS, type UiIcon } from './ui-icons.ts';

export { UI_ICONS, uiEmoji, type UiIcon } from './ui-icons.ts';

const ATLAS = import.meta.glob<string>('./assets/ui-icons.webp', { eager: true, query: '?url', import: 'default' });
const URL_OF_ATLAS = ATLAS['./assets/ui-icons.webp'];
const ORDER = Object.keys(UI_ICONS) as UiIcon[];

/** The icon as inline HTML: the painted one from the atlas, or its emoji. */
export function uiIcon(name: UiIcon): string {
  if (!URL_OF_ATLAS) return `<span class="ui-icon" aria-hidden="true">${UI_ICONS[name]}</span>`;
  const i = ORDER.indexOf(name);
  return `<span class="ui-icon painted" aria-hidden="true" style="background-image:url(${URL_OF_ATLAS});background-position:${(i / (ORDER.length - 1)) * 100}% 0"></span>`;
}
