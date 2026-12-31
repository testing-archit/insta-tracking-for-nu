// Checks that a backup opens, and puts one back.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { isKind, kinds } from '../../shared/schema.ts';
import { fill } from '../../shared/constants.ts';
import { DATA, Problem } from '../config.ts';
import { all, backup, db, getSetting, one, patchItem, run, tx } from '../db.ts';

export const DIR = path.join(DATA, 'backups');
export const NAME = /^(avni|before-restore)-[\dT-]+\.db$/;
export const list = () => (fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => NAME.test(f)).map((name) => { const s = fs.statSync(path.join(DIR, name)); return { name, at: s.mtimeMs, size: s.size, safety: name.startsWith('before') }; }).sort((a, b) => b.at - a.at) : []);
type Row = Record<string, any>;
const LISTED: [string, string][] = [['items', 'Records'], ['versions', 'Earlier versions of writing'], ['files', 'Files listed'], ['ig_media', 'Instagram posts'], ['ig_comments', 'Comments'], ['publish_attempts', 'Publishing log']];
const has = (d: DatabaseSync, t: string) => !!d.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t);
const count = (d: DatabaseSync, t: string) => (has(d, t) ? Number((d.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as Row).n) : null);

export interface Checked { at: number; name: string; ok: boolean; why: string; counts: { name: string; backup: number | null; now: number | null }[]; unreadable: number }
/** Opens it the way a restore would, asks SQLite to check every page, and reads every record. */
export function inspect(file: string, name = path.basename(file)): Checked {
  const out: Checked = { at: Date.now(), name, ok: false, why: '', counts: [], unreadable: 0 };
  let d: DatabaseSync | undefined;
  try {
    d = new DatabaseSync(file, { readOnly: true });
    const said = (d.prepare('PRAGMA integrity_check').get() as Row).integrity_check;
    if (said !== 'ok') return { ...out, why: 'The file is damaged.' };
    if (!has(d, 'items')) return { ...out, why: 'There are no records in it.' };
    out.counts = LISTED.map(([t, label]) => ({ name: label, backup: count(d!, t), now: count(db, t) }));
    for (const r of d.prepare('SELECT data FROM items').iterate() as Iterable<Row>) try { const x = JSON.parse(r.data); if (!x.deleted && (!isKind(x.kind) || !(kinds as any)[x.kind].safeParse(fill(x)).success)) out.unreadable++; } catch { out.unreadable++; }
    const [mine] = out.counts;
    out.why = out.unreadable ? `${out.unreadable} ${out.unreadable === 1 ? 'record' : 'records'} in it can’t be read.` : mine.now! > 20 && mine.backup! < mine.now! / 2 ? 'It holds less than half the records the studio has now.' : '';
    return { ...out, ok: !out.why };
  } catch { return { ...out, why: 'It doesn’t open as a backup.' }; } finally { d?.close(); }
}

