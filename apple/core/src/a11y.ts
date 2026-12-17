// VoiceOver texts (#100): a spoken label for every button whose visible label is only icons,
// numbers or signs (market +10, ↑), and the map's summary. The browser's aria-label/title
// texts first; invented only where it has none.
import { BUILDING_NAMES, RESOURCE_NAMES, type Resource } from '../../../shared/src/index.ts';
import type { ClientCore } from './core.ts';
import type { AppView, Button, Rich } from './view.ts';

/** Rich text as spoken: goods, buildings and people by name, no dots or key hints. */
export function spoken(r: Rich, now = 0): string {
  return r
    .map((p) =>
      'text' in p
        ? p.text
        : 'good' in p
          ? ` ${RESOURCE_NAMES[p.good]} `
          : 'building' in p
            ? ` ${BUILDING_NAMES[p.building]} `
            : 'people' in p
              ? ' residents '
              : 'countdown' in p
                ? `${Math.max(0, Math.ceil((p.countdown.untilMs - (now - p.countdown.at) * p.countdown.pace) / 1000))} s`
                : '',
    )
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

const hasWords = (s: string) => /\p{L}{2}/u.test(s);

/** The spoken label of a button whose label alone says too little; undefined when it is fine. */
function label(b: Button, newsCount: string | null): string | undefined {
  const [kind, ...args] = b.id.split(':');
  const said = spoken(b.label);
  switch (kind) {
    case 'top.news':
      // index.html #news-btn aria-label "News", with the badge's count.
      return newsCount ? `${said}, ${newsCount} unread` : undefined;
    case 'market.trade':
    case 'market.village': {
      // market.ts / village-market.ts: +n buys, −n sells.
      const [resource, amount] = args as [Resource, string];
      const n = Number(amount);
      return `${n > 0 ? 'Buy' : 'Sell'} ${Math.abs(n)} ${RESOURCE_NAMES[resource] ?? resource}`;
    }
    case 'market.up':
      // market.ts data-auto="up" title "Sell earlier".
      return `Sell ${RESOURCE_NAMES[args[0] as Resource] ?? args[0]} earlier`;
    default:
      // Icons in the label ("Upgrade [wood]12"): spoken with their names.
      return !hasWords(said) ? said || b.id : b.label.some((p) => 'good' in p || 'building' in p || 'people' in p) ? said : undefined;
  }
}

function isButton(o: Record<string, unknown>): o is Record<string, unknown> & Button {
  return typeof o.id === 'string' && Array.isArray(o.label) && typeof o.action === 'object' && typeof o.enabled === 'boolean';
}

/** Adds `a11y` to the buttons of a built view that need one (walks the whole view once). */
export function addA11y(view: AppView, newsCount: string | null): AppView {
  const walk = (o: unknown): void => {
    if (Array.isArray(o)) for (const x of o) walk(x);
    else if (o && typeof o === 'object') {
      const rec = o as Record<string, unknown>;
      if (isButton(rec)) {
        const a11y = label(rec, newsCount);
        if (a11y) rec.a11y = a11y;
        return;
      }
      for (const v of Object.values(rec)) walk(v);
    }
  };
  walk(view);
  return view;
}

/** The map as one VoiceOver element: "Map, 131 buildings, your Woodcutter level 2 selected". */
export function mapLabel(c: ClientCore): string {
  const { world } = c;
  const parts = [`Map, ${world.buildings.length} buildings`];
  const b = c.selected();
  if (b) {
    const owner = b.owner === c.myId ? 'your' : `${c.nameOf(b.owner) ?? 'the village'}’s`;
    parts.push(`${owner} ${BUILDING_NAMES[b.type]} level ${b.level} selected`);
  }
  if (c.placing) parts.push(`placing ${BUILDING_NAMES[c.placing]}`);
  return parts.join(', ');
}
