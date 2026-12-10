import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MANUAL_TESTS_DIR, parseManualTest, readManualTests, type ManualTestsFile } from '../../ci/manual-tests.ts';
import { ManualTests, REPORT_AFTER_MS, reportText } from '../src/manual-tests.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
const temp = () => {
  const dir = mkdtempSync(join(tmpdir(), 'plebus-manual-'));
  dirs.push(dir);
  return dir;
};

const SOURCE = '# Computer opponent (#19)\n\n- Start a game\n  with an easy bot.\n- Settle.\n';

describe('manual test files (#73)', () => {
  it('reads title, ticket and steps; indented lines continue a step', () => {
    const test = parseManualTest('19-bot.md', SOURCE);
    expect(test).toMatchObject({ title: 'Computer opponent (#19)', ticket: 19, steps: [{ text: 'Start a game with an easy bot.' }, { text: 'Settle.' }] });
    expect(parseManualTest('7-x.md', '# No ticket in the title\n- Step')).toMatchObject({ ticket: 7 });
    expect(parseManualTest('a.md', '- Step')).toEqual({ error: 'a.md: needs a title line "# …"' });
    expect(parseManualTest('a.md', '# Title')).toEqual({ error: 'a.md: needs at least one step "- …"' });
  });

  it('keeps a step id while its text stays, a changed step gets a new one', () => {
    const a = parseManualTest('19.md', SOURCE) as { steps: { id: string }[] };
    const b = parseManualTest('19.md', SOURCE.replace('Settle.', 'Settle far away.')) as { steps: { id: string }[] };
    expect(b.steps[0]!.id).toBe(a.steps[0]!.id);
    expect(b.steps[1]!.id).not.toBe(a.steps[1]!.id);
  });

  it('lists every file by ticket and names the broken ones', () => {
    const root = temp();
    mkdirSync(join(root, MANUAL_TESTS_DIR), { recursive: true });
    writeFileSync(join(root, MANUAL_TESTS_DIR, '73-page.md'), '# Page (#73)\n- Open it');
    writeFileSync(join(root, MANUAL_TESTS_DIR, '19-bot.md'), SOURCE);
    writeFileSync(join(root, MANUAL_TESTS_DIR, 'broken.md'), 'nothing');
    const { tests, errors } = readManualTests(root);
    expect(tests.map((t) => t.ticket)).toEqual([19, 73]);
    expect(errors).toHaveLength(1);
  });
});

describe('ticks and ticket comments (#73)', () => {
  function setup(withGitLab = true) {
    const test = parseManualTest('19-bot.md', SOURCE) as ManualTestsFile['tests'][number];
    const checks: ManualTestsFile = { version: '2.0.0-dev.7', dev: true, tests: [test] };
    let now = Date.parse('2026-12-10T12:00:00Z');
    const posted: { url: string; body: string }[] = [];
    const post = (async (url: string, init: RequestInit) => {
      posted.push({ url, body: JSON.parse(init.body as string).body });
      return new Response('{}', { status: 201 });
    }) as typeof fetch;
    const dir = temp();
    const gitlab = withGitLab ? { api: 'https://git.test/api/v4', project: 'misc/plebus', token: 't' } : undefined;
    const tests = new ManualTests(dir, () => checks, gitlab, () => now, post);
    return { tests, test, dir, posted, advance: (ms: number) => (now += ms), checks };
  }

  it('keeps ticks with time and build, also after a restart', () => {
    const { tests, test, dir, checks } = setup();
    expect(tests.tick('19-bot.md', test.steps[0]!.id, true)).toBeUndefined();
    expect(tests.tick('19-bot.md', 'nope', true)).toBe('Unknown test or step');
    const again = new ManualTests(dir, () => checks, undefined);
    expect(again.view()!.results.ticks['19-bot.md']![test.steps[0]!.id]).toEqual({ at: '2026-12-10T12:00:00.000Z', version: '2.0.0-dev.7' });
  });

  it('comments on the ticket once every step stayed ticked for two minutes', async () => {
    const { tests, test, posted, advance } = setup();
    for (const s of test.steps) tests.tick('19-bot.md', s.id, true);
    advance(REPORT_AFTER_MS - 1);
    await tests.report();
    expect(posted).toEqual([]);
    advance(1);
    await tests.report();
    expect(posted).toHaveLength(1);
    expect(posted[0]!.url).toBe('https://git.test/api/v4/projects/misc%2Fplebus/issues/19/notes');
    expect(posted[0]!.body).toContain('2.0.0-dev.7');
    expect(posted[0]!.body).toContain('- [x] Settle.');
    await tests.report();
    expect(posted).toHaveLength(1); // once
  });

  it('takes a tick back before the comment, and reports again after a step was opened again', async () => {
    const { tests, test, posted, advance } = setup();
    for (const s of test.steps) tests.tick('19-bot.md', s.id, true);
    tests.tick('19-bot.md', test.steps[1]!.id, false);
    advance(REPORT_AFTER_MS);
    await tests.report();
    expect(posted).toEqual([]);
    tests.tick('19-bot.md', test.steps[1]!.id, true);
    advance(REPORT_AFTER_MS);
    await tests.report();
    expect(posted).toHaveLength(1);
  });

  it('works without a GitLab token, just without comments', async () => {
    const { tests, test, posted, advance } = setup(false);
    for (const s of test.steps) tests.tick('19-bot.md', s.id, true);
    advance(REPORT_AFTER_MS);
    await tests.report();
    expect(posted).toEqual([]);
    expect(tests.view()!.comments).toBe(false);
    expect(reportText(test, tests.view()!.results)).toContain('Manuell getestet');
  });
});
