// Tasks for the team. They live on the server rather than with the shared records, because only the people involved may see them.
import { useEffect, useState, type ReactNode } from 'react';
import { Head, useApp } from '../App';
import { del, post, useGet } from '../api';
import { ago, today, useAll, useMe, when } from '../store';
import { Field, Select, Sheet, toast } from '../ui';

interface Comment { id: string; by: string; mine: boolean; text: string; at: number }
export interface Task { id: string; title: string; note: string; forId: string; forName: string; byId: string; byName: string; due: string; projectId: string; project: string; done: number | null; created: number; isNew: boolean; canEdit: boolean; comments: Comment[] }
interface Got { people: { id: string; name: string }[]; tasks: Task[] }
/** Reads again when a task was added from somewhere else on the page. */
export function useTasks() { const g = useGet<Got>('/api/tasks', () => 90_000); useEffect(() => { const f = () => void g.reload(); addEventListener('avni-tasks', f); return () => removeEventListener('avni-tasks', f); }, []); return g; }
/** The dialog on its own, for the plus button. */
export function NewTask({ onClose }: { onClose: () => void }) { const { data, error, setData } = useTasks(); return data ? <TaskSheet id="new" got={data} put={(g) => { setData(g); dispatchEvent(new Event('avni-tasks')); }} onClose={onClose} /> : <Sheet label="New task" onClose={onClose}><p className={error ? 'error' : 'empty'}>{error || 'Opening…'}</p></Sheet>; }
const fail = (e: unknown) => toast((e as Error).message);
/** Late first, then by day, then the ones without a day. */
export const inOrder = (a: Task, b: Task) => (a.due || '9').localeCompare(b.due || '9') || b.created - a.created;

