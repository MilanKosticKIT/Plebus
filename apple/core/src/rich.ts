// Rich text and the browser's number formats (ui.ts formatAmount, costHtml, ordinal, seconds).
import type { Cost, Resource, Stock } from '../../../shared/src/index.ts';
import type { Button, ButtonTone, Part, Rich, Tone } from './view.ts';
import { button } from './events.ts';

export const text = (t: string, tone?: Tone): Part => (tone ? { text: t, tone } : { text: t });
export const bold = (t: string, tone?: Tone): Part => (tone ? { text: t, bold: true, tone } : { text: t, bold: true });
export const good = (r: Resource): Part => ({ good: r });
export const people = (): Part => ({ people: true });
export const dot = (color: string): Part => ({ dot: color });
export const key = (k: string): Part => ({ key: k });

/** Merges neighbouring plain text parts of the same style, so fixtures stay readable. */
export type RichInput = Part | string | false | null | undefined | RichInput[];

export function rich(...parts: RichInput[]): Rich {
  const out: Rich = [];
  for (const p of (parts as unknown[]).flat(Infinity) as (Part | string | false | null | undefined)[]) {
    if (p === false || p === null || p === undefined) continue;
    const part: Part = typeof p === 'string' ? { text: p } : p;
    if ('text' in part && part.text === '') continue;
    const last = out.at(-1);
    if (last && 'text' in last && 'text' in part && last.bold === part.bold && last.tone === part.tone) {
      out[out.length - 1] = { ...last, text: last.text + part.text };
    } else out.push(part);
  }
  return out;
}

/** Plain text of rich text, with icons as [wood]; for tests and accessibility. */
export function plain(r: Rich): string {
  return r
    .map((p) =>
      'text' in p ? p.text : 'good' in p ? `[${p.good}]` : 'building' in p ? `[${p.building}]` : 'people' in p ? '[people]' : 'dot' in p ? '●' : 'countdown' in p ? '{s}' : '',
    )
    .join('');
}

export function makeButton(id: string, label: Rich | string, enabled = true, tone?: ButtonTone): Button {
  const b: Button = { id, label: typeof label === 'string' ? [{ text: label }] : label, enabled, action: button(id) };
  if (tone) b.tone = tone;
  return b;
}

export const formatAmount = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** ui.ts costHtml: icon + amount per good; amounts the stock lacks in bad tone ("short"). */
export function costParts(cost: Cost, stock?: Stock): Rich {
  return rich(
    (Object.entries(cost) as [Resource, number][]).flatMap(([r, n], i) => [
      i > 0 ? text(' ') : null,
      good(r),
      text(String(n), stock && stock[r] < n ? 'bad' : undefined),
    ]),
  );
}

export const canAfford = (cost: Cost, stock: Stock) => (Object.entries(cost) as [Resource, number][]).every(([r, n]) => stock[r] >= n);

/** ui.ts goods(): "2[boards]" for amounts above 1, else just the icon. */
export function goodsParts(cost: Cost): Part[] {
  return (Object.entries(cost) as [Resource, number][]).flatMap(([r, n]) => (n > 1 ? [bold(String(n)), good(r)] : [good(r)]));
}

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th, 21st … */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

export const seconds = (ms: number) => `${Math.max(0, Math.ceil(ms / 1000))}`;

export function formatPlayTime(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export const formatTimes = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
