import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { buildVersion } from './ci/version.ts';

const { label } = buildVersion(fileURLToPath(new URL('.', import.meta.url)));

export default defineConfig({
  root: 'client',
  // The version shown in the main and pause menu: the release on main, x.y.z-dev.N on develop (ci/version.ts).
  define: { __PLEBUS_VERSION__: JSON.stringify(label) },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // The game, the admin view at /admin/ (#50), the test page at /tests/ (#73) and the privacy policy at /privacy/ (#101).
    rollupOptions: { input: { main: 'client/index.html', admin: 'client/admin/index.html', tests: 'client/tests/index.html', develop: 'client/develop/index.html', privacy: 'client/privacy/index.html' } },
  },
  server: {
    port: 5173,
    proxy: { '/ws': { target: 'ws://127.0.0.1:8080', ws: true }, '/api': 'http://127.0.0.1:8080' },
  },
  // The balance check (sim/test, the bot plays a few games) runs only in MRs into main and at
  // night (npm run test:balance), not with every npm test.
  test: {
    root: '.',
    include: process.env.BALANCE ? ['sim/test/**/*.test.ts'] : ['shared/test/**/*.test.ts', 'server/test/**/*.test.ts', 'client/test/**/*.test.ts', 'apple/core/test/**/*.test.ts', 'apple/local-server/test/**/*.test.ts'],
  },
});
