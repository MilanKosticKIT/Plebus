import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { serverVersion } from '../src/build-info.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function dir(): string {
  const d = mkdtempSync(join(tmpdir(), 'plebus-build-info-'));
  dirs.push(d);
  return d;
}

describe('serverVersion', () => {
  it("takes the build's label from version.json", () => {
    const d = dir();
    writeFileSync(join(d, 'version.json'), JSON.stringify({ version: '2.0.0-dev.297' }));
    writeFileSync(join(d, 'package.json'), JSON.stringify({ version: '1.8.1' }));
    expect(serverVersion(d, join(d, 'package.json'))).toBe('2.0.0-dev.297');
  });

  it("falls back to package.json's version without a client build", () => {
    const d = dir();
    writeFileSync(join(d, 'package.json'), JSON.stringify({ version: '1.8.2' }));
    expect(serverVersion(join(d, 'missing'), join(d, 'package.json'))).toBe('1.8.2');
  });

  it('says unknown when neither file is there', () => {
    const d = dir();
    expect(serverVersion(d, join(d, 'package.json'))).toBe('unknown');
  });
});
