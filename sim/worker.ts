// One simulator thread for sim/cli.ts --workers: plays the games it is sent and sends back
// the results.
import { parentPort } from 'node:worker_threads';
import { simulate, type SimOptions } from './simulate.ts';

parentPort!.on('message', (options: SimOptions) => parentPort!.postMessage(simulate(options)));
