import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  FRAGMENTS_DIR,
  fragmentProblem,
  nextChangelog,
  readFragments,
  release,
  releaseChangelog,
  unreleasedNotes,
} from '../../ci/changelog.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const HEAD = '# Changelog\n\nIntro.\n\n';
const OLD = '## 1.7.0 – 2026-12-10\n\n- Pause.\n';

function project(changelog: string, fragments: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'plebus-changelog-'));
  dirs.push(dir);
  writeFileSync(join(dir, 'package.json'), '{\n  "name": "plebus",\n  "version": "1.7.0",\n  "private": true\n}\n');
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ name: 'plebus', version: '1.7.0', packages: { '': { version: '1.7.0' } } }));
  writeFileSync(join(dir, 'CHANGELOG.md'), HEAD + changelog);
  mkdirSync(join(dir, FRAGMENTS_DIR), { recursive: true });
  writeFileSync(join(dir, FRAGMENTS_DIR, '.gitkeep'), '');
  for (const [file, text] of Object.entries(fragments)) writeFileSync(join(dir, FRAGMENTS_DIR, file), text);
  return dir;
}

describe('changelog fragments (#72)', () => {
  it('reads the fragments in ticket order, files without a ticket last', () => {
    const dir = project('', { '10-b.md': '- Ten.\n', 'tooling.md': '- Tooling.\n', '9-a.md': '- Nine.\n' });
    expect(readFragments(dir).map((f) => f.file)).toEqual(['9-a.md', '10-b.md', 'tooling.md']);
  });

  it('accepts list items and lines indented under them, nothing else', () => {
    expect(fragmentProblem({ file: 'a.md', text: '- One,\n  more.\n- Two:\n  - nested' })).toBeUndefined();
    expect(fragmentProblem({ file: 'a.md', text: '' })).toMatch(/empty/);
    expect(fragmentProblem({ file: 'a.md', text: 'Fix.' })).toMatch(/must start/);
    expect(fragmentProblem({ file: 'a.md', text: '- Fix.\n## 2.0.0' })).toMatch(/neither/);
  });

  it('shows section and fragments as the notes of a dev build', () => {
    const dir = project('## 1.8.0 – unreleased\n\n- Older entry.\n\n' + OLD, { '61-deep.md': '- Deep mining.\n' });
    expect(unreleasedNotes(dir, '1.8.0')).toBe('- Older entry.\n- Deep mining.');
    expect(unreleasedNotes(project('## 1.8.0 – unreleased\n\n' + OLD, {}), '1.8.0')).toBe('');
  });

  it('dates the unreleased section and moves the fragments into it', () => {
    const out = releaseChangelog(HEAD + '## 1.8.0 – unreleased\n\n' + OLD, '1.8.0', '2026-12-24', [
      { file: '61-deep.md', text: '- Deep mining.' },
      { file: '72-fragments.md', text: '- Fragments.' },
    ]);
    expect(out).toBe(HEAD + '## 1.8.0 – 2026-12-24\n\n- Deep mining.\n- Fragments.\n\n' + OLD);
    expect(() => releaseChangelog(HEAD + OLD, '1.8.0', '2026-12-24', [])).toThrow(/no section/);
    expect(() => releaseChangelog(HEAD + '## 1.8.0 – unreleased\n\n' + OLD, '1.8.0', 'x', [])).toThrow(/nothing to release/);
  });

  it('prepares the whole release commit: version, changelog, fragments gone', () => {
    const dir = project('## 1.8.0 – unreleased\n\n' + OLD, { '61-deep.md': '- Deep mining.\n' });
    release(dir, '1.8.0', '2026-12-24');
    expect(readFileSync(join(dir, 'CHANGELOG.md'), 'utf8')).toContain('## 1.8.0 – 2026-12-24\n\n- Deep mining.\n\n## 1.7.0');
    expect(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version).toBe('1.8.0');
    expect(JSON.parse(readFileSync(join(dir, 'package-lock.json'), 'utf8')).packages[''].version).toBe('1.8.0');
    expect(readdirSync(join(dir, FRAGMENTS_DIR))).toEqual(['.gitkeep']);
  });

  it('puts the next unreleased section on top, once', () => {
    const next = nextChangelog(HEAD + OLD, '1.9.0');
    expect(next).toBe(HEAD + '## 1.9.0 – unreleased\n\n' + OLD);
    expect(nextChangelog(next, '1.9.0')).toBe(next);
  });
});
