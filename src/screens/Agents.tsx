import { Fragment, useEffect, useRef, useState } from 'react';
import { METRIC_NAMES } from '../../shared/results';
import { Head, useApp } from '../App';
import { post, useGet } from '../api';
import { Icon, type IconName } from '../icons';
import { ago, create, fromIso, flush, getItem, newId, remove, save, sync, useAll, useItem, type Item } from '../store';
import { copy, Field, Sample, Switch, Tabs, toast } from '../ui';

type Suggestion = Item<'suggestion'>;
type Report = Item<'report'>;
interface Agent { id: string; name: string; group: 'Plan' | 'Create' | 'Learn' | 'Reply'; report: boolean; does: string; when: string; on: boolean; ready: boolean; job: { status: string; note: string; at: number } | null }
const ICONS: Record<string, IconName> = { planner: 'calendar', scout: 'idea', brands: 'brands', coach: 'insights', comments: 'chat', ask: 'chat', reels: 'content', working: 'trend', feedback: 'heart', dos: 'yes' };
const GROUPS = [['Plan', 'Plan'], ['Create', 'Create'], ['Learn', 'Learn from your posts'], ['Reply', 'Reply']] as const;
const NAMES: Record<string, string> = { planner: 'Planner', scout: 'Idea scout', brands: 'Brand manager', coach: 'Results coach', comments: 'Comment helper', ask: 'Ask', reels: 'Reel ideas', working: 'What’s working', feedback: 'Audience feedback', dos: 'Dos and don’ts' };
const tabs = (at: string) => <Tabs base="agents" at={at} items={[['team', 'Your agents'], ['reports', 'Reports'], ['ask', 'Ask']]} />;
export function Agents({ route }: { route: string[] }) { return route[1] === 'ask' ? <Ask /> : route[1] === 'reports' ? <Reports open={route[2]} /> : <Team />; }
const day = (d: string) => fromIso(d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
export const useWaiting = () => useAll('suggestion').filter((s) => s.state === 'waiting').sort((a, b) => b.updatedAt - a.updatedAt);

const isBusy = (a: Agent) => ['queued', 'running'].includes(a.job?.status ?? '');
function useTeam() {
  const { data, error, reload } = useGet<Agent[]>('/api/agents', (d) => d.some(isBusy) && 1500);
  // Suggestions arrive with the next sync, so ask for one whenever an agent's last run changes.
  const runs = data?.map((a) => `${a.job?.status} ${a.job?.at}`).join();
  useEffect(() => { if (runs) void sync(); }, [runs]);
  const run = async (a: Agent) => { try { await flush(); await post(`/api/agents/${a.id}/run`); await reload(); } catch (e) { toast((e as Error).message); } };
  return { data, error, reload, run };
}
function Team() {
  const { data, error, reload, run } = useTeam(), waiting = useWaiting(), reports = useAll('report');
  const turn = async (a: Agent, on: boolean) => { try { await post(`/api/agents/${a.id}`, { on }); await reload(); toast(on ? `${a.name} will run ${a.when[0].toLowerCase()}${a.when.slice(1)}` : `${a.name} runs only when you press Run`); } catch (e) { toast((e as Error).message); } };
  return (
    <>
      <Head>They look through your studio, make suggestions and write reports. Nothing is changed, posted or sent until you say so.</Head>{tabs('team')}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="cols"><div>
        <section><h2>Waiting for you</h2>
          {waiting.length ? <ul className="proposals">{waiting.map((s) => <Card key={s.id} s={s} from />)}</ul> : <p className="empty">Nothing waiting. Run an agent and its suggestions will show up here.</p>}</section>
      </div><div>
        <section>{GROUPS.map(([group, title]) => <Fragment key={group}><h2>{title}</h2><ul className="agents">{data?.filter((a) => a.group === group).map((a) => { const busy = isBusy(a); return (
          <li key={a.id}><span className="chip"><Icon name={ICONS[a.id] ?? 'agents'} /></span>
            <div><div className="section-head"><h3>{a.name}</h3><button className="btn small" aria-label={`Run ${a.name}`} disabled={busy || !a.ready} onClick={() => run(a)}>{busy ? 'Looking…' : 'Run'}</button></div><p>{a.does}</p>
              {a.job?.note && !busy && <p className={a.job.status === 'failed' ? 'said error' : 'said'}>{a.job.note} <small>{ago(a.job.at)}</small></p>}
              {a.report && !busy && reports.some((r) => r.agent === a.id) && <p><a href={`#/agents/reports/${a.id}`}>Read the report</a></p>}
              {a.ready ? <Switch label={`Run by itself ${a.when[0].toLowerCase()}${a.when.slice(1)}`} on={a.on} onChange={(on) => turn(a, on)} /> : <p className="hint">Needs Instagram. <a href="#/profile/settings">Connect it</a></p>}</div></li>); })}</ul></Fragment>)}
          <p className="hint">Agents send what they read to Google’s Gemini and count towards your monthly writing limit. Email addresses and lyrics saved in their own fields stay here.</p></section>
      </div></div>
    </>
  );
}

/** What an agent found, with the evidence under each point. */
export const useReport = (agent: string) => useAll('report').filter((r) => r.agent === agent).sort((a, b) => b.day.localeCompare(a.day));
function Reports({ open }: { open?: string }) {
  const { data, error, run } = useTeam(), ours = data?.filter((a) => a.report) ?? [], a = ours.find((x) => x.id === open) ?? ours[0];
  return (
    <>
      <Head>What your posts, comments and habits show. Open the evidence under a point to see what it rests on.</Head>{tabs('reports')}
      {error && <p className="error" role="alert">{error}</p>}
      {a && <><nav className="which" aria-label="Reports">{ours.map((x) => <a key={x.id} href={`#/agents/reports/${x.id}`} aria-current={x.id === a.id ? 'page' : undefined}><Icon name={ICONS[x.id]} />{x.name}</a>)}</nav><OneReport key={a.id} a={a} run={run} /></>}
    </>
  );
}
function OneReport({ a, run }: { a: Agent; run: (a: Agent) => void }) {
  const all = useReport(a.id), [picked, setPicked] = useState(''), r = all.find((x) => x.day === picked) ?? all[0], busy = isBusy(a);
  const add = (text: string) => { const id = create('todo', { title: text }); toast('Added to your list', () => remove(id)); };
  return (
    <>
      <section className="summary"><div className="section-head"><h2>{a.name}</h2><div className="actions">{all.length > 1 && <select aria-label="Report date" value={r!.day} onChange={(e) => setPicked(e.target.value)}>{all.map((x) => <option key={x.id} value={x.day}>{day(x.day)}</option>)}</select>}<button className="btn small" disabled={busy || !a.ready} onClick={() => { setPicked(''); run(a); }}>{busy ? 'Looking…' : r ? 'Run again' : 'Run'}</button></div></div>
        {r ? <><p className="lead">{r.note}{r.sample && <Sample />}</p><p className="hint">{all.length === 1 && `${day(r.day)}. `}{r.basis}</p></> : <p className="empty">{a.does}</p>}
        {!a.ready ? <p className="hint">Needs Instagram. <a href="#/profile/settings">Connect it</a></p> : a.job && !busy && (!r || a.job.status === 'failed' || a.job.note !== r.note) && !picked && a.job.note && <p className={a.job.status === 'failed' ? 'error' : 'hint'} role="status">{a.job.note}</p>}</section>
      {r && <div className="findings">{r.sections.filter((x) => x.items.length || x.tone !== 'plain').map((x) => <section key={x.title} className={x.tone}><h2>{x.tone !== 'plain' && <span className="mark"><Icon name={x.tone === 'good' ? 'yes' : 'no'} /></span>}{x.title}</h2>
        {x.items.length ? <ul>{x.items.map((i, n) => <li key={n}><p>{i.text}</p><details><summary>Evidence</summary><ul className="points">{i.because.map((b, k) => <li key={k}>{b}</li>)}</ul></details>{a.id === 'dos' && x.tone === 'good' && <button className="btn small" onClick={() => add(i.text)}>Add to my list</button>}</li>)}</ul> : <p className="empty">Nothing stood out here.</p>}</section>)}</div>}
    </>
  );
}

const USE: Record<Suggestion['action'], string> = { todo: 'Add to my list', project: 'Start this project', schedule: 'Change the dates', experiment: 'Add this test', message: 'Copy message', comment: 'Post this reply' };
function Card({ s, from }: { s: Suggestion; from?: boolean }) {
  const { edit } = useApp(), [busy, setBusy] = useState(false), set = (p: Partial<Suggestion>) => save('suggestion', s.id, p), done = s.state !== 'waiting';
  const said = (text: string, undo: () => void) => { set({ state: 'accepted' }); toast(text, () => { undo(); set({ state: 'waiting' }); }); };
  const accept = async () => {
    if (s.action === 'todo') { const id = create('todo', { title: s.title, date: s.date }); return said('Added to your list', () => remove(id)); }
    if (s.action === 'experiment') { const id = create('experiment', { title: s.title, change: s.text, why: s.why, measure: s.measure }); return said('Test added under Insights', () => remove(id)); }
    if (s.action === 'project') {
      const idea = s.ref ? getItem('idea', s.ref) : undefined;
      const id = create('project', { title: s.title, format: s.format, pillar: s.pillar, brief: s.text, hook: s.hook, shots: s.shots.filter(Boolean).map((text) => ({ id: newId(), text, done: false })), date: s.date, shootDate: s.shootDate, stage: 'Planning', ...(idea ? { ideaId: idea.id, fileIds: idea.fileIds } : {}) });
      if (idea) save('idea', idea.id, { status: 'Project', projectId: id });
      return said('Project started', () => { remove(id); if (idea) save('idea', idea.id, { status: idea.status, projectId: idea.projectId }); });
    }
    if (s.action === 'schedule') {
      const p = getItem('project', s.ref);
      if (!p || ['Scheduled', 'Published'].includes(p.stage)) { toast('That project has moved on, so its dates were left alone'); return set({ state: 'dismissed' }); }
      save('project', p.id, { ...(s.shootDate && { shootDate: s.shootDate }), ...(s.date && { date: s.date }) });
      return said('Dates changed', () => save('project', p.id, { shootDate: p.shootDate, date: p.date }));
    }
    if (s.action === 'message') { await copy(s.text, 'Copied. Paste it wherever you talk to them.'); return set({ state: 'accepted' }); }
    setBusy(true);
    try { await post(`/api/comments/${s.ref}/reply`, { message: s.text }); set({ state: 'accepted' }); toast('Reply posted'); } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };
  const p = s.action === 'schedule' ? getItem('project', s.ref) : undefined;
  const heading = s.action === 'schedule' ? `New dates for “${s.about || 'a project'}”` : s.action === 'message' ? `Message to ${s.about || 'a brand'}` : s.action === 'comment' ? `Reply to “${s.about}”` : s.title;
  return (
    <li className={done ? 'done-card' : ''}>
      {from && <p className="by"><Icon name={ICONS[s.agent] ?? 'agents'} />{NAMES[s.agent] ?? 'Agent'}</p>}
      <h3>{heading}{s.sample && <Sample />}</h3>
      {['message', 'comment'].includes(s.action) ? (done ? <p>{s.text}</p> : <Field label={s.action === 'message' ? 'Message' : 'Reply'} rows={2} value={s.text} onChange={(text) => set({ text })} />)
        : s.action === 'schedule' ? <ul className="points">{s.shootDate && <li>Shoot on {day(s.shootDate)}{p?.shootDate && !done && `, instead of ${day(p.shootDate)}`}</li>}{s.date && <li>Post on {day(s.date)}{p?.date && !done && `, instead of ${day(p.date)}`}</li>}</ul>
        : <>{s.text && <p>{s.text}</p>}{s.action === 'project' && <>{s.hook && <p><strong>Opens with</strong> {s.hook}</p>}{s.shots.length > 0 && <details><summary>{s.shots.length} {s.shots.length === 1 ? 'shot' : 'shots'}</summary><ol className="points">{s.shots.map((x, n) => <li key={n}>{x}</li>)}</ol></details>}</>}
          {s.action === 'experiment' && <p><strong>Watch</strong> {METRIC_NAMES[s.measure].toLowerCase()}</p>}{s.date && <p><strong>{s.action === 'project' ? 'Post on' : 'By'}</strong> {day(s.date)}</p>}</>}
      {s.why && <p className="hint">{s.why}</p>}
      {done ? <p className="hint">{s.state === 'accepted' ? 'Done' : 'Dismissed'}</p> : <div className="actions"><button className="btn small solid" disabled={busy} onClick={accept}>{USE[s.action]}</button>{s.ref && ['schedule', 'message'].includes(s.action) && <button className="btn small" onClick={() => edit(s.action === 'schedule' ? 'project' : 'deal', s.ref)}>{s.action === 'schedule' ? 'Open project' : 'Open deal'}</button>}<button className="btn small quiet" onClick={() => { set({ state: 'dismissed' }); toast('Dismissed', () => set({ state: 'waiting' })); }}>Dismiss</button></div>}
    </li>
  );
}

const TRY = ['What should I work on today?', 'Give me an idea for a Reel', 'Which brands still owe me money?', 'What has worked best for me so far?'];
function Ask() {
  const chat = useItem('chat', 'chat'), all = useAll('suggestion'), [text, setText] = useState(''), [asked, setAsked] = useState(''), [failed, setFailed] = useState(''), end = useRef<HTMLDivElement>(null), messages = chat?.messages ?? [];
  useEffect(() => { if (messages.length || asked) end.current?.scrollIntoView({ block: 'end' }); }, [messages.length, asked]);
  const send = async (q: string) => {
    const said = q.trim();
    if (!said || asked) return;
    setAsked(said); setText(''); setFailed('');
    try {
      await flush();
      const r = await post('/api/chat', { messages: [...messages.map((m) => ({ by: m.by, text: m.text })), { by: 'her', text: said }].slice(-12) });
      await sync();
      save('chat', 'chat', { messages: [...(getItem('chat', 'chat')?.messages ?? []), { id: newId(), by: 'her' as const, text: said, suggestions: [] }, { id: newId(), by: 'agent' as const, text: r.reply.slice(0, 7900), suggestions: r.suggestions }].slice(-80) });
    } catch (e) { setFailed((e as Error).message); setText(said); }
    setAsked('');
  };
  return (
    <>
      <Head action={messages.length > 0 && <button className="btn" onClick={() => { const old = messages; save('chat', 'chat', { messages: [] }); toast('Conversation cleared', () => save('chat', 'chat', { messages: old })); }}>Clear</button>}>It can look through your projects, ideas, songs, deals, calendar, recordings, results, comments and reports.</Head>{tabs('ask')}
      <div className="chat">
        {!messages.length && !asked && <section><h2>Ask about your work</h2><p className="lead">Or ask it to plan, write or find something. It can’t post, send messages or see the internet.</p><div className="actions">{TRY.map((q) => <button key={q} className="btn" onClick={() => send(q)}>{q}</button>)}</div></section>}
        <ol className="talk" aria-live="polite">{messages.map((m) => <li key={m.id} className={m.by}><p>{m.text}</p>{m.suggestions.length > 0 && <ul className="proposals">{m.suggestions.map((id) => all.find((s) => s.id === id)).filter((s) => !!s).map((s) => <Card key={s.id} s={s} />)}</ul>}</li>)}
          {asked && <><li className="her"><p>{asked}</p></li><li className="agent"><p className="thinking">Looking through your studio…</p></li></>}</ol>
        {failed && <p className="error" role="alert">{failed}</p>}<div ref={end} />
        <form className="ask" onSubmit={(e) => { e.preventDefault(); void send(text); }}><label className="sr" htmlFor="ask">Your question</label><textarea id="ask" rows={1} value={text} placeholder="Ask about your work" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(text); } }} /><button className="btn solid" disabled={!text.trim() || !!asked}>Ask</button></form>
      </div>
    </>
  );
}
