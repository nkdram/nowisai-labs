// The memory: an append-only SQLite log with an FTS5 index, and the three tools an agent gets over it
// (describe, search, query), shaped after the single-session setup in the essay.
import { DatabaseSync } from 'node:sqlite';

const MONTHS = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
/** "1:56 pm on 8 May, 2023" -> "2023-05-08" */
export function isoDay(s) {
  const m = s.match(/(\d{1,2}) ([A-Za-z]+),? (\d{4})/);
  return m ? `${m[3]}-${String(MONTHS[m[2]]).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

export class LogCore {
  constructor() {
    this.db = new DatabaseSync(':memory:');
    this.db.exec(`
      CREATE TABLE events (
        id INTEGER PRIMARY KEY,          -- append order
        kind TEXT NOT NULL,              -- 'turn' (verbatim) or 'note' (derived, optional)
        conv TEXT, session INTEGER, day TEXT, ts TEXT,
        speaker TEXT, ref TEXT,          -- ref: dataset turn id, or for a note the turn ids it points at
        text TEXT NOT NULL
      );
      CREATE VIRTUAL TABLE events_fts USING fts5(text, speaker, content='events', content_rowid='id', tokenize='porter unicode61');
    `);
    this.ins = this.db.prepare('INSERT INTO events (kind, conv, session, day, ts, speaker, ref, text) VALUES (?,?,?,?,?,?,?,?)');
    this.fts = this.db.prepare('INSERT INTO events_fts (rowid, text, speaker) VALUES (?,?,?)');
  }
  append(e) {
    const r = this.ins.run(e.kind ?? 'turn', e.conv ?? null, e.session ?? null, e.day ?? null, e.ts ?? null, e.speaker ?? null, e.ref ?? null, e.text);
    this.fts.run(Number(r.lastInsertRowid), e.text, e.speaker ?? '');
    return Number(r.lastInsertRowid);
  }
  count() { return this.db.prepare('SELECT count(*) n FROM events').get().n; }

  // ---- tools -------------------------------------------------------------------------------------------
  fmt(r, max = 400) { return `#${r.id} ${r.kind === 'note' ? '[note] ' : ''}${r.conv ? r.conv + ' ' : ''}${r.day ?? ''} ${r.speaker ? r.speaker + ': ' : ''}${String(r.text).slice(0, max)}${r.ref && r.kind === 'note' ? ` (refs ${r.ref})` : ''}`; }

  describe() {
    const kinds = this.db.prepare('SELECT kind, count(*) n, min(day) first_day, max(day) last_day FROM events GROUP BY kind').all();
    const convs = this.db.prepare('SELECT conv, count(*) n FROM events WHERE conv IS NOT NULL GROUP BY conv').all();
    const sample = this.db.prepare("SELECT * FROM events WHERE kind='turn' ORDER BY id LIMIT 3").all();
    return [
      'Table events(id INTEGER append order, kind TEXT, conv TEXT, session INTEGER, day TEXT YYYY-MM-DD, ts TEXT, speaker TEXT, ref TEXT, text TEXT).',
      'FTS5 table events_fts(text, speaker) over events (join on events_fts.rowid = events.id).',
      `kinds: ${JSON.stringify(kinds.map((k) => ({ ...k })))}`,
      convs.length > 1 ? `conversations: ${JSON.stringify(convs.map((c) => ({ ...c })))}` : '',
      'sample rows:', ...sample.map((r) => this.fmt(r, 160)),
    ].filter(Boolean).join('\n');
  }

  search(query, limit = 10) {
    limit = Math.min(Math.max(Number(limit) || 10, 1), 30);
    try {
      const rows = this.db.prepare(`SELECT e.* FROM events_fts f JOIN events e ON e.id = f.rowid WHERE events_fts MATCH ? ORDER BY bm25(events_fts) LIMIT ?`).all(query, limit);
      return rows.length ? rows.map((r) => this.fmt(r)).join('\n') : '(no matches)';
    } catch (e) { return `FTS5 error: ${e.message}. Use words, "quoted phrases", OR, AND, NEAR().`; }
  }

  query(sql) {
    const s = String(sql).trim().replace(/;+\s*$/, '');
    if (!/^(select|with)\b/i.test(s) || s.includes(';')) return 'Only a single read-only SELECT is allowed.';
    try {
      this.db.exec('PRAGMA query_only = 1');
      const rows = this.db.prepare(s).all();
      const text = rows.slice(0, 40).map((r) => JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 300) : v])))).join('\n');
      return (rows.length ? text : '(no rows)') + (rows.length > 40 ? `\n... ${rows.length - 40} more rows` : '');
    } catch (e) { return `SQL error: ${e.message}`; }
  }
}

export const TOOLS = [
  { type: 'function', function: { name: 'describe', description: 'Describe the memory log: tables, columns, row counts, date range and a few sample rows. Call this first.', parameters: { type: 'object', properties: {} } } },
  { type: 'function', function: { name: 'search', description: 'Full-text search (SQLite FTS5, porter stemming) over the log, best matches first. Supports words, "quoted phrases", OR, AND, NOT, prefix*.', parameters: { type: 'object', properties: { query: { type: 'string' }, limit: { type: 'integer', description: 'max rows, default 10, max 30' } }, required: ['query'] } } },
  { type: 'function', function: { name: 'query', description: 'Run one read-only SQL SELECT over the log (for example to read the turns around a hit, ORDER BY id or day, count, or filter by speaker). Up to 40 rows come back.', parameters: { type: 'object', properties: { sql: { type: 'string' } }, required: ['sql'] } } },
];
