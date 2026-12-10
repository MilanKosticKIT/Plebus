// The version a build shows (main menu, pause menu, encyclopedia) and releases under.
//
//   main, and MRs into main   package.json's version, e.g. 1.4.0
//   develop and everything     <next>-dev.<pipeline>, e.g. 1.5.0-dev.412: a development build on
//   else                       the way to <next>, the version of CHANGELOG.md's
//                              "## <next> – unreleased" section (or the next patch version when
//                              there is none). Locally without CI: <next>-dev.
//
// Every merge into develop becomes such a dev version with its own tag, GitLab release and
// encyclopedia (ci/release.ts --dev); main releases package.json's version as before.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface BuildVersion {
  /** What the build shows and is tagged as (without the "v"). */
  label: string;
  /** package.json's version: the last release, or the one this build is. */
  release: string;
  /** The version a dev build leads to; equals `release` for a release build. */
  next: string;
  dev: boolean;
}

/** The version in the first CHANGELOG.md section titled "## <x.y.z> – unreleased", if any. */
export function unreleasedVersion(changelog: string): string | undefined {
  const first = changelog.split('\n').find((l) => l.startsWith('## '));
  return first?.match(/^## (\d+\.\d+\.\d+) – unreleased\s*$/)?.[1];
}

export function nextPatch(version: string): string {
  const [major, minor, patch] = version.split('.').map(Number) as [number, number, number];
  return `${major}.${minor}.${patch + 1}`;
}

export function buildVersion(root = '.', env: NodeJS.ProcessEnv = process.env): BuildVersion {
  const release: string = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  const main = env.CI_DEFAULT_BRANCH ?? 'main';
  const isRelease = env.CI_COMMIT_BRANCH === main || env.CI_MERGE_REQUEST_TARGET_BRANCH_NAME === main;
  if (isRelease) return { label: release, release, next: release, dev: false };
  const next = unreleasedVersion(readFileSync(join(root, 'CHANGELOG.md'), 'utf8')) ?? nextPatch(release);
  const build = env.CI_PIPELINE_IID;
  return { label: build ? `${next}-dev.${build}` : `${next}-dev`, release, next, dev: true };
}
