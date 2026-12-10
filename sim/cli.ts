// Runs the balancing simulator over map types, start amounts and seeds and writes a report.
//
//   node sim/cli.ts [--seeds 1-5] [--maps island,coast,lakes,land] [--starts little,middle,much]
//                   [--minutes 120] [--workers 1] [--out sim-report]
//
// Writes report.json (all runs), summary.md (medians per setting, printed as well),
// medians.json (the same numbers for sim/compare.ts) and one CSV timeline per run in runs/.
// --workers plays that many games at once in threads (CI: 4, the cores of a job pod).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { MapType, StartLevel } from '../shared/src/index.ts';
import { simulate, timelineCsv, type SimOptions, type SimResult } from './simulate.ts';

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
const workers = Math.max(1, Number(arg('workers', '1')));
/** 2: two bots share each map (a duel); the table follows the first, a section compares them. */
const bots = Math.max(1, Number(arg('bots', '1')));

const median = (values: (number | null)[]): number | null => {
  const known = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
  // Reached in fewer than half the runs: no median.
  if (known.length * 2 < values.length) return null;
  const all = [...known, ...Array<number>(values.length - known.length).fill(Infinity)].sort((a, b) => a - b);
  const m = all[Math.floor((all.length - 1) / 2)]!;
  return Number.isFinite(m) ? Math.round(m * 10) / 10 : null;
};

/** Plays all games, in `workers` threads; the results keep the order of the tasks. */
async function playAll(tasks: SimOptions[]): Promise<SimResult[]> {
  if (workers === 1) return tasks.map((t) => simulate(t));
  const results: SimResult[] = new Array(tasks.length);
  let next = 0;
  const thread = () =>
    new Promise<void>((resolve, reject) => {
      const worker = new Worker(new URL('./worker.ts', import.meta.url));
      const give = () => {
        if (next >= tasks.length) return void worker.terminate().then(() => resolve());
        const i = next++;
        worker.once('message', (r: SimResult) => {
          results[i] = r;
          give();
        });
        worker.postMessage(tasks[i]);
      };
      worker.on('error', reject);
      give();
    });
  await Promise.all(Array.from({ length: Math.min(workers, tasks.length) }, thread));
  return results;
}

mkdirSync(join(out, 'runs'), { recursive: true });
const started = Date.now();
const tasks = maps.flatMap((mapType) => starts.flatMap((start) => seeds.map((seed) => ({ seed, mapType, start, minutes, bots }))));
const results = await playAll(tasks);
for (const r of results) {
  const { mapType, start, seed } = r.settings;
  writeFileSync(join(out, 'runs', `${mapType}-${start}-${seed}.csv`), timelineCsv(r));
}

const keys = Object.keys(results[0]!.milestones);
const lines = [
  bots > 1 ? `# Balancing simulator: two bots on each map` : `# Balancing simulator`,
  ``,
  `${results.length} runs (${maps.join(', ')} × ${starts.join(', ')} × seeds ${seeds.join(', ')}), ${minutes} game minutes each, ` +
    `${((Date.now() - started) / 1000).toFixed(1)} s with ${workers} thread${workers > 1 ? 's' : ''}.`,
  `Minutes until the bot first reached each milestone, median over the seeds; – = in fewer than half the runs.`,
  ``,
  `| Milestone | ${maps.flatMap((m) => starts.map((s) => `${m} ${s}`)).join(' | ')} |`,
  `| --- | ${maps.flatMap(() => starts.map(() => '---:')).join(' | ')} |`,
];
const group = (m: MapType, s: StartLevel) => results.filter((r) => r.settings.mapType === m && r.settings.start === s);
/** Every number of the table by setting ("island little") and row, for sim/compare.ts. */
const medians: Record<string, Record<string, number | null>> = {};
const note = (m: MapType, s: StartLevel, row: string, value: number | null) => ((medians[`${m} ${s}`] ??= {})[row] = value);
for (const key of keys) {
  const cells = maps.flatMap((m) => starts.map((s) => {
    const value = median(group(m, s).map((r) => r.milestones[key]!));
    note(m, s, key, value);
    return value ?? '–';
  }));
  lines.push(`| ${key} | ${cells.join(' | ')} |`);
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
  ['buildings at the end', (r) => r.final.buildings],
  ['average building level', (r) => r.final.avgLevel],
];
lines.push(`| **Bottlenecks and end state** | ${maps.flatMap(() => starts.map(() => '')).join(' | ')} |`);
for (const [label, value] of bottleneckRows) {
  const cells = maps.flatMap((m) => starts.map((s) => {
    const v = median(group(m, s).map(value));
    note(m, s, label, v);
    return v ?? '–';
  }));
  lines.push(`| ${label} | ${cells.join(' | ')} |`);
}
if (results[0]!.duel) {
  // Missing values (e.g. no mine at all) are -1 in the runs; the median ignores them as unreached.
  lines.push(`| **Two bots: the rival and the ore** | ${maps.flatMap(() => starts.map(() => '')).join(' | ')} |`);
  for (const label of Object.keys(results[0]!.duel)) {
    const cells = maps.flatMap((m) => starts.map((s) => {
      const v = median(group(m, s).map((r) => (r.duel![label]! < 0 ? null : r.duel![label]!)));
      note(m, s, label, v);
      return v ?? '–';
    }));
    lines.push(`| ${label} | ${cells.join(' | ')} |`);
  }
}
const summary = lines.join('\n') + '\n';

writeFileSync(join(out, 'summary.md'), summary);
writeFileSync(join(out, 'medians.json'), JSON.stringify(medians, null, 1));
writeFileSync(join(out, 'report.json'), JSON.stringify(results.map(({ timeline, ...rest }) => ({ ...rest, timeline: `runs/${rest.settings.mapType}-${rest.settings.start}-${rest.settings.seed}.csv` })), null, 1));
console.log(summary);
