import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { DATA, ROOT } from './config.ts';
import { fill, TEXT_FIELDS } from '../shared/constants.ts';
import { isKind, kinds, type AnyItem, type Item, type Kind } from '../shared/schema.ts';

export const db = new DatabaseSync(path.join(DATA, 'avni.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 4000; PRAGMA foreign_keys = ON;');

export function migrate() {
  const dir = path.join(ROOT, 'server/migrations');
  const at = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
    const n = parseInt(f, 10);
    if (n > at) tx(() => { db.exec(fs.readFileSync(path.join(dir, f), 'utf8')); db.exec(`PRAGMA user_version = ${n}`); });
  }
}
export function tx<T>(f: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}
type V = string | number | null;
export const all = <T = any>(sql: string, ...p: V[]) => db.prepare(sql).all(...p) as T[];
export const one = <T = any>(sql: string, ...p: V[]) => db.prepare(sql).get(...p) as T | undefined;
export const run = (sql: string, ...p: V[]) => db.prepare(sql).run(...p);
migrate();

export const getSetting = (k: string) => one<{ value: string }>('SELECT value FROM settings WHERE key = ?', k)?.value ?? null;
export const setSetting = (k: string, v: string) => run('INSERT INTO settings VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', k, v);
export const delSetting = (k: string) => run('DELETE FROM settings WHERE key = ?', k);
export const newId = () => crypto.randomUUID();

// Records
const maxSeq = () => one<{ n: number }>('SELECT COALESCE(MAX(seq), 0) AS n FROM items')!.n;
const write = (it: { id: string; kind: string; updatedAt: number }, seq: number) => run(`INSERT INTO items VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET
  kind = excluded.kind, data = excluded.data, updated_at = excluded.updated_at, seq = excluded.seq`, it.id, it.kind, JSON.stringify(it), Math.trunc(it.updatedAt), seq);

export function getItem<K extends Kind>(kind: K, id: string): Item<K> | undefined {
  const row = one<{ data: string }>('SELECT data FROM items WHERE id = ? AND kind = ?', id, kind);
  const it = row && JSON.parse(row.data);
  return it && !it.deleted ? fill(it) as Item<K> : undefined;
}
export const allItems = <K extends Kind>(kind: K): Item<K>[] => all<{ data: string }>('SELECT data FROM items WHERE kind = ?', kind).map((r) => JSON.parse(r.data)).filter((x) => !x.deleted).map((x) => fill(x) as Item<K>);
/** A change made by the server, for example when a post goes live. */
export function patchItem<K extends Kind>(kind: K, id: string, patch: Partial<Item<K>>) {
  const cur = getItem(kind, id) as any;
  const next = kinds[kind].parse({ ...cur, ...patch, id, kind, updatedAt: Math.max(Date.now(), (cur?.updatedAt ?? 0) + 1) }) as AnyItem;
  write(next, maxSeq() + 1);
  return next as Item<K>;
}

const texts = (p: any) => Object.fromEntries([...TEXT_FIELDS, 'shots'].map((f) => [f, p[f] ?? '']));
export function keepVersion(projectId: string, note: string, from?: object) {
  const p = from ?? getItem('project', projectId);
  if (!p) return;
  const data = JSON.stringify(texts(p));
  if (one<{ data: string }>('SELECT data FROM versions WHERE project_id = ? ORDER BY id DESC LIMIT 1', projectId)?.data === data) return;
  run('INSERT INTO versions (project_id, at, note, data) VALUES (?, ?, ?, ?)', projectId, Date.now(), note.slice(0, 200), data);
  run('DELETE FROM versions WHERE project_id = ? AND id NOT IN (SELECT id FROM versions WHERE project_id = ? ORDER BY id DESC LIMIT 200)', projectId, projectId);
}

/** Takes the phone's changes, returns everything it has not seen. The newest edit of a record wins. */
export function sync(since: unknown, changes: unknown[], hidden: Kind[] = [], after?: (it: AnyItem, old: any) => void) {
  let seq = maxSeq();
  const from = Number.isInteger(since) && (since as number) <= seq ? (since as number) : 0;
  const lost: object[] = [], refused: { id: string; why: string }[] = [];
  tx(() => {
    for (const raw of changes as any[]) {
      const id = typeof raw?.id === 'string' ? raw.id.slice(0, 64) : '';
      if (!isKind(raw?.kind)) { refused.push({ id, why: 'Unknown kind of record' }); continue; }
      if (hidden.includes(raw.kind)) continue; // access was taken away while this was waiting to be sent
      const shape = kinds[raw.kind as Kind] as typeof kinds.todo; // any one of them; only the common fields are used here
      const got = raw.deleted ? shape.partial().safeParse({ id: raw.id, kind: raw.kind, updatedAt: raw.updatedAt, deleted: true }) : shape.safeParse(raw);
      if (!got.success || !id) { refused.push({ id, why: got.error?.issues[0] ? `${got.error.issues[0].path.join('.')}: ${got.error.issues[0].message}` : 'Invalid record' }); continue; }
      const it = got.data as unknown as AnyItem;
      // A phone clock running ahead must not lock a record against later edits.
      it.updatedAt = Math.min(it.updatedAt, Date.now() + 60_000);
      const cur = one<{ data: string; updated_at: number; kind: string; seq: number }>('SELECT * FROM items WHERE id = ?', id);
      if (cur && cur.kind !== it.kind) { refused.push({ id, why: 'Wrong kind of record' }); continue; }
      if (cur && cur.updated_at > it.updatedAt) { if (cur.seq <= from) lost.push(JSON.parse(cur.data)); continue; }
      if (it.kind === 'project' && cur && !it.deleted) {
        const old = JSON.parse(cur.data);
        const last = one<{ at: number }>('SELECT at FROM versions WHERE project_id = ? ORDER BY id DESC LIMIT 1', id)?.at ?? 0;
        if (Date.now() - last > 10 * 60_000 && JSON.stringify(texts(old)) !== JSON.stringify(texts(it)) && TEXT_FIELDS.some((f) => old[f])) keepVersion(id, '', old);
      }
      // Restoring a deleted record sends it whole, so the tombstone can be small.
      write(it, ++seq);
      after?.(it, cur && JSON.parse(cur.data));
    }
  });
  const items = all<{ data: string }>('SELECT data FROM items WHERE seq > ? ORDER BY seq', from).map((r) => JSON.parse(r.data)).filter((x) => !hidden.includes(x.kind));
  return { seq, items: [...lost, ...items], refused };
}

/** Named after the day, or after why it was made. */
export function backup(why = '') {
  const dir = path.join(DATA, 'backups');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, why ? `${why}-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.db` : `avni-${new Date().toISOString().slice(0, 10)}.db`);
  fs.rmSync(file, { force: true });
  db.prepare('VACUUM INTO ?').run(file);
  for (const [name, keep] of [[/^avni-.*\.db$/, 14], [/^before-restore-.*\.db$/, 3]] as const) for (const old of fs.readdirSync(dir).filter((f) => name.test(f)).sort().slice(0, -keep)) fs.rmSync(path.join(dir, old));
  return file;
}
