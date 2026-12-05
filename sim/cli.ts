// Runs the balancing simulator over map types, start amounts and seeds and writes a report.
//
//   node sim/cli.ts [--seeds 1-5] [--maps island,coast,lakes,land] [--starts little,middle,much]
//                   [--minutes 120] [--out sim-report]
//
// Writes report.json (all runs), summary.md (medians per setting, printed as well) and one
// CSV timeline per run in runs/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MapType, StartLevel } from '../shared/src/index.ts';
import { simulate, timelineCsv, type SimResult } from './simulate.ts';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : fallback;
}

function seedList(spec: string): number[] {
  return spec.split(',').flatMap((part) => {
    const [a, b] = part.split('-').map(Number);
    return b === undefined ? [a!] : Array.from({ length: b - a! + 1 }, (_, i) => a! + i);
  });
}

const seeds = seedList(arg('seeds', '1-5'));
const maps = arg('maps', 'island,coast,lakes,land').split(',') as MapType[];
const starts = arg('starts', 'little,middle,much').split(',') as StartLevel[];
const minutes = Number(arg('minutes', '120'));
const out = arg('out', 'sim-report');

const median = (values: (number | null)[]): number | null => {
  const known = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
  // Reached in fewer than half the runs: no median.
  if (known.length * 2 < values.length) return null;
  const all = [...known, ...Array<number>(values.length - known.length).fill(Infinity)].sort((a, b) => a - b);
  const m = all[Math.floor((all.length - 1) / 2)]!;
  return Number.isFinite(m) ? Math.round(m * 10) / 10 : null;
};

mkdirSync(join(out, 'runs'), { recursive: true });
const results: SimResult[] = [];
const started = Date.now();
for (const mapType of maps) {
  for (const start of starts) {
    for (const seed of seeds) {
      const result = simulate({ seed, mapType, start, minutes });
      results.push(result);
      writeFileSync(join(out, 'runs', `${mapType}-${start}-${seed}.csv`), timelineCsv(result));
    }
  }
}

const keys = Object.keys(results[0]!.milestones);
const lines = [
  `# Balancing simulator`,
  ``,
  `${results.length} runs (${maps.join(', ')} × ${starts.join(', ')} × seeds ${seeds.join(', ')}), ${minutes} game minutes each, ` +
    `${((Date.now() - started) / 1000).toFixed(1)} s.`,
  `Minutes until the bot first reached each milestone, median over the seeds; – = in fewer than half the runs.`,
  ``,
  `| Milestone | ${maps.flatMap((m) => starts.map((s) => `${m} ${s}`)).join(' | ')} |`,
  `| --- | ${maps.flatMap(() => starts.map(() => '---:')).join(' | ')} |`,
];
const group = (m: MapType, s: StartLevel) => results.filter((r) => r.settings.mapType === m && r.settings.start === s);
for (const key of keys) {
  lines.push(`| ${key} | ${maps.flatMap((m) => starts.map((s) => median(group(m, s).map((r) => r.milestones[key]!)) ?? '–')).join(' | ')} |`);
}
const bottleneckRows: [string, (r: SimResult) => number][] = [
  ['hungry house-minutes', (r) => r.bottlenecks.hungryHouses],
  ['blocked producer-minutes', (r) => r.bottlenecks.blockedProducers],
  ['starved workshop-minutes', (r) => r.bottlenecks.starvedWorkshops],
  ['unpaid building-minutes', (r) => r.bottlenecks.unpaidBuildings],
  ['minutes saving for wood', (r) => r.bottlenecks.waitingFor.wood ?? 0],
  ['minutes saving for stone', (r) => r.bottlenecks.waitingFor.stone ?? 0],
  ['minutes saving for money', (r) => r.bottlenecks.waitingFor.money ?? 0],
  ['residents at the end', (r) => r.final.residents],
  ['money at the end', (r) => r.final.money],
  ['highest building level', (r) => r.final.topLevel],
];
lines.push(`| **Bottlenecks and end state** | ${maps.flatMap(() => starts.map(() => '')).join(' | ')} |`);
for (const [label, value] of bottleneckRows) {
  lines.push(`| ${label} | ${maps.flatMap((m) => starts.map((s) => median(group(m, s).map(value)) ?? '–')).join(' | ')} |`);
}
const summary = lines.join('\n') + '\n';

writeFileSync(join(out, 'summary.md'), summary);
writeFileSync(join(out, 'report.json'), JSON.stringify(results.map(({ timeline, ...rest }) => ({ ...rest, timeline: `runs/${rest.settings.mapType}-${rest.settings.start}-${rest.settings.seed}.csv` })), null, 1));
console.log(summary);