export function TaskRow({ t, me, onOpen, onDone }: { t: Task; me: string; onOpen: () => void; onDone: (done: boolean) => void }) {
  const n = t.comments.length;
  return <li className="ev-task"><input type="checkbox" checked={!!t.done} aria-label={`Done: ${t.title}`} onChange={(e) => onDone(e.target.checked)} />
    <button className="row" onClick={onOpen}><span><strong className={t.done ? 'done' : ''}>{t.title}{t.isNew && <b className="sample">New</b>}</strong><small>{[t.forId === me ? (t.byId === me ? 'For yourself' : `From ${t.byName}`) : `For ${t.forName}`, t.project, n ? `${n} ${n === 1 ? 'comment' : 'comments'}` : ''].filter(Boolean).join(' · ')}</small></span>{t.due && !t.done && <em className={t.due < today() ? 'late' : ''}>{when(t.due)}</em>}</button></li>;
}
/** The dialog for a new task, or an open one with its comments. */
export function TaskSheet({ id, got, put, onClose, projectId = '' }: { id: string; got: Got; put: (g: Got) => void; onClose: () => void; projectId?: string }) {
  const me = useMe()!, projects = useAll('project').filter((p) => p.stage !== 'Published' && !p.sample), t = got.tasks.find((x) => x.id === id), edit = !t || t.canEdit, others = got.people.filter((p) => p.id !== me.id);
  const [f, setF] = useState(() => ({ title: t?.title ?? '', note: t?.note ?? '', forId: t?.forId ?? others[0]?.id ?? me.id, due: t?.due ?? '', projectId: t?.projectId ?? projectId })), [text, setText] = useState(''), [busy, setBusy] = useState(false), [sure, setSure] = useState(false), { go } = useApp();
  useEffect(() => { if (t?.isNew) void post(`/api/tasks/${t.id}/seen`).then(() => put({ ...got, tasks: got.tasks.map((x) => (x.id === t.id ? { ...x, isNew: false } : x)) })).catch(() => {}); }, []);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p }), changed = !t || (['title', 'note', 'forId', 'due', 'projectId'] as const).some((k) => f[k] !== t[k]);
  const run = async (work: () => Promise<Got>, said: string, close = false) => { setBusy(true); try { put(await work()); if (said) toast(said); if (close) onClose(); } catch (e) { fail(e); } setBusy(false); };
  return <Sheet label={t ? 'Task' : 'New task'} onClose={onClose} foot={t?.canEdit && (sure ? <><button className="btn" disabled={busy} onClick={() => void run(() => del(`/api/tasks/${t.id}`), 'Task deleted', true)}>Yes, delete it</button><button className="btn quiet" onClick={() => setSure(false)}>Keep it</button></> : <button className="btn quiet" onClick={() => setSure(true)}>Delete task</button>)}>
    {edit ? <><Field label="What needs doing?" value={f.title} onChange={(title) => set({ title })} autoFocus={!t} /><Field label="Details" value={f.note} onChange={(note) => set({ note })} rows={2} />
      <div className="pair"><Select label="Who is it for?" value={f.forId} onChange={(forId) => set({ forId })} options={got.people.map((p): [string, string] => [p.id, p.id === me.id ? `${p.name} (you)` : p.name])} /><Field label="Due" type="date" value={f.due} onChange={(due) => set({ due })} /></div>
      <Select label="Project" value={f.projectId} onChange={(projectId) => set({ projectId })} options={[['', 'None'], ...projects.map((p): [string, string] => [p.id, p.title || 'Untitled'])]} />
      {others.length === 0 && <p className="hint">Nobody else is on the team yet. An admin can invite people under Team.</p>}
      <button className="btn solid" disabled={busy || !changed || !f.title.trim()} onClick={() => void run(() => post(t ? `/api/tasks/${t.id}` : '/api/tasks', f), t ? 'Saved' : 'Task added', !t)}>{t ? 'Save changes' : 'Add task'}</button></>
      : <div className="ev-read"><h3>{t.title}</h3>{t.note && <p>{t.note}</p>}<p className="hint">From {t.byName}{t.due && `, due ${when(t.due)}`}</p></div>}
    {t && <>{t.projectId && t.project && <div className="actions"><button className="btn small" onClick={() => { onClose(); go(`content/project/${t.projectId}`); }}>Open “{t.project}”</button></div>}
      <section className="ev-comments"><h3>Comments</h3>{t.comments.length ? <ul>{t.comments.map((c) => <li key={c.id} className={c.mine ? 'mine' : ''}><small>{c.mine ? 'You' : c.by}, {ago(c.at)}</small><p>{c.text}</p>{c.mine && <button className="btn small quiet" aria-label={`Delete comment: ${c.text.slice(0, 40)}`} onClick={() => void run(() => del(`/api/tasks/${t.id}/comments/${c.id}`), '')}>Delete</button>}</li>)}</ul> : <p className="empty">No comments yet.</p>}
        <form className="inline" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void run(async () => { const g = await post<Got>(`/api/tasks/${t.id}/comments`, { text }); setText(''); return g; }, ''); }}><input value={text} onChange={(e) => setText(e.target.value)} aria-label="Write a comment" placeholder="Write a comment" /><button className="btn" disabled={busy || !text.trim()}>Send</button></form></section></>}
  </Sheet>;
}
/** Opening, ticking and adding, shared by the page and by Home. */
function useTaskTools(projectId = '') {
  const { data, error, setData } = useTasks(), [open, setOpen] = useState(''), done = async (t: Task, yes: boolean) => { try { setData(await post(`/api/tasks/${t.id}`, { done: yes })); if (yes) toast('Done', () => void done(t, false)); } catch (e) { fail(e); } };
  return { data, error, open: setOpen, done, sheet: open && data ? <TaskSheet key={open} id={open} got={data} put={setData} onClose={() => setOpen('')} projectId={projectId} /> : null };
}
const VIEWS = ['For me', 'I gave', 'Everyone', 'Finished'] as const;
export function Tasks({ tabs }: { tabs: ReactNode }) {
  const me = useMe()!, k = useTaskTools(), [view, setView] = useState<(typeof VIEWS)[number]>('For me'), all = k.data?.tasks ?? [];
  const pick = { 'For me': (t: Task) => !t.done && t.forId === me.id, 'I gave': (t: Task) => !t.done && t.byId === me.id && t.forId !== me.id, Everyone: (t: Task) => !t.done, Finished: (t: Task) => !!t.done }, its = all.filter(pick[view]).sort(view === 'Finished' ? (a, b) => b.done! - a.done! : inOrder);
  return <><Head action={<button className="btn solid" disabled={!k.data} onClick={() => k.open('new')}>New task</button>}>{me.role === 'admin' ? 'Who is doing what.' : 'What you’ve been given, and what you’ve asked for.'}</Head>{tabs}
    <div className="filters" role="group" aria-label="Show">{VIEWS.filter((v) => v !== 'Everyone' || me.role === 'admin').map((v) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{v}{v !== 'Finished' && all.filter(pick[v]).length > 0 && ` ${all.filter(pick[v]).length}`}</button>)}</div>
    {k.error && <p className="error">{k.error}</p>}
    {its.length ? <ul className="rows ev-tasks">{its.slice(0, 200).map((t) => <TaskRow key={t.id} t={t} me={me.id} onOpen={() => k.open(t.id)} onDone={(y) => void k.done(t, y)} />)}</ul> : k.data && <p className="empty">{{ 'For me': 'Nothing on your plate.', 'I gave': 'You haven’t given anyone a task.', Everyone: 'No open tasks.', Finished: 'Nothing finished yet.' }[view]}</p>}
    <p className="hint">Only the person who gave a task, the person it’s for and admins can see it.</p>{k.sheet}</>;
}
/** Home shows what’s for her and what’s late from others. */
export function HomeTasks() {
  const me = useMe(), { go } = useApp(), k = useTaskTools(), its = (k.data?.tasks ?? []).filter((t) => !t.done && (t.forId === me?.id || t.isNew || (t.byId === me?.id && !!t.due && t.due < today()))).sort(inOrder);
  if (!me || !its.length) return null;
  return <section className="ev-home-tasks"><div className="section-head"><h2>Tasks</h2><button className="btn small quiet" onClick={() => go('calendar/tasks')}>See all</button></div><ul className="rows ev-tasks">{its.slice(0, 5).map((t) => <TaskRow key={t.id} t={t} me={me.id} onOpen={() => k.open(t.id)} onDone={(y) => void k.done(t, y)} />)}</ul>{k.sheet}</section>;
}
