// The interface icons (art/areas/ui.md) and their emoji fallback, without the atlas import, so
// the app's core (apple/core) can use them too.

/** The atlas order (art/areas/ui.md) and the emoji fallback of each icon. */
export const UI_ICONS = {
  warning: '⚠️',
  trader: '⛵',
  milestone: '🏆',
  offer: '🤝',
  quest: '📜',
  emergency: '🚨',
  village: '🏘️',
  reputation: '❤️',
  masterBuilder: '🛠️',
} as const;
export type UiIcon = keyof typeof UI_ICONS;

/** Plain text (toasts): always the emoji. */
export const uiEmoji = (name: UiIcon) => UI_ICONS[name];
