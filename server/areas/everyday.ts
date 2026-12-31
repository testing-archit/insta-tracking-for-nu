// Server side of the everyday tools: tasks for the team, what is waiting for whom, and two reminders of its own.
import type { Me } from '../../shared/access.ts';
import { awayOn, morningEnd, planFor, quietAt } from '../../shared/areas/everyday.ts';
import { dayIn, Problem, TZ } from '../config.ts';
import { all, allItems, db, getItem, newId, one, run, tx } from '../db.ts';
import * as ig from '../instagram.ts';
import { push, WANTS } from '../more.ts';
import { allowed } from '../people.ts';
import type { Route } from '../route.ts';

interface Row { id: string; title: string; note: string; for_id: string; by_id: string; due: string; project_id: string; done: number | null; created: number; updated: number }
const people = () => new Map(all<{ id: string; name: string }>('SELECT id, name FROM users ORDER BY owner DESC, created').map((u) => [u.id, u.name]));
const mine = (me: Me, t: Row) => t.for_id === me.id || t.by_id === me.id;
/** Someone who isn’t part of a task gets the same answer as for one that doesn’t exist. */
const need = (me: Me, id: string) => { const t = one<Row>('SELECT * FROM tasks WHERE id = ?', id); if (!t || !(me.role === 'admin' || mine(me, t))) throw new Problem(404, 'That task isn’t here any more.'); return t; };
const words = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : ''), date = (x: unknown) => (typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) ? x : '');
const person = (x: unknown) => { const id = words(x, 64); if (!people().has(id)) throw new Problem(400, 'Choose who it’s for.'); return id; };
const project = (x: unknown) => { const id = words(x, 64); return id && getItem('project', id) ? id : ''; };
const seen = (me: Me, id: string) => run('INSERT INTO task_seen VALUES (?, ?, ?) ON CONFLICT(task_id, user_id) DO UPDATE SET at = excluded.at', id, me.id, Date.now());
/** Not opened yet by the person it was given to, or with a comment they haven’t read. */
const isNew = (me: Me, t: Row) => { const at = one<{ at: number }>('SELECT at FROM task_seen WHERE task_id = ? AND user_id = ?', t.id, me.id)?.at ?? 0; return (!at && t.for_id === me.id && t.by_id !== me.id) || (mine(me, t) && !!one('SELECT 1 FROM task_comments WHERE task_id = ? AND by_id <> ? AND at > ?', t.id, me.id, at)); };

