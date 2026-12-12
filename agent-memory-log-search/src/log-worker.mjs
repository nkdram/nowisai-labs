import { parentPort } from 'node:worker_threads';
import { LogCore } from './log-core.mjs';

const core = new LogCore();
parentPort.on('message', ({ id, op, args }) => {
  if (op === 'append') { core.append(args[0]); return; }
  parentPort.postMessage({ id, out: core[op](...args) });
});
