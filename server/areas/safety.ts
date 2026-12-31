// Server side of this area: backups, sign-in extras, the log, recently deleted, alerts.
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { hiddenKinds } from '../../shared/access.ts';
import { DATA, dayIn, MAX_STORAGE, plain, Problem } from '../config.ts';
import { all, backup, delSetting, getSetting, one, patchItem, run, setSetting } from '../db.ts';
import { getFile, original, stored, unfinished } from '../files.ts';
import { status } from '../instagram.ts';
import { enqueue, handle, latest, once } from '../jobs.ts';
import { push } from '../more.ts';
import * as people from '../people.ts';
import type { Route } from '../route.ts';
import { lock, offsite, send, unlock } from './safety-box.ts';
import { activity, bin, log, tidy } from './safety-log.ts';
import { DIR, inspect, list, NAME, restore, type Checked } from './safety-restore.ts';

const DAY = 864e5, TMP = path.join(DATA, 'tmp'), INCOMING = path.join(TMP, 'incoming.locked');
const tmp = (name: string) => { fs.mkdirSync(TMP, { recursive: true, mode: 0o700 }); return path.join(TMP, `${Date.now()}-${name}`); };
const WRONG = 'That password is not right. Nothing was changed.';
const read = <T>(k: string): T | null => { const v = getSetting(k); return v ? JSON.parse(v) : null; };

// Trying the newest backup, once a month and whenever she asks
export function tryBackup() {
  const newest = list().find((b) => !b.safety) ?? list()[0];
  const r: Checked = newest ? inspect(path.join(DIR, newest.name)) : { at: Date.now(), name: '', ok: false, why: 'There is no backup yet.', counts: [], unreadable: 0 };
  setSetting('safety_check', JSON.stringify(r)); return r;
}

// Copies somewhere else. Names repeat (31 days, 12 months), so the store never grows without end.
handle('safety-send', async () => {
  const newest = list().find((b) => !b.safety); if (!newest) throw new Error('There is no backup to send yet.');
  const file = path.join(DIR, newest.name), day = dayIn(), size = await send(file, `day-${day.slice(8)}.avnibackup`, tmp('day'));
  if (day.endsWith('-01') || !getSetting('safety_sent')) await send(file, `month-${day.slice(5, 7)}.avnibackup`, tmp('month'));
  setSetting('safety_sent', JSON.stringify({ at: Date.now(), name: newest.name, size }));
  if (offsite().files) once('safety-files', 'files');
  return { size };
});
const uncopied = () => all<{ id: string }>("SELECT f.id FROM files f LEFT JOIN file_copies c ON c.id = f.id WHERE f.status IN ('ready', 'broken') AND c.id IS NULL ORDER BY f.created");
// One recording at a time, so a long queue never holds up a video she is waiting for.
handle('safety-files', async () => {
  const next = uncopied()[0], f = next && getFile(next.id); if (!f || !offsite().files) return null;
  if (!fs.existsSync(original(f))) run('INSERT OR REPLACE INTO file_copies VALUES (?, ?, ?)', f.id, 'missing', Date.now());
  else { if (free().free < f.size * 1.2 + 5e8) throw new Error('Not enough free space to lock the next recording.'); await send(original(f), `files/${f.id.slice(0, 8)} ${f.name}.avnibackup`, tmp('file')); run('INSERT OR REPLACE INTO file_copies VALUES (?, ?, ?)', f.id, 'sent', Date.now()); }
  if (uncopied().length) enqueue('safety-files', 'files', {}, Date.now() + 5000);
  return { sent: f.name };
});