// Never brought back: who may sign in, what was already announced, this server's own keys, and work that was waiting.
const LEAVE = ['items', 'versions', 'files', 'jobs', 'publish_attempts', 'users', 'sessions', 'settings', 'push_devices', 'told', 'activity', 'deleted_items', 'sqlite_sequence'];
const columns = (d: DatabaseSync, t: string) => d.prepare(`PRAGMA table_info(${t})`).all() as Row[];
/** Records become what they were. Everything else, like Instagram numbers, only gains what is missing. Accounts and the publishing queue stay. */
export function restore(file: string) {
  const seen = inspect(file); if (!seen.counts.length) throw new Problem(400, `This backup can’t be used. ${seen.why}`);
  const d = new DatabaseSync(file, { readOnly: true });
  try {
    const v = (x: DatabaseSync) => Number((x.prepare('PRAGMA user_version').get() as Row).user_version);
    if (v(d) > v(db)) throw new Problem(400, 'This backup comes from a newer version of the app. Update the app first.');
    const safety = path.basename(backup('before-restore')), now = Date.now(); let seq = one<{ n: number }>('SELECT COALESCE(MAX(seq), 0) AS n FROM items')!.n, back = 0, gone = 0;
    const add = (t: string, r: Row, cols: string[]) => run(`INSERT OR IGNORE INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => r[c]));
    const shared = (t: string) => { const mine = columns(db, t).map((c) => c.name); return columns(d, t).map((c) => c.name).filter((c) => mine.includes(c)) as string[]; };
    tx(() => {
      const kept = new Set<string>();
      for (const r of d.prepare('SELECT id, kind, data FROM items').iterate() as Iterable<Row>) {
        let x: any; try { x = JSON.parse(r.data); } catch { continue; }
        if (!isKind(r.kind) || (!x.deleted && !kinds[r.kind].safeParse(fill(x)).success)) continue;
        kept.add(r.id); if (x.deleted) { const cur = one<{ data: string }>('SELECT data FROM items WHERE id = ?', r.id); if (cur && JSON.parse(cur.data).deleted) continue; }
        run('INSERT INTO items VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET kind = excluded.kind, data = excluded.data, updated_at = excluded.updated_at, seq = excluded.seq', r.id, r.kind, JSON.stringify({ ...x, updatedAt: now }), now, ++seq); if (!x.deleted) back++;
      }
      for (const r of all('SELECT id, kind, data FROM items')) if (!kept.has(r.id) && !JSON.parse(r.data).deleted) { run('UPDATE items SET data = ?, updated_at = ?, seq = ? WHERE id = ?', JSON.stringify({ id: r.id, kind: r.kind, updatedAt: now, deleted: true }), now, ++seq, r.id); gone++; }
      run('DELETE FROM deleted_items');
      if (has(d, 'versions')) for (const r of d.prepare('SELECT * FROM versions ORDER BY id').all() as Row[]) if (!one('SELECT 1 FROM versions WHERE project_id = ? AND at = ?', r.project_id, r.at)) add('versions', r, ['project_id', 'at', 'note', 'data']);
      // A file is only listed again if the recording itself is still on this server.
      if (has(d, 'files')) for (const r of d.prepare('SELECT * FROM files').all() as Row[]) if (r.status !== 'uploading' && fs.existsSync(path.join(DATA, 'files', r.id))) add('files', r, shared('files'));
      if (has(d, 'jobs')) for (const r of d.prepare("SELECT * FROM jobs WHERE type = 'transcribe' AND status = 'done'").all() as Row[]) add('jobs', r, shared('jobs'));
      // Nothing that was waiting to be posted back then may go out now.
      if (has(d, 'publish_attempts')) for (const r of d.prepare('SELECT * FROM publish_attempts').all() as Row[]) if (!one('SELECT 1 FROM publish_attempts WHERE id = ?', r.id)) try { add('publish_attempts', { ...r, state: ['published', 'failed'].includes(r.state) ? r.state : 'cancelled' }, shared('publish_attempts')); } catch { /* another try for the same post is already here */ }
      const owner = has(d, 'settings') ? (d.prepare("SELECT value FROM settings WHERE key = 'ig_owner'").get() as Row | undefined)?.value : undefined, mine = getSetting('ig_owner');
      for (const { name: t } of all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")) {
        if (LEAVE.includes(t) || !has(d, t) || (t.startsWith('ig_') && owner && mine && owner !== mine)) continue;
        const pk = columns(db, t).filter((c) => c.pk); if (!pk.length || (pk.length === 1 && /^INTEGER$/i.test(pk[0].type) && count(db, t))) continue;
        const cols = shared(t); for (const r of d.prepare(`SELECT * FROM ${t}`).iterate() as Iterable<Row>) add(t, r, cols);
      }
    });
    // A project may say it is scheduled or not yet posted when the publishing log knows better.
    for (const r of all<{ id: string; data: string }>("SELECT id, data FROM items WHERE kind = 'project'")) {
      const p = JSON.parse(r.data); if (p.deleted) continue;
      const live = one<{ state: string; media_id: string }>("SELECT state, media_id FROM publish_attempts WHERE project_id = ? AND state NOT IN ('failed', 'cancelled') ORDER BY created DESC LIMIT 1", r.id);
      if (live?.state === 'published') { if (p.stage !== 'Published') patchItem('project', r.id, { stage: 'Published', ...(live.media_id ? { igMediaId: live.media_id } : {}) }); }
      else if (!live && p.stage === 'Scheduled') patchItem('project', r.id, { stage: 'Ready for review' });
    }
    return { back, gone, safety };
  } finally { d.close(); }
}
