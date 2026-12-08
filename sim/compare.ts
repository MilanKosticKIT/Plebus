// Compares two simulator reports (medians.json from sim/cli.ts) and lists what moved, for the
// nightly run: which milestone comes earlier or later, which bottleneck grew.
//
//   node sim/compare.ts <previous medians.json> <new medians.json> [previous commit] [new commit]
//
// Prints Markdown. Changes under 5 % (and under 1 for small numbers) are left out as noise.
import { readFileSync } from 'node:fs';

type Medians = Record<string, Record<string, number | null>>;
const [before, after, fromCommit = 'previous', toCommit = 'now'] = process.argv.slice(2);
if (!before || !after) {
  console.error('usage: node sim/compare.ts <previous medians.json> <new medians.json> [from] [to]');
  process.exit(2);
}
const a: Medians = JSON.parse(readFileSync(before, 'utf8'));
const b: Medians = JSON.parse(readFileSync(after, 'utf8'));

const show = (v: number | null | undefined) => (v === null || v === undefined ? '–' : String(v));
const rows: string[] = [];
for (const setting of Object.keys(b)) {
  for (const [row, now] of Object.entries(b[setting]!)) {
    const was = a[setting]?.[row];
    if (was === now) continue;
    if (typeof was === 'number' && typeof now === 'number') {
      const diff = now - was;
      if (Math.abs(diff) < 1 && Math.abs(diff) < Math.abs(was) * 0.05) continue;
      if (Math.abs(diff) < Math.abs(was) * 0.05) continue;
      const pct = was ? ` (${diff > 0 ? '+' : ''}${Math.round((diff / Math.abs(was)) * 100)} %)` : '';
      rows.push(`| ${setting} | ${row} | ${show(was)} | ${show(now)}${pct} |`);
    } else rows.push(`| ${setting} | ${row} | ${show(was)} | ${show(now)} |`);
  }
}
console.log(`## Changes ${fromCommit} → ${toCommit}\n`);
console.log(
  rows.length
    ? ['| Setting | Row | Before | Now |', '| --- | --- | ---: | ---: |', ...rows].join('\n')
    : 'Nothing moved by 5 % or more.',
);
