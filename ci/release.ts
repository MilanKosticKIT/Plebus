// Releases: package.json's version is the release number, CHANGELOG.md says what is new.
//
//   node ci/release.ts --check   (node job) CHANGELOG.md has a section for the version
//   node ci/release.ts           (version job on main, after prod is deployed)
//   node ci/release.ts --dev     (version-dev job on develop, after dev is deployed)
//
// The version job creates tag v<version> and a GitLab release with the CHANGELOG section,
// once per version: a merge into main without a new version changes nothing (409 from the
// API). The version-dev job does the same for every merge into develop, as a development
// version v<next>-dev.<pipeline> (ci/version.ts) with CHANGELOG's unreleased section.
// Every release gets its encyclopedia: copied into encyclopedia/, the job's artifact, and
// linked from the release. Uses CI_JOB_TOKEN only.
import { cpSync, readFileSync, rmSync } from 'node:fs';
import { fragmentProblem, readFragments, sectionText, unreleasedNotes } from './changelog.ts';
import { buildVersion } from './version.ts';

const dev = process.argv.includes('--dev');
const build = buildVersion();
const version = build.release;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

if (!/^\d+\.\d+\.\d+$/.test(version)) fail(`package.json version ${version} is not x.y.z`);

/** The text under "## <version>" in CHANGELOG.md, up to the next "## ". */
function changelog(of: string): string {
  const text = sectionText(readFileSync('CHANGELOG.md', 'utf8'), of);
  if (text === undefined) fail(`CHANGELOG.md has no section "## ${of}"`);
  if (!text) fail(`CHANGELOG.md section ${of} is empty`);
  return text;
}

if (process.argv.includes('--check')) {
  changelog(version);
  // Entries waiting for the next release (changelog/unreleased/, ci/changelog.ts).
  const problems = readFragments().map(fragmentProblem).filter((p) => p !== undefined);
  if (problems.length) fail(problems.join('\n'));
  console.log(`version ${version}: CHANGELOG.md ok; this build is ${build.label}`);
  process.exit(0);
}

if (dev && !build.dev) fail('--dev runs on develop only (ci/version.ts)');
const label = dev ? build.label : version;
const tag = `v${label}`;
const notes = dev
  ? `Development build on the way to ${build.next} (after ${version}). Not a release: it shows what dev runs now.\n\n${
      unreleasedNotes('.', build.next) || '_No changelog entries yet._'
    }`
  : changelog(version);

const env = (name: string) => process.env[name] ?? fail(`${name} is not set (runs in GitLab CI only)`);
const api = env('CI_API_V4_URL');
const project = env('CI_PROJECT_ID');
const artifact = `${env('CI_PROJECT_URL')}/-/jobs/${env('CI_JOB_ID')}/artifacts`;
const site = dev ? process.env.DEV_URL : process.env.PROD_URL;

const links = [
  { name: `Encyclopedia ${label} (HTML, zip)`, url: `${artifact}/download`, link_type: 'other' },
  ...(site ? [{ name: dev ? 'Encyclopedia on dev' : 'Encyclopedia in the game', url: `${site}/manual/`, link_type: 'other' }] : []),
];

// The encyclopedia the node job built (npm run build) goes into this job's artifact, before
// the release links to it.
cpSync('client/dist/manual', 'encyclopedia', { recursive: true });

const res = await fetch(`${api}/projects/${project}/releases`, {
  method: 'POST',
  headers: { 'JOB-TOKEN': env('CI_JOB_TOKEN'), 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: dev ? `Plebus ${label} (dev)` : `Plebus ${version}`,
    tag_name: tag,
    ref: env('CI_COMMIT_SHA'),
    description: notes,
    assets: { links },
  }),
});

if (res.status === 409) {
  rmSync('encyclopedia', { recursive: true, force: true });
  console.log(`${tag} is released already; bump the version in package.json (and CHANGELOG.md) for a new release`);
  process.exit(0);
}
if (!res.ok) fail(`creating release ${tag} failed: ${res.status} ${await res.text()}`);

console.log(`released ${tag} with the encyclopedia`);
