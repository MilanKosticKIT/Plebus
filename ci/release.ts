// Releases: package.json's version is the release number, CHANGELOG.md says what is new.
//
//   node ci/release.ts --check   (node job) CHANGELOG.md has a section for the version
//   node ci/release.ts           (version job on main, after prod is deployed)
//
// The version job creates tag v<version> and a GitLab release with the CHANGELOG section,
// once per version: a merge into main without a new version changes nothing (409 from the
// API). A minor or major release (x.y.0) also gets the encyclopedia: it is copied into
// encyclopedia/, the job's artifact, and linked from the release. Uses CI_JOB_TOKEN only.
import { cpSync, readFileSync, rmSync } from 'node:fs';

const version: string = JSON.parse(readFileSync('package.json', 'utf8')).version;
const tag = `v${version}`;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

if (!/^\d+\.\d+\.\d+$/.test(version)) fail(`package.json version ${version} is not x.y.z`);

/** The text under "## <version>" in CHANGELOG.md, up to the next "## ". */
function changelog(): string {
  const lines = readFileSync('CHANGELOG.md', 'utf8').split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${version} `) || l === `## ${version}`);
  if (start < 0) fail(`CHANGELOG.md has no section "## ${version}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  const text = lines.slice(start + 1, end < 0 ? undefined : end).join('\n').trim();
  if (!text) fail(`CHANGELOG.md section ${version} is empty`);
  return text;
}

const notes = changelog();
if (process.argv.includes('--check')) {
  console.log(`version ${version}: CHANGELOG.md ok`);
  process.exit(0);
}

const env = (name: string) => process.env[name] ?? fail(`${name} is not set (runs in GitLab CI only)`);
const api = env('CI_API_V4_URL');
const project = env('CI_PROJECT_ID');
const minor = version.endsWith('.0');
const artifact = `${env('CI_PROJECT_URL')}/-/jobs/${env('CI_JOB_ID')}/artifacts`;
const prod = process.env.PROD_URL;

const links = minor
  ? [
      { name: `Encyclopedia ${version} (HTML, zip)`, url: `${artifact}/download`, link_type: 'other' },
      ...(prod ? [{ name: 'Encyclopedia in the game', url: `${prod}/manual/`, link_type: 'other' }] : []),
    ]
  : [];

// The encyclopedia the node job built (npm run build) goes into this job's artifact, before
// the release links to it.
if (minor) cpSync('client/dist/manual', 'encyclopedia', { recursive: true });

const res = await fetch(`${api}/projects/${project}/releases`, {
  method: 'POST',
  headers: { 'JOB-TOKEN': env('CI_JOB_TOKEN'), 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: `Plebus ${version}`,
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

console.log(`released ${tag}${minor ? ' with the encyclopedia' : ''}`);