const free = () => { const s = fs.statfsSync(DATA); return { free: s.bavail * s.bsize, total: s.blocks * s.bsize }; };
export interface Alert { key: string; title: string; text: string }
/** What needs someone's attention right now. */
export function alerts(): Alert[] {
  const out: Alert[] = [], disk = free(), newest = list().find((b) => !b.safety), first = one<{ at: number }>('SELECT MIN(created) AS at FROM users')?.at ?? Date.now(), check = read<Checked>('safety_check'), sent = read<{ at: number }>('safety_sent'), away = offsite(), ig = status();
  if (disk.free < Math.min(1e9, disk.total * 0.1)) out.push({ key: 'disk', title: 'The server is almost full', text: `${(disk.free / 1e9).toFixed(1)} GB is free. Uploads and backups stop working when it runs out.` });
  if (stored() > MAX_STORAGE * 0.9) out.push({ key: 'storage', title: 'Room for recordings is almost gone', text: `${Math.round((stored() / MAX_STORAGE) * 100)}% is used. Delete recordings you’ve kept elsewhere.` });
  if (Date.now() - (newest?.at ?? first) > 2 * DAY) out.push({ key: 'backup', title: 'The nightly backup didn’t happen', text: newest ? `The newest one is from ${dayIn(newest.at)}.` : 'There is no backup yet.' });
  if (check && !check.ok) out.push({ key: 'check', title: 'The backup check found a problem', text: check.why });
  if (away.problem) out.push({ key: 'offsite', title: 'Copies outside the server are set up wrong', text: away.problem });
  else if (away.on && latest('safety-send', 'send')?.status === 'failed') out.push({ key: 'offsite', title: 'The copy outside the server didn’t go through', text: sent ? `The last one that worked was on ${dayIn(sent.at)}.` : 'None has worked yet.' });
  if (ig.problem) out.push({ key: 'instagram', title: 'Instagram needs a look', text: ig.problem });
  else if (ig.connected && (read<{ at: number }>('ig_stats')?.at ?? Date.now()) < Date.now() - 3 * DAY) out.push({ key: 'instagram', title: 'Instagram has stopped sending numbers', text: 'Nothing new for three days. Open Settings and connect again.' });
  return out;
}
/** Says each problem once, again after a week if it is still there, and forgets it once it is fixed. */
export async function warn(now = alerts(), tell = push) {
  const told = read<Record<string, number>>('safety_told') ?? {}, next = Object.fromEntries(Object.entries(told).filter(([k]) => now.some((a) => a.key === k)));
  for (const a of now) if (Date.now() - (next[a.key] ?? 0) > 7 * DAY && (await tell(a.title, a.text, '/#/profile/safety')).sent) next[a.key] = Date.now();
  if (JSON.stringify(next) !== JSON.stringify(told)) setSetting('safety_told', JSON.stringify(next));
}

const overview = () => ({
  backups: list(), check: read<Checked>('safety_check'), offsite: { ...offsite(), sent: read('safety_sent'), sending: ['queued', 'running'].includes(latest('safety-send', 'send')?.status ?? ''), error: latest('safety-send', 'send')?.status === 'failed' ? latest('safety-send', 'send')!.error : '' }, disk: free(), storage: { used: stored(), max: MAX_STORAGE }, alerts: alerts(),
  files: { total: one<{ n: number }>("SELECT COUNT(*) AS n FROM files WHERE status <> 'uploading'")!.n, only: uncopied().map(({ id }) => getFile(id)!).map((f) => ({ id: f.id, name: f.name, size: f.size, type: f.type, created: f.created })) },
});
const passphrase = (x: unknown) => { if (typeof x !== 'string' || x.length < 12 || x.length > 200) throw new Problem(400, 'Use at least 12 characters for the passphrase.'); return x; };

