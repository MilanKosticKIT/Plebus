// Merge reports on dev (#74): Claude writes one report per merge into develop (what changed, why,
// how to try it, screenshots), Milan reads them on /develop/ and ticks them off. Stored as files
// in DATA_DIR/reports/<id>/ (report.json and its images), not in GitLab; later maybe a project
// of its own with a database for every project. Like the admin view: LAN or VPN only, writes
// need X-Plebus-Admin: 1; only dev builds open it.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { adminAllowed } from './admin.ts';

export interface Report {
  /** File-safe id, e.g. `mr-82`. */
  id: string;
  /** The merge request, if the report is about one. */
  mr?: number;
  tickets?: number[];
  title: string;
  /** One or two sentences for the tile. */
  summary: string;
  /** The full report, Markdown (headings, lists, bold, code, links). */
  body: string;
  /** When it was merged (ISO); the tiles go newest first. */
  mergedAt: string;
  /** Pictures in the report's folder, shown under the text. */
  images: string[];
  /** When Milan ticked it as read; read reports leave the "new" tab. */
  readAt?: string;
  /** Milan's comments and Claude's answers, oldest first (#75). */
  comments?: ReportComment[];
}

export interface ReportComment {
  at: string;
  /** `milan` writes on the page, `claude` answers through the API. */
  by: 'milan' | 'claude';
  text: string;
}

/** A comment at most this long. */
export const MAX_COMMENT = 4000;

