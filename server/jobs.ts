// Background work in the same process, one job at a time so a small server stays responsive.
import { all, newId, one, run } from './db.ts';
import { plain } from './config.ts';

export interface Job { id: string; type: string; subject: string; payload: any; status: 'queued' | 'running' | 'done' | 'failed'; attempts: number; run_at: number; progress: number; result: any; error: string; created: number; updated: number }
export class Stop extends Error {} // a failure that trying again will not fix
export class Later extends Error { ms: number; constructor(ms: number) { super('later'); this.ms = ms; } } // not finished, look again

type Handler = (job: Job, progress: (n: number) => void) => Promise<unknown>;
const handlers = new Map<string, { run: Handler; tries: number }>();
export const handle = (type: string, h: Handler, tries = 3) => { handlers.set(type, { run: h, tries }); };
const read = (r: any): Job => ({ ...r, payload: JSON.parse(r.payload), result: JSON.parse(r.result) });

export function enqueue(type: string, subject: string, payload: object = {}, runAt = Date.now()): string {
  const id = newId(), now = Date.now();
  run('INSERT INTO jobs (id, type, subject, payload, run_at, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?)', id, type, subject, JSON.stringify(payload), runAt, now, now);
  setTimeout(() => void tick(), 5);
  return id;
}
export const getJob = (id: string) => { const r = one('SELECT * FROM jobs WHERE id = ?', id); return r && read(r); };
export const latest = (type: string, subject: string) => { const r = one('SELECT * FROM jobs WHERE type = ? AND subject = ? ORDER BY created DESC, rowid DESC LIMIT 1', type, subject); return r && read(r); };
export const forSubject = (subject: string) => all('SELECT * FROM jobs WHERE subject = ? ORDER BY created DESC, rowid DESC LIMIT 30', subject).map(read);
/** Reuses a waiting or running job instead of paying for the same work twice. */
export function once(type: string, subject: string, payload: object = {}) {
  const r = one<{ id: string }>("SELECT id FROM jobs WHERE type = ? AND subject = ? AND status IN ('queued', 'running')", type, subject);
  return r?.id ?? enqueue(type, subject, payload);
}
export const cancel = (type: string, subject: string) => run("DELETE FROM jobs WHERE type = ? AND subject = ? AND status = 'queued'", type, subject);

const set = (id: string, p: Record<string, string | number>) => run(`UPDATE jobs SET ${Object.keys(p).map((k) => `${k} = ?`).join(', ')}, updated = ? WHERE id = ?`, ...Object.values(p), Date.now(), id);
// Publishing is quick but must be on time, so it does not wait behind a long video render.
const lanes = [{ busy: false, where: "type LIKE 'publish%'" }, { busy: false, where: "type NOT LIKE 'publish%'" }];
export async function tick(): Promise<void> {
  await Promise.all(lanes.map(async (lane) => {
    if (lane.busy) return;
    lane.busy = true;
    try {
      for (;;) {
        const row = one(`SELECT * FROM jobs WHERE status = 'queued' AND run_at <= ? AND ${lane.where} ORDER BY run_at, created LIMIT 1`, Date.now());
        if (!row) return;
        const job = read(row), h = handlers.get(job.type);
        if (!h) { set(job.id, { status: 'failed', error: 'This kind of job no longer exists.' }); continue; }
        set(job.id, { status: 'running', attempts: job.attempts + 1 });
        let shown = 0;
        try {
          const result = await h.run({ ...job, attempts: job.attempts + 1 }, (n) => { if (n - shown > 0.02) { shown = n; set(job.id, { progress: n }); } });
          set(job.id, { status: 'done', progress: 1, error: '', result: JSON.stringify(result ?? null) });
        } catch (e) {
          if (e instanceof Later) set(job.id, { status: 'queued', attempts: job.attempts, run_at: Date.now() + e.ms });
          else if (e instanceof Stop || job.attempts + 1 >= h.tries) { set(job.id, { status: 'failed', error: plain(e) }); console.error(`Job ${job.type} failed:`, plain(e)); }
          else set(job.id, { status: 'queued', error: plain(e), run_at: Date.now() + 2 ** (job.attempts + 1) * (Number(process.env.RETRY_MS) || 8000) });
        }
      }
    } finally { lane.busy = false; }
  }));
}
let timer: NodeJS.Timeout;
export function start() {
  // Anything cut off by a restart goes back in the queue. Handlers are safe to run again.
  run("UPDATE jobs SET status = 'queued', run_at = ? WHERE status = 'running'", Date.now());
  run("DELETE FROM jobs WHERE status IN ('done', 'failed') AND updated < ?", Date.now() - 60 * 864e5);
  timer = setInterval(() => void tick(), 1000);
  void tick();
}
export const stop = () => clearInterval(timer);