export const routes: Route[] = [
  ['GET', /^\/api\/two-step$/, ({ me }) => people.twoStep(me)],
  ['POST', /^\/api\/two-step$/, ({ req, me, body }) => people.startTwoStep(req, me, body)],
  ['POST', /^\/api\/two-step\/finish$/, ({ me, body }) => people.finishTwoStep(me, body)],
  ['POST', /^\/api\/two-step\/stop$/, ({ req, me, body }) => people.stopTwoStep(req, me, body)],
  ['GET', /^\/api\/sessions$/, ({ req, me }) => people.sessions(req, me)],
  ['DELETE', /^\/api\/sessions\/(\w+)$/, ({ req, me, p }) => people.endSession(req, me, p[0])],
  ['POST', /^\/api\/sessions\/others$/, ({ req, me }) => people.endOthers(req, me)],
  ['POST', /^\/api\/team\/([\w-]+)\/signout$/, ({ me, p }) => people.signOutPerson(me, p[0]), 'admin'],
  ['GET', /^\/api\/activity$/, ({ q }) => activity(Number(q.get('before')) || 0, q.get('who') ?? ''), 'admin'],
  ['GET', /^\/api\/deleted$/, ({ me }) => bin(hiddenKinds(me))],
  ['POST', /^\/api\/deleted\/([\w-]+)$/, ({ me, p }) => {
    const r = one<{ kind: any; title: string; data: string }>('SELECT kind, title, data FROM deleted_items WHERE id = ?', p[0]);
    if (!r || hiddenKinds(me).includes(r.kind)) throw new Problem(404, 'That isn’t here any more.');
    const cur = one<{ updated_at: number }>('SELECT updated_at FROM items WHERE id = ?', p[0]), { updatedAt: _, deleted: __, ...x } = JSON.parse(r.data);
    patchItem(r.kind, p[0], x); run('UPDATE items SET data = json_set(data, \'$.updatedAt\', ?), updated_at = ? WHERE id = ? AND updated_at <= ?', Math.max(Date.now(), (cur?.updated_at ?? 0) + 1), Math.max(Date.now(), (cur?.updated_at ?? 0) + 1), p[0], cur?.updated_at ?? 0);
    run('DELETE FROM deleted_items WHERE id = ?', p[0]); log(me, 'Brought back a deleted record', r.title, p[0]); return bin(hiddenKinds(me));
  }],
  ['GET', /^\/api\/uploads$/, ({ me }) => unfinished(me.id)],

  ['GET', /^\/api\/safety$/, overview, 'admin'],
  ['POST', /^\/api\/safety\/backup$/, ({ me }) => { backup(); log(me, 'Made a backup'); return overview(); }, 'admin'],
  ['POST', /^\/api\/safety\/check$/, () => { tryBackup(); return overview(); }, 'admin'],
  ['POST', /^\/api\/safety\/send$/, () => { const o = offsite(); if (!o.on) throw new Problem(409, o.problem || 'No place outside the server is set up.'); backup(); once('safety-send', 'send'); return overview(); }, 'admin'],
  ['POST', /^\/api\/safety\/download$/, async ({ req, res, me, body }) => {
    people.confirm(req, me, body.password, WRONG); const secret = passphrase(body.secret), out = tmp('download.locked');
    try { await lock(backup(), out, secret); } catch (e) { fs.rmSync(out, { force: true }); throw e; }
    log(me, 'Downloaded a locked backup');
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Length': fs.statSync(out).size, 'Content-Disposition': `attachment; filename="avni-${dayIn()}.avnibackup"` });
    const fd = fs.openSync(out, 'r'); fs.rmSync(out, { force: true }); // gone from the folder at once, and from the disk when sending ends or is cancelled
    pipeline(fs.createReadStream(out, { fd }), res).catch(() => {});
  }, 'admin'],
  ['PUT', /^\/api\/safety\/incoming$/, async ({ req }) => {
    const { createWriteStream } = fs; tmp(''); let n = 0; const limit = Math.min(2e9, free().free - 5e8);
    await pipeline(req, async function* (src) { for await (const b of src) { n += b.length; if (n > limit) throw new Problem(413, 'That file is too large for the space left on the server.'); yield b; } }, createWriteStream(INCOMING, { mode: 0o600 })).catch((e) => { fs.rmSync(INCOMING, { force: true }); throw e; });
    return { size: n };
  }, 'admin'],
  ['POST', /^\/api\/safety\/restore$/, async ({ req, me, body }) => {
    people.confirm(req, me, body.password, WRONG);
    if (body.name) { if (!NAME.test(String(body.name)) || !fs.existsSync(path.join(DIR, body.name))) throw new Problem(404, 'That backup is no longer here.'); const r = restore(path.join(DIR, body.name)); log(me, 'Restored a backup', String(body.name)); return r; }
    if (!fs.existsSync(INCOMING)) throw new Problem(400, 'Choose the backup file first.');
    const plainFile = tmp('restore.db');
    try { await unlock(INCOMING, plainFile, String(body.secret ?? '')); const r = restore(plainFile); fs.rmSync(INCOMING, { force: true }); log(me, 'Restored a backup', 'from a file'); return r; } finally { for (const x of ['', '-wal', '-shm']) fs.rmSync(plainFile + x, { force: true }); }
  }, 'admin'],
  ['POST', /^\/api\/safety\/kept$/, ({ body }) => { for (const id of Array.isArray(body.ids) ? body.ids.slice(0, 1000) : []) if (typeof id === 'string' && getFile(id)) run('INSERT OR REPLACE INTO file_copies VALUES (?, ?, ?)', id, 'kept', Date.now()); return overview(); }, 'admin'],
];
/** Every five minutes. */
export async function often() { try { await warn(); } catch (e) { console.error('Alerts:', plain(e)); } }
/** Once a day, after 4am. */
export function nightly() {
  tidy(); if (Date.now() - (read<Checked>('safety_check')?.at ?? 0) > 30 * DAY) tryBackup();
  for (const f of fs.existsSync(TMP) ? fs.readdirSync(TMP) : []) if (/\.(locked|db)$|^\d+-/.test(f) && Date.now() - fs.statSync(path.join(TMP, f)).mtimeMs > DAY) fs.rmSync(path.join(TMP, f), { force: true });
  if (offsite().on) once('safety-send', 'send');
}
/** When everything is deleted: clear this area's own tables, settings and files. */
export function wipe() { for (const t of ['activity', 'deleted_items', 'file_copies']) run(`DELETE FROM ${t}`); for (const k of ['safety_check', 'safety_sent', 'safety_told']) delSetting(k); fs.rmSync(INCOMING, { force: true }); }
/** Extra files for the "take a copy" download, by name. */
export const copies = (): Record<string, unknown> => ({ 'activity.json': all('SELECT at, who, what, about FROM activity ORDER BY id') });