function list(me: Me) {
  const who = people(), name = (id: string) => who.get(id) ?? 'Someone who left';
  const rows = me.role === 'admin' ? all<Row>('SELECT * FROM tasks ORDER BY created DESC LIMIT 500') : all<Row>('SELECT * FROM tasks WHERE for_id = ? OR by_id = ? ORDER BY created DESC LIMIT 500', me.id, me.id);
  return { people: [...who].map(([id, n]) => ({ id, name: n })), tasks: rows.map((t) => ({
    id: t.id, title: t.title, note: t.note, forId: t.for_id, forName: name(t.for_id), byId: t.by_id, byName: name(t.by_id), due: t.due, projectId: t.project_id, project: t.project_id ? getItem('project', t.project_id)?.title || '' : '', done: t.done, created: t.created,
    isNew: isNew(me, t), canEdit: me.role === 'admin' || t.by_id === me.id,
    comments: all<{ id: string; by_id: string; text: string; at: number }>('SELECT * FROM task_comments WHERE task_id = ? ORDER BY at', t.id).map((c) => ({ id: c.id, by: name(c.by_id), mine: c.by_id === me.id, text: c.text, at: c.at })),
  })) };
}
const hush = (now = Date.now()) => { const p = getItem('prefs', 'prefs'); return quietAt(p?.quiet, hourAt(now)) || awayOn(p?.away, dayIn(now)); };
const hourAt = (now: number) => Number(new Date(now).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit' }));
/** Goes to that person’s own devices only, and waits for nobody. */
const tell = (id: string, title: string, body: string) => { if (!hush()) void push(title, body, '/#/calendar/tasks', id).catch(() => {}); };

/** The number on the app icon: things only this person can clear. */
export function waitingFor(me: Pick<Me, 'id' | 'role' | 'access'>) {
  const week = Date.now() - 7 * 864e5, can = (a: 'inbox' | 'post') => allowed(me as Me, a);
  const comments = can('inbox') && ig.account() ? ig.listComments().filter((c: any) => !c.replied && !c.hidden && Date.parse(String(c.at).replace('+0000', 'Z')) > week).length : 0;
  const review = can('post') ? allItems('project').filter((p) => !p.sample && p.stage === 'Ready for review').length : 0;
  const tasks = all<Row>('SELECT * FROM tasks WHERE done IS NULL AND (for_id = ? OR by_id = ?)', me.id, me.id).filter((t) => (t.for_id === me.id && !!t.due && t.due <= dayIn()) || isNew(me as Me, t)).length;
  return { comments, review, tasks, total: comments + review + tasks };
}
/** For the push message: the count for one person, or 0 when she has switched the number off. */
export function badgeFor(userId: string): number {
  if (getItem('prefs', 'prefs')?.badge === false) return 0;
  const u = one<{ id: string; role: Me['role']; access: string }>('SELECT id, role, access FROM users WHERE id = ?', userId);
  return u ? waitingFor({ id: u.id, role: u.role, access: JSON.parse(u.access) }).total : 0;
}

export const routes: Route[] = [
  ['GET', /^\/api\/waiting$/, ({ me }) => waitingFor(me)],
  ['GET', /^\/api\/tasks$/, ({ me }) => list(me)],
  ['POST', /^\/api\/tasks$/, ({ me, body }) => {
    const title = words(body.title, 300); if (!title) throw new Problem(400, 'Say what needs doing.');
    const id = newId(), now = Date.now(), forId = person(body.forId);
    if (one<{ n: number }>('SELECT COUNT(*) AS n FROM tasks')!.n >= 5000) throw new Problem(409, 'There are too many tasks. Delete some finished ones first.');
    run('INSERT INTO tasks (id, title, note, for_id, by_id, due, project_id, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, title, words(body.note, 8000), forId, me.id, date(body.due), project(body.projectId), now, now);
    if (forId !== me.id) tell(forId, `${me.name} gave you a task`, title);
    return { id, ...list(me) };
  }],
  ['POST', /^\/api\/tasks\/([\w-]+)$/, ({ me, p, body }) => {
    const t = need(me, p[0]), edit = me.role === 'admin' || t.by_id === me.id, now = Date.now();
    if (body.done !== undefined) { run('UPDATE tasks SET done = ?, updated = ? WHERE id = ?', body.done === true ? t.done ?? now : null, now, t.id); if (body.done === true && !t.done && t.by_id !== me.id) tell(t.by_id, `${me.name} finished a task`, t.title); }
    if (['title', 'note', 'forId', 'due', 'projectId'].some((k) => body[k] !== undefined)) {
      if (!edit) throw new Problem(403, 'Only the person who gave this task can change it. You can leave a comment.');
      const title = body.title === undefined ? t.title : words(body.title, 300); if (!title) throw new Problem(400, 'Say what needs doing.');
      const forId = body.forId === undefined ? t.for_id : person(body.forId);
      run('UPDATE tasks SET title = ?, note = ?, for_id = ?, due = ?, project_id = ?, updated = ? WHERE id = ?', title, body.note === undefined ? t.note : words(body.note, 8000), forId, body.due === undefined ? t.due : date(body.due), body.projectId === undefined ? t.project_id : project(body.projectId), now, t.id);
      if (forId !== t.for_id && forId !== me.id) tell(forId, `${me.name} gave you a task`, title);
    }
    return list(me);
  }],
  ['POST', /^\/api\/tasks\/([\w-]+)\/seen$/, ({ me, p }) => { need(me, p[0]); seen(me, p[0]); return { ok: true }; }],
  ['POST', /^\/api\/tasks\/([\w-]+)\/comments$/, ({ me, p, body }) => {
    const t = need(me, p[0]), text = words(body.text, 2000); if (!text) throw new Problem(400, 'Write something first.');
    run('INSERT INTO task_comments VALUES (?, ?, ?, ?, ?)', newId(), t.id, me.id, text, Date.now()); seen(me, t.id);
    for (const id of new Set([t.for_id, t.by_id])) if (id !== me.id) tell(id, `${me.name} on “${t.title.slice(0, 60)}”`, text.slice(0, 180));
    return list(me);
  }],
  ['DELETE', /^\/api\/tasks\/([\w-]+)\/comments\/([\w-]+)$/, ({ me, p }) => { need(me, p[0]); const c = one<{ by_id: string }>('SELECT by_id FROM task_comments WHERE id = ? AND task_id = ?', p[1], p[0]); if (c && c.by_id !== me.id && me.role !== 'admin') throw new Problem(403, 'Only the person who wrote it can delete it.'); run('DELETE FROM task_comments WHERE id = ?', p[1]); return list(me); }],
  ['DELETE', /^\/api\/tasks\/([\w-]+)$/, ({ me, p }) => { const t = need(me, p[0]); if (me.role !== 'admin' && t.by_id !== me.id) throw new Problem(403, 'Only the person who gave this task can delete it.'); run('DELETE FROM tasks WHERE id = ?', t.id); return list(me); }],
];

const first = (what: string) => run('INSERT INTO told VALUES (?, ?) ON CONFLICT(what) DO NOTHING', what, Date.now()).changes > 0;
/** Every five minutes: tasks due today, and the nudge to plan the week. */
export async function often(now = Date.now()) {
  if (!one('SELECT 1 FROM push_devices') || hush(now)) return;
  const p = getItem('prefs', 'prefs'), day = dayIn(now), h = hourAt(now), want = p?.remind ?? WANTS;
  if (want.morning && h >= want.hour && h < morningEnd(p?.quiet, want.hour)) for (const { user_id: id } of all<{ user_id: string }>('SELECT DISTINCT user_id FROM push_devices')) {
    const due = all<Row>('SELECT * FROM tasks WHERE for_id = ? AND done IS NULL AND due = ?', id, day);
    if (due.length && first(`tasks-${id}-${day}`)) await push(due.length === 1 ? 'A task is due today' : `${due.length} tasks are due today`, due.slice(0, 4).map((t) => t.title).join('\n'), '/#/calendar/tasks', id);
  }
  const plan = p?.sunday ?? { on: true, hour: 18 }, week = planFor(day);
  if (plan.on && new Date(`${day}T12:00:00Z`).getUTCDay() === 0 && h >= plan.hour && h < plan.hour + 3 && !getItem('weekplan', `week-${week}`)?.done && first(`plan-${week}`)) await push('Plan the week?', 'Look back, choose a few things, give them a day. About ten minutes.', '/#/calendar/week');
}
/** Once a day, after 4am. */
export function nightly() {}
/** When everything is deleted: clear this area's own tables, settings and files. */
export function wipe() { tx(() => db.exec('DELETE FROM task_comments; DELETE FROM task_seen; DELETE FROM tasks')); }
/** Extra files for the "take a copy" download, by name. */
export const copies = (): Record<string, unknown> => ({ 'tasks.json': all('SELECT * FROM tasks'), 'task-comments.json': all('SELECT * FROM task_comments') });
