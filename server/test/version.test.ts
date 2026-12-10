import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildVersion, nextPatch, unreleasedVersion } from '../../ci/version.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function project(version: string, changelog: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'plebus-version-'));
  dirs.push(dir);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version }));
  writeFileSync(join(dir, 'CHANGELOG.md'), `# Changelog\n\nIntro.\n\n${changelog}`);
  return dir;
}

const RELEASED = '## 1.4.0 – 2026-12-10\n\n- Wool.\n';
const PLANNED = '## 1.5.0 – unreleased\n\n- Several games.\n\n' + RELEASED;

describe('build version', () => {
  it('is the release on main and in MRs into main', () => {
    const dir = project('1.4.0', PLANNED);
    expect(buildVersion(dir, { CI_COMMIT_BRANCH: 'main', CI_DEFAULT_BRANCH: 'main', CI_PIPELINE_IID: '7' }).label).toBe('1.4.0');
    expect(buildVersion(dir, { CI_MERGE_REQUEST_TARGET_BRANCH_NAME: 'main', CI_PIPELINE_IID: '7' })).toMatchObject({ label: '1.4.0', dev: false });
  });

  it('is <unreleased>-dev.<pipeline> on develop, the next patch without an unreleased section', () => {
    expect(buildVersion(project('1.4.0', PLANNED), { CI_COMMIT_BRANCH: 'develop', CI_PIPELINE_IID: '412' })).toEqual({
      label: '1.5.0-dev.412',
      release: '1.4.0',
      next: '1.5.0',
      dev: true,
    });
    expect(buildVersion(project('1.4.0', RELEASED), { CI_COMMIT_BRANCH: 'develop', CI_PIPELINE_IID: '9' }).label).toBe('1.4.1-dev.9');
    expect(buildVersion(project('1.4.0', PLANNED), {}).label).toBe('1.5.0-dev');
  });

  it('reads only the first changelog section', () => {
    expect(unreleasedVersion(PLANNED)).toBe('1.5.0');
    expect(unreleasedVersion(RELEASED + '\n## 1.3.1 – unreleased\n')).toBeUndefined();
    expect(nextPatch('1.4.9')).toBe('1.4.10');
  });
});
