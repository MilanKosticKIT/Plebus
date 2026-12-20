import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { buildVersion } from './ci/version.ts';

const { label } = buildVersion(fileURLToPath(new URL('.', import.meta.url)));

export default defineConfig({
  root: 'client',
  // The version shown in the main and pause menu: the release on main, x.y.z-dev.N on develop (ci/version.ts).
  define: { __PLEBUS_VERSION__: JSON.stringify(label) },
  // The same label as client/dist/version.json for the server's /api/health (server/src/build-info.ts).
  plugins: [
    {
      name: 'plebus-version',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify({ version: label })}\n` });
      },
    },
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // The game, and the admin view at /admin/ (#50).
    rollupOptions: { input: { main: 'client/index.html', admin: 'client/admin/index.html' } },
  },
  server: {
    port: 5173,
    proxy: { '/ws': { target: 'ws://127.0.0.1:8080', ws: true }, '/api': 'http://127.0.0.1:8080' },
  },
  // The balance check (sim/test, the bot plays a few games) runs only in MRs into main and at
  // night (npm run test:balance), not with every npm test.
  test: {
    root: '.',
    include: process.env.BALANCE ? ['sim/test/**/*.test.ts'] : ['shared/test/**/*.test.ts', 'server/test/**/*.test.ts', 'client/test/**/*.test.ts'],
  },
});
