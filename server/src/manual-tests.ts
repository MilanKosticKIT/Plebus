// The test page on dev (#73): the manual tests of the new features (tests/manual/, built into
// client/dist/tests/checks.json by ci/manual-tests.ts) to tick off while playing them through.
// The ticks live in DATA_DIR/manual-tests.json with time and build. Once every step of a test
// stays ticked for REPORT_AFTER_MS, the server comments on its ticket in GitLab (with
// GITLAB_TESTS_TOKEN; without it the page works the same, only without comments).
// Like the admin view: only from the LAN or VPN, writes need X-Plebus-Admin: 1.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { ManualTest, ManualTestsFile } from '../../ci/manual-tests.ts';
import { adminAllowed } from './admin.ts';

/** Every step ticked this long (game-free real time) before the ticket gets its comment: time to take a tick back. */
export const REPORT_AFTER_MS = 2 * 60_000;

export interface Tick {
  at: string;
  version: string;
}

export interface ManualTestResults {
  /** file → step id → when and on which build it was ticked. */
  ticks: Record<string, Record<string, Tick>>;
  /** file → the build its ticket was told about. */
  reported: Record<string, string>;
}

export interface GitLabTarget {
  api: string;
  project: string;
  token: string;
}

export function gitLabFrom(env: NodeJS.ProcessEnv = process.env): GitLabTarget | undefined {
  const token = env.GITLAB_TESTS_TOKEN;
  if (!token) return undefined;
  return {
    api: env.GITLAB_API_URL ?? 'https://git.milan-kostic.ch/api/v4',
    project: env.GITLAB_PROJECT ?? 'misc/plebus',
    token,
  };
}

/** The ticket comment for a fully tested test (German, like every ticket). */
export function reportText(test: ManualTest, results: ManualTestResults): string {
  const ticks = results.ticks[test.file] ?? {};
  const versions = [...new Set(test.steps.map((s) => ticks[s.id]?.version).filter(Boolean))];
  const steps = test.steps.map((s) => `- [x] ${s.text}`).join('\n');
  return `Manuell getestet auf dev (${versions.join(', ')}) über die Testseite /tests/:\n\n${steps}`;
}

export class ManualTests {
  private results: ManualTestResults;
  private readonly file: string;
  /** The built list of tests; read again on every call, so a new build needs no restart. */
  private readonly checks: () => ManualTestsFile | undefined;
  private readonly gitlab: GitLabTarget | undefined;
  private readonly now: () => number;
  private readonly post: typeof fetch;

  constructor(
    dataDir: string,
    checks: () => ManualTestsFile | undefined,
    gitlab: GitLabTarget | undefined = gitLabFrom(),
    now: () => number = Date.now,
    post: typeof fetch = fetch,
  ) {
    this.checks = checks;
    this.gitlab = gitlab;
    this.now = now;
    this.post = post;
    this.file = join(dataDir, 'manual-tests.json');
    this.results = existsSync(this.file) ? (JSON.parse(readFileSync(this.file, 'utf8')) as ManualTestResults) : { ticks: {}, reported: {} };
  }

  private save(): void {
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.results, null, 2));
    renameSync(`${this.file}.tmp`, this.file);
  }

  view(): { version: string; dev: boolean; comments: boolean; tests: ManualTest[]; results: ManualTestResults } | undefined {
    const checks = this.checks();
    if (!checks) return undefined;
    return { version: checks.version, dev: checks.dev, comments: this.gitlab !== undefined, tests: checks.tests, results: this.results };
  }

  tick(file: string, step: string, done: boolean): string | undefined {
    const checks = this.checks();
    const test = checks?.tests.find((t) => t.file === file);
    if (!checks || !test || !test.steps.some((s) => s.id === step)) return 'Unknown test or step';
    const ticks = (this.results.ticks[file] ??= {});
    if (done) ticks[step] = { at: new Date(this.now()).toISOString(), version: checks.version };
    else {
      delete ticks[step];
      delete this.results.reported[file];
    }
    this.save();
    return undefined;
  }

  /** Tests whose every step is ticked, the last one at least REPORT_AFTER_MS ago, and not reported yet. */
  dueReports(): ManualTest[] {
    const checks = this.checks();
    if (!checks) return [];
    return checks.tests.filter((test) => {
      if (!test.ticket || this.results.reported[test.file]) return false;
      const ticks = this.results.ticks[test.file] ?? {};
      const times = test.steps.map((s) => ticks[s.id]?.at);
      if (times.some((t) => t === undefined)) return false;
      const last = Math.max(...times.map((t) => Date.parse(t!)));
      return this.now() - last >= REPORT_AFTER_MS;
    });
  }

  /** Comments on the tickets of finished tests; runs every minute. */
  async report(): Promise<void> {
    if (!this.gitlab) return;
    const { api, project, token } = this.gitlab;
    for (const test of this.dueReports()) {
      const res = await this.post(`${api}/projects/${encodeURIComponent(project)}/issues/${test.ticket}/notes`, {
        method: 'POST',
        headers: { 'PRIVATE-TOKEN': token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: reportText(test, this.results) }),
      }).catch(() => undefined);
      if (!res?.ok) {
        console.error(`manual tests: comment on #${test.ticket} failed (${res?.status ?? 'no answer'})`);
        continue;
      }
      this.results.reported[test.file] = this.checks()!.version;
      this.save();
      console.log(`manual tests: reported ${test.file} on #${test.ticket}`);
    }
  }
}

/** Reads client/dist/tests/checks.json (ci/manual-tests.ts), if the build made one. */
export function checksFrom(clientDir: string): () => ManualTestsFile | undefined {
  const path = join(clientDir, 'tests', 'checks.json');
  return () => {
    try {
      return JSON.parse(readFileSync(path, 'utf8')) as ManualTestsFile;
    } catch {
      return undefined;
    }
  };
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown> | undefined> {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 2048) return undefined;
  }
  try {
    const value = JSON.parse(raw) as unknown;
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** /api/tests (GET: tests and ticks) and /api/tests/tick (POST {file, step, done}). Only on dev builds. */
export async function handleManualTests(req: IncomingMessage, res: ServerResponse, path: string, tests: ManualTests): Promise<void> {
  if (!adminAllowed(req)) return send(res, 403, { error: 'The test page is only open in the LAN or VPN' });
  const view = tests.view();
  if (!view?.dev) return send(res, 404, { error: 'The test page is only on dev builds' });
  if (req.method === 'GET' && (path === '' || path === '/')) return send(res, 200, view);
  if (req.method === 'POST' && path === '/tick') {
    if (req.headers['x-plebus-admin'] !== '1') return send(res, 403, { error: 'Missing X-Plebus-Admin header' });
    const body = await readBody(req);
    if (!body || typeof body.file !== 'string' || typeof body.step !== 'string' || typeof body.done !== 'boolean') {
      return send(res, 400, { error: 'Send {file, step, done}' });
    }
    const error = tests.tick(body.file, body.step, body.done);
    return error ? send(res, 400, { error }) : send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'Unknown request' });
}
