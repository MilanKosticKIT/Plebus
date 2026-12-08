import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  root: 'client',
  // The release number from package.json, shown in the main and pause menu.
  define: { __PLEBUS_VERSION__: JSON.stringify(version) },
  build: { outDir: 'dist', emptyOutDir: true },
  server: {
    port: 5173,
    proxy: { '/ws': { target: 'ws://127.0.0.1:8080', ws: true } },
  },
  test: { root: '.', include: ['shared/test/**/*.test.ts', 'server/test/**/*.test.ts', 'sim/test/**/*.test.ts'] },
});
