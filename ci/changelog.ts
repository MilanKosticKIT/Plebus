// Changelog fragments (#72): every merge request adds its entry as its own file in
// changelog/unreleased/ instead of editing CHANGELOG.md, so merges into develop do not
// conflict there. A release collects them into its dated CHANGELOG section.
//
//   node ci/changelog.ts check                  every fragment is a Markdown list ("- …")
//   node ci/changelog.ts release <x.y.z> [date] version into package.json and package-lock.json,
//                                               the unreleased section dated, fragments moved in
//   node ci/changelog.ts next <x.y.z>           a new empty "## x.y.z – unreleased" on top
//                                               (the release branch into develop)
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const FRAGMENTS_DIR = join('changelog', 'unreleased');

export interface Fragment {
  file: string;
  text: string;
}

/** Ticket number first (#9 before #10), files without one after, then by name. */
function order(a: string, b: string): number {
  const na = Number.parseInt(a, 10);
  const nb = Number.parseInt(b, 10);
  const ka = Number.isNaN(na) ? Infinity : na;
  const kb = Number.isNaN(nb) ? Infinity : nb;
  return ka - kb || a.localeCompare(b);
}

export function readFragments(root = '.'): Fragment[] {
  const dir = join(root, FRAGMENTS_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort(order)
    .map((file) => ({ file, text: readFileSync(join(dir, file), 'utf8').trim() }));
}

/** What is wrong with a fragment, or undefined: a list of entries, nothing else. */
export function fragmentProblem(f: Fragment): string | undefined {
  if (!f.text) return `${f.file} is empty`;
  if (!f.text.startsWith('- ')) return `${f.file} must start with "- " (a Markdown list item)`;
  const stray = f.text.split('\n').find((l) => l.trim() && !/^(- |\s)/.test(l));
  if (stray !== undefined) return `${f.file}: "${stray}" is neither a list item ("- ") nor indented under one`;
  return undefined;
}

/** The text under "## <version>" in a changelog, up to the next "## ", or undefined without that section. */
export function sectionText(changelog: string, version: string): string | undefined {
  const lines = changelog.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${version} `) || l === `## ${version}`);
  if (start < 0) return undefined;
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n').trim();
}

/** The notes of a version that is not released yet: its section's text and every fragment. */
export function unreleasedNotes(root: string, version: string): string {
  const section = sectionText(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'), version) ?? '';
  return [section, ...readFragments(root).map((f) => f.text)].filter(Boolean).join('\n');
}

/**
 * The changelog with "## <version> – unreleased" dated and the fragments appended to its
 * section (after what it already says).
 */
export function releaseChangelog(changelog: string, version: string, date: string, fragments: readonly Fragment[]): string {
  const lines = changelog.split('\n');
  const start = lines.findIndex((l) => l === `## ${version} – unreleased`);
  if (start < 0) throw new Error(`CHANGELOG.md has no section "## ${version} – unreleased"`);
  let end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  if (end < 0) end = lines.length;
  const body = lines.slice(start + 1, end).join('\n').trim();
  const text = [body, ...fragments.map((f) => f.text)].filter(Boolean).join('\n');
  if (!text) throw new Error(`nothing to release: section ${version} is empty and there are no fragments`);
  const tail = lines.slice(end);
  return [...lines.slice(0, start), `## ${version} – ${date}`, '', text, ...(tail.length ? ['', ...tail] : [''])].join('\n');
}

/** The changelog with a new empty "## <version> – unreleased" above the first section. */
export function nextChangelog(changelog: string, version: string): string {
  const lines = changelog.split('\n');
  const first = lines.findIndex((l) => l.startsWith('## '));
  if (first < 0) return `${changelog.trimEnd()}\n\n## ${version} – unreleased\n`;
  if (lines[first] === `## ${version} – unreleased`) return changelog;
  return [...lines.slice(0, first), `## ${version} – unreleased`, '', ...lines.slice(first)].join('\n');
}

function setVersion(root: string, version: string): void {
  const pkgFile = join(root, 'package.json');
  const pkg = readFileSync(pkgFile, 'utf8');
  writeFileSync(pkgFile, pkg.replace(/"version": "[^"]*"/, `"version": "${version}"`));
  const lockFile = join(root, 'package-lock.json');
  if (!existsSync(lockFile)) return;
  const lock = JSON.parse(readFileSync(lockFile, 'utf8'));
  lock.version = version;
  if (lock.packages?.['']) lock.packages[''].version = version;
  writeFileSync(lockFile, `${JSON.stringify(lock, null, 2)}\n`);
}

/** Prepares the release commit: version, dated section with the fragments, fragments deleted. */
export function release(root: string, version: string, date: string): void {
  const file = join(root, 'CHANGELOG.md');
  const fragments = readFragments(root);
  const problems = fragments.map(fragmentProblem).filter((p) => p !== undefined);
  if (problems.length) throw new Error(problems.join('\n'));
  writeFileSync(file, releaseChangelog(readFileSync(file, 'utf8'), version, date, fragments));
  for (const f of fragments) rmSync(join(root, FRAGMENTS_DIR, f.file));
  setVersion(root, version);
}

if (import.meta.main) {
  const [command, version, date = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
  const needVersion = () => {
    if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
      console.error(`usage: node ci/changelog.ts ${command} <x.y.z>`);
      process.exit(1);
    }
    return version;
  };
  if (command === 'check') {
    const fragments = readFragments();
    const problems = fragments.map(fragmentProblem).filter((p) => p !== undefined);
    if (problems.length) {
      console.error(problems.join('\n'));
      process.exit(1);
    }
    console.log(`${fragments.length} changelog fragment(s) ok`);
  } else if (command === 'release') {
    const v = needVersion();
    release('.', v, date);
    console.log(`release ${v} (${date}) prepared: package.json, package-lock.json, CHANGELOG.md; fragments moved in`);
  } else if (command === 'next') {
    const v = needVersion();
    writeFileSync('CHANGELOG.md', nextChangelog(readFileSync('CHANGELOG.md', 'utf8'), v));
    console.log(`CHANGELOG.md: "## ${v} – unreleased" on top`);
  } else {
    console.error('usage: node ci/changelog.ts check | release <x.y.z> [date] | next <x.y.z>');
    process.exit(1);
  }
}