const ID = /^[a-z0-9][a-z0-9-]{0,62}$/;
const IMAGE = /^[a-z0-9][a-z0-9_-]{0,62}\.(png|webp|jpg)$/;
const TYPES: Record<string, string> = { png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg' };
const MAX_JSON = 256 * 1024;
const MAX_IMAGE = 6 * 1024 * 1024;

export class Reports {
  private readonly dir: string;

  constructor(dataDir: string) {
    this.dir = join(dataDir, 'reports');
  }

  private file(id: string): string {
    return join(this.dir, id, 'report.json');
  }

  get(id: string): Report | undefined {
    if (!ID.test(id) || !existsSync(this.file(id))) return undefined;
    return JSON.parse(readFileSync(this.file(id), 'utf8')) as Report;
  }

  list(): Report[] {
    if (!existsSync(this.dir)) return [];
    return readdirSync(this.dir)
      .map((id) => this.get(id))
      .filter((r): r is Report => r !== undefined)
      .sort((a, b) => b.mergedAt.localeCompare(a.mergedAt));
  }

  private write(report: Report): void {
    mkdirSync(join(this.dir, report.id), { recursive: true });
    writeFileSync(`${this.file(report.id)}.tmp`, JSON.stringify(report, null, 2));
    renameSync(`${this.file(report.id)}.tmp`, this.file(report.id));
  }

  /** Creates or replaces a report; a replaced one keeps its pictures and stays read if it was. */
  put(input: Record<string, unknown>): Report | string {
    const { id, title, summary, body } = input;
    if (typeof id !== 'string' || !ID.test(id)) return 'id: lower-case letters, digits and -';
    if (typeof title !== 'string' || !title.trim() || typeof summary !== 'string' || typeof body !== 'string') return 'Send title, summary and body';
    const mr = typeof input.mr === 'number' && Number.isInteger(input.mr) ? input.mr : undefined;
    const tickets = Array.isArray(input.tickets) ? input.tickets.filter((t): t is number => Number.isInteger(t)) : undefined;
    const mergedAt = typeof input.mergedAt === 'string' && !Number.isNaN(Date.parse(input.mergedAt)) ? input.mergedAt : new Date().toISOString();
    const old = this.get(id);
    const report: Report = {
      id,
      ...(mr !== undefined ? { mr } : {}),
      ...(tickets?.length ? { tickets } : {}),
      title: title.trim(),
      summary: summary.trim(),
      body,
      mergedAt,
      images: old?.images ?? [],
      ...(old?.readAt ? { readAt: old.readAt } : {}),
      ...(old?.comments?.length ? { comments: old.comments } : {}),
    };
    this.write(report);
    return report;
  }

  addImage(id: string, name: string, data: Buffer): string | undefined {
    const report = this.get(id);
    if (!report) return 'Unknown report';
    if (!IMAGE.test(name)) return 'Image name: lower-case, ending in .png, .webp or .jpg';
    writeFileSync(join(this.dir, id, name), data);
    if (!report.images.includes(name)) report.images.push(name);
    this.write(report);
    return undefined;
  }

  image(id: string, name: string): { data: Buffer; type: string } | undefined {
    const report = this.get(id);
    if (!report || !IMAGE.test(name) || !report.images.includes(name)) return undefined;
    return { data: readFileSync(join(this.dir, id, name)), type: TYPES[name.split('.').pop()!]! };
  }

  /** Adds a comment; a new one from Milan brings the report back to "new" until it is read again. */
  comment(id: string, by: unknown, text: unknown): string | undefined {
    const report = this.get(id);
    if (!report) return 'Unknown report';
    if (by !== 'milan' && by !== 'claude') return 'by: milan or claude';
    if (typeof text !== 'string' || !text.trim()) return 'Write something';
    if (text.length > MAX_COMMENT) return `At most ${MAX_COMMENT} characters`;
    (report.comments ??= []).push({ at: new Date().toISOString(), by, text: text.trim() });
    // An answer from Claude shows as new on the page.
    if (by === 'claude') delete report.readAt;
    this.write(report);
    return undefined;
  }

  /** Reports whose last comment is Milan's: waiting for an answer from Claude. */
  unanswered(): Report[] {
    return this.list().filter((r) => r.comments?.at(-1)?.by === 'milan');
  }

  markRead(id: string, read: boolean): string | undefined {
    const report = this.get(id);
    if (!report) return 'Unknown report';
    if (read) report.readAt = new Date().toISOString();
    else delete report.readAt;
    this.write(report);
    return undefined;
  }
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readRaw(req: IncomingMessage, limit: number): Promise<Buffer | undefined> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) return undefined;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

/**
 * /api/reports: GET the list; GET /unanswered (Milan's comments waiting for an answer); GET /<id>;
 * GET /<id>/img/<name>; POST (JSON report) creates or replaces; POST /<id>/img/<name> (the
 * picture as body) adds a picture; POST /<id>/comments {text, by}; POST /<id>/read {read}.
 */
export async function handleReports(req: IncomingMessage, res: ServerResponse, path: string, reports: Reports, dev: () => boolean): Promise<void> {
  if (!adminAllowed(req)) return send(res, 403, { error: 'The reports are only open in the LAN or VPN' });
  if (!dev()) return send(res, 404, { error: 'The reports are only on dev builds' });
  const method = req.method ?? 'GET';
  if (method !== 'GET' && req.headers['x-plebus-admin'] !== '1') return send(res, 403, { error: 'Missing X-Plebus-Admin header' });
  const parts = path.split('/').filter(Boolean);
  if (method === 'GET' && parts.length === 0) return send(res, 200, { reports: reports.list() });
  if (method === 'GET' && parts.length === 1 && parts[0] === 'unanswered') return send(res, 200, { reports: reports.unanswered() });
  if (method === 'GET' && parts.length === 1) {
    const report = reports.get(parts[0]!);
    return report ? send(res, 200, report) : send(res, 404, { error: 'Unknown report' });
  }
  if (method === 'GET' && parts.length === 3 && parts[1] === 'img') {
    const image = reports.image(parts[0]!, parts[2]!);
    if (!image) return send(res, 404, { error: 'Unknown picture' });
    res.writeHead(200, { 'Content-Type': image.type, 'Cache-Control': 'private, max-age=3600' }).end(image.data);
    return;
  }
  if (method === 'POST' && parts.length === 0) {
    const raw = await readRaw(req, MAX_JSON);
    let input: unknown;
    try {
      input = JSON.parse(raw?.toString('utf8') ?? '');
    } catch {
      return send(res, 400, { error: 'Send a JSON report' });
    }
    if (typeof input !== 'object' || input === null) return send(res, 400, { error: 'Send a JSON report' });
    const result = reports.put(input as Record<string, unknown>);
    return typeof result === 'string' ? send(res, 400, { error: result }) : send(res, 200, result);
  }
  if (method === 'POST' && parts.length === 3 && parts[1] === 'img') {
    const data = await readRaw(req, MAX_IMAGE);
    if (!data?.length) return send(res, 400, { error: `Send the picture as the body, at most ${MAX_IMAGE / 1024 / 1024} MB` });
    const error = reports.addImage(parts[0]!, parts[2]!, data);
    return error ? send(res, 400, { error }) : send(res, 200, { ok: true });
  }
  if (method === 'POST' && parts.length === 2 && parts[1] === 'comments') {
    const raw = await readRaw(req, 16 * 1024);
    let input: { by?: unknown; text?: unknown };
    try {
      input = JSON.parse(raw?.toString('utf8') || '{}') as typeof input;
    } catch {
      return send(res, 400, { error: 'Send {text, by}' });
    }
    const error = reports.comment(parts[0]!, input.by ?? 'milan', input.text);
    return error ? send(res, 400, { error }) : send(res, 200, reports.get(parts[0]!));
  }
  if (method === 'POST' && parts.length === 2 && parts[1] === 'read') {
    const raw = await readRaw(req, 1024);
    let read = true;
    try {
      read = (JSON.parse(raw?.toString('utf8') || '{}') as { read?: boolean }).read !== false;
    } catch {
      return send(res, 400, { error: 'Send {read: true|false}' });
    }
    const error = reports.markRead(parts[0]!, read);
    return error ? send(res, 400, { error }) : send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'Unknown request' });
}
