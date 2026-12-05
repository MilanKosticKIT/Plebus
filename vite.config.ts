import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'client',
  build: { outDir: 'dist', emptyOutDir: true },
  server: {
    port: 5173,
    proxy: { '/ws': { target: 'ws://127.0.0.1:8080', ws: true } },
  },
  test: { root: '.', include: ['shared/test/**/*.test.ts', 'server/test/**/*.test.ts', 'sim/test/**/*.test.ts'] },
});
