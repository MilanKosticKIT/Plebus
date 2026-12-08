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
  // The balance check (sim/test, the bot plays a few games) runs only in MRs into main and at
  // night (npm run test:balance), not with every npm test.
  test: {
    root: '.',
    include: process.env.BALANCE ? ['sim/test/**/*.test.ts'] : ['shared/test/**/*.test.ts', 'server/test/**/*.test.ts'],
  },
});
