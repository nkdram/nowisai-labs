// The log as an agent sees it. The SQLite engine runs in a worker thread so that a runaway model-written SQL
// statement (a cross join, say) would time out instead of freezing the process: node:sqlite is synchronous.
// A guard only: it never fired in any reported run. Appends are journaled, so a killed worker is rebuilt by replay.
import { Worker } from 'node:worker_threads';
export { isoDay, TOOLS } from './log-core.mjs';

const TIMEOUT_MS = Number(process.env.LOG_QUERY_TIMEOUT_MS || 3000);

export class EventLog {
  constructor() { this.journal = []; this.timeouts = 0; this.#spawn(); }
  #spawn() {
    this.worker = new Worker(new URL('./log-worker.mjs', import.meta.url));
    this.pending = new Map(); this.seq = 0;
    this.worker.on('message', ({ id, out }) => { const p = this.pending.get(id); if (p) { this.pending.delete(id); p(out); } });
    for (const e of this.journal) this.worker.postMessage({ op: 'append', args: [e] });
  }
  append(e) { this.journal.push(e); this.worker.postMessage({ op: 'append', args: [e] }); }
  count() { return this.journal.length; }
  #call(op, ...args) {
    return new Promise((resolve) => {
      const id = ++this.seq; const w = this.worker;
      const timer = setTimeout(() => {
        this.pending.delete(id); this.timeouts++; w.terminate();
        this.#spawn(); // fresh worker, same data
        resolve(`Timed out after ${TIMEOUT_MS} ms: the statement was cancelled. Use a narrower search or a simpler query (no cross joins).`);
      }, TIMEOUT_MS);
      this.pending.set(id, (out) => { clearTimeout(timer); resolve(out); });
      w.postMessage({ id, op, args });
    });
  }
  describe() { return this.#call('describe'); }
  search(query, limit) { return this.#call('search', query, limit); }
  query(sql) { return this.#call('query', sql); }
  close() { this.worker.terminate(); }
}
