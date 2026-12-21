// The version this server runs, for /api/health: the build's label from client/dist/version.json
// (vite.config.ts writes it: the release on main, x.y.z-dev.N on develop, like the menus show),
// else package.json's version (a server started without a client build).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function versionIn(file: string): string | undefined {
  try {
    const version: unknown = JSON.parse(readFileSync(file, 'utf8')).version;
    return typeof version === 'string' && version !== '' ? version : undefined;
  } catch {
    return undefined;
  }
}

export function serverVersion(clientDir: string, packageJson = 'package.json'): string {
  return versionIn(join(clientDir, 'version.json')) ?? versionIn(packageJson) ?? 'unknown';
}
