// Manual tests (#73): every merge request with something to try out adds a file to
// tests/manual/ (`<ticket>-<topic>.md`): a title with the ticket and a list of steps to tick
// off. The build turns them into client/dist/tests/checks.json for the test page on dev
// (/tests/, server/src/manual-tests.ts).
//
//   # Computer opponent (#19)
//
//   - Start a new game with an easy opponent: it waits until you placed your main base.
//   - …
//
//   node ci/manual-tests.ts          writes client/dist/tests/checks.json (npm run build)
//   node ci/manual-tests.ts check    every file has a title and at least one step
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildVersion } from './version.ts';

export const MANUAL_TESTS_DIR = join('tests', 'manual');

export interface ManualStep {
  /** Stays the same while the step's text does: a changed step is open again. */
  id: string;
  text: string;
}

export interface ManualTest {
  file: string;
  title: string;
  ticket?: number;
  steps: ManualStep[];
}

export interface ManualTestsFile {
  /** The build the page belongs to, e.g. 2.0.0-dev.412. */
  version: string;
  /** Only dev builds open the page. */
  dev: boolean;
  tests: ManualTest[];
}

const stepId = (text: string) => createHash('sha1').update(text).digest('hex').slice(0, 10);

/** One file: `# Title (#ticket)`, then `- ` steps; indented lines continue a step. */
export function parseManualTest(file: string, source: string): ManualTest | { error: string } {
  const lines = source.split('\n');
  const heading = lines.find((l) => l.startsWith('# '));
  if (!heading) return { error: `${file}: needs a title line "# …"` };
  const title = heading.slice(2).trim();
  const ticket = Number(title.match(/\(#(\d+)\)/)?.[1] ?? file.match(/^(\d+)-/)?.[1]) || undefined;
  const steps: string[] = [];
  for (const line of lines) {
    if (line.startsWith('- ')) steps.push(line.slice(2).trim());
    else if (/^\s+\S/.test(line) && steps.length) steps[steps.length - 1] += ` ${line.trim()}`;
  }
  if (!steps.length) return { error: `${file}: needs at least one step "- …"` };
  return { file, title, ticket, steps: steps.map((text) => ({ id: stepId(text), text })) };
}

/** Every test in tests/manual/, by ticket; files that are not valid are listed in `errors`. */
export function readManualTests(root = '.'): { tests: ManualTest[]; errors: string[] } {
  const dir = join(root, MANUAL_TESTS_DIR);
  if (!existsSync(dir)) return { tests: [], errors: [] };
  const tests: ManualTest[] = [];
  const errors: string[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
    const parsed = parseManualTest(file, readFileSync(join(dir, file), 'utf8'));
    if ('error' in parsed) errors.push(parsed.error);
    else tests.push(parsed);
  }
  tests.sort((a, b) => (a.ticket ?? Infinity) - (b.ticket ?? Infinity) || a.file.localeCompare(b.file));
  return { tests, errors };
}

if (import.meta.main) {
  const { tests, errors } = readManualTests();
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  if (process.argv[2] === 'check') {
    console.log(`${tests.length} manual test(s) ok`);
  } else {
    const build = buildVersion();
    const out = join('client', 'dist', 'tests');
    mkdirSync(out, { recursive: true });
    const data: ManualTestsFile = { version: build.label, dev: build.dev, tests };
    writeFileSync(join(out, 'checks.json'), JSON.stringify(data));
    console.log(`manual tests ${build.label}: ${tests.length} in ${out}/checks.json`);
  }
}
