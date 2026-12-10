import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Reports } from '../src/reports.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
const store = () => {
  const dir = mkdtempSync(join(tmpdir(), 'plebus-reports-'));
  dirs.push(dir);
  return { dir, reports: new Reports(dir) };
};

const REPORT = { id: 'mr-82', mr: 82, tickets: [19], title: 'Computergegner', summary: 'Ein Bot spielt mit.', body: '# Was\n- Bot', mergedAt: '2026-12-10T18:00:00Z' };

describe('merge reports (#74)', () => {
  it('stores reports as files, newest first, and keeps them over a restart', () => {
    const { dir, reports } = store();
    expect(reports.put(REPORT)).toMatchObject({ id: 'mr-82', images: [] });
    reports.put({ ...REPORT, id: 'mr-86', mr: 86, mergedAt: '2026-12-10T19:00:00Z' });
    expect(new Reports(dir).list().map((r) => r.id)).toEqual(['mr-86', 'mr-82']);
  });

  it('refuses bad ids and missing text', () => {
    const { reports } = store();
    expect(reports.put({ ...REPORT, id: '../x' })).toBe('id: lower-case letters, digits and -');
    expect(reports.put({ ...REPORT, summary: undefined })).toBe('Send title, summary and body');
  });

  it('keeps pictures and the read mark when a report is written again', () => {
    const { reports } = store();
    reports.put(REPORT);
    expect(reports.addImage('mr-82', 'panel.png', Buffer.from('png'))).toBeUndefined();
    expect(reports.addImage('mr-82', '../evil.png', Buffer.from('x'))).toMatch(/Image name/);
    expect(reports.image('mr-82', 'panel.png')).toEqual({ data: Buffer.from('png'), type: 'image/png' });
    expect(reports.markRead('mr-82', true)).toBeUndefined();
    reports.put({ ...REPORT, summary: 'Neu formuliert.' });
    expect(reports.get('mr-82')).toMatchObject({ summary: 'Neu formuliert.', images: ['panel.png'] });
    expect(reports.get('mr-82')!.readAt).toBeDefined();
    reports.markRead('mr-82', false);
    expect(reports.get('mr-82')!.readAt).toBeUndefined();
  });
});
