import { can } from '../../shared/access';
import { useEffect, useState } from 'react';
import { Head, useApp } from '../App';
import { nextStep, useDiary } from '../plan';
import { addDays, create, flush, fromIso, iso, long, remove, rupees, save, savePrefs, today, useAll, useLetter, useMe, usePrefs, when } from '../store';
import { amount } from '../../shared/constants';
import { Columns, Stats } from '../charts';
import { Icon } from '../icons';
import { useReport, useWaiting } from './Agents';
import { useResults } from './Insights';
import { ConnectCard } from '../instagram';
import { Answer, Formats, Hero, Latest, Moved, Online, Places, Small, useOverview, Watchers } from './Pulse';
import { KEY_DATES } from '../../shared/dates';
import { quiet, workload } from '../../shared/grow';
import { Welcome } from './Welcome';
import { LetterWaiting } from '../areas/stage';
import { RestNudge } from '../areas/singing-tools';
import { awayOn } from '../../shared/areas/everyday';
import { ArrangeHome, Laid, useHomeView } from '../areas/everyday';
import { HomeTasks } from '../areas/everyday-tasks';
import { AwayNote, HomeAims, PlanNudge } from '../areas/everyday-week';
import { NewYear } from '../areas/celebrate';
import { Pill, Recorder, Sample, toast, undoable, Upload } from '../ui';
import { Empty, Hint, SectionHead, count, dm } from '../parts';

const greeting = () => { const h = new Date().getHours(); return h < 12 && h > 3 ? 'Good morning' : h < 17 && h > 3 ? 'Good afternoon' : 'Good evening'; };
export const Letter = ({ text, onClose }: { text: string; onClose: () => void }) => <section className="letter"><p>{text}</p><button className="btn" onClick={onClose}>Close</button></section>;

export function Home() {
  const { edit, go, make } = useApp();
  const [text, setText] = useState(''), [reading, setReading] = useState(false);
  const me = useMe(), letter = useLetter(), prefs = usePrefs(), events = useDiary(), projects = useAll('project'), todos = useAll('todo'), concepts = useAll('concept'), deals = useAll('deal'), results = useResults(), fresh = results.data?.fresh ?? [], ahead = results.data?.winners ?? [], resting = awayOn(prefs.away, today()), view = useHomeView(), nudges = resting ? [] : workload(events.filter((e) => !e.sample && e.type !== 'posted'), today()), soon = KEY_DATES.filter((k) => k.date >= today() && k.date <= addDays(today(), 14)).sort((a, b) => a.date.localeCompare(b.date))[0], offers = useWaiting(), dos = useReport('dos').find((r) => Date.now() - fromIso(r.day).getTime() < 14 * 864e5);
  const now = today(), d = fromIso(now), monday = addDays(iso(d), -((d.getDay() + 6) % 7)), days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const [day, setDay] = useState(now);
  const late = events.filter((e) => e.date < now && e.type !== 'posted'), [next, ...rest] = events.filter((e) => e.date >= now && e.type !== 'posted').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)), after = rest.slice(0, 3), ideas = useAll('idea');
  const open = projects.filter((p) => !['Scheduled', 'Published'].includes(p.stage)), drafts = [...open].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5), review = open.filter((p) => p.stage === 'Ready for review');
  const waiting = concepts.filter((c) => c.state === 'proposed').length, posts = events.filter((e) => ['post', 'posted'].includes(e.type) && days.includes(e.date));
  const unpaid = deals.filter((x) => ['Agreed', 'Delivered'].includes(x.stage) && x.pay === 'Money').flatMap((x) => (x.payments.length ? x.payments.filter((p) => !p.paidOn).map((p) => ({ n: amount(p.amount), due: p.due })) : [{ n: amount(x.fee), due: x.payBy }]));
  const total = (list: typeof unpaid) => list.reduce((n, x) => n + x.n, 0), owed = total(unpaid), overdue = total(unpaid.filter((x) => x.due && x.due < now));
  // The server works these out, so ask again once this device's changes have reached it.
  const shown = projects.filter((p) => p.stage === 'Published').length;
  useEffect(() => { let on = true; void flush().catch(() => {}).then(() => { if (on) void results.reload(); }); return () => { on = false; }; }, [shown]);
  const viewed = results.posts.filter((p) => p.metrics.views !== undefined && p.date).sort((a, b) => a.date.localeCompare(b.date)).slice(-10);
  const add = (kind: 'todo' | 'idea') => { const t = text.trim(); if (!t) return; const [title, ...rest] = t.split('\n'); create(kind, (kind === 'idea' ? { title: title.slice(0, 380), note: rest.join('\n') } : { title: t }) as any); setText(''); if (kind === 'idea') toast('Saved to your ideas'); };
  const attach = (id: string, name: string, voice: boolean) => { create('idea', { title: text.trim() || (voice ? name.replace(/\.\w+$/, '') : 'Picture idea'), fileIds: [id] }); setText(''); toast(voice ? 'Voice note saved. It will be written out in a moment.' : 'Saved to your ideas'); };
  type E = (typeof events)[number];
  const row = (e: E) => <li key={e.key}><button className="row" onClick={() => edit(e.open[0], e.open[1])}><i className={`dot ${e.type}`} /><span><strong>{e.title}</strong><small>{e.note}</small></span><em className={e.date < now && e.type !== 'posted' ? 'late' : ''}>{e.date === day && e.date >= now ? e.time : when(e.date)}</em></button></li>;
  const todo = [...todos].sort((a, b) => Number(a.done) - Number(b.done) || b.updatedAt - a.updatedAt), on = events.filter((e) => e.date === day);
  const upNext = <>
          {next ? <button className="next-card" onClick={() => edit(next.open[0], next.open[1])}><span>Up next</span><strong>{next.title}</strong><small>{next.note}</small><b>{when(next.date)}{next.time && `, ${next.time}`}</b></button>
            : <div className="next-card"><span>Up next</span><strong>Nothing planned</strong><button className="btn" onClick={() => make('project', { stage: 'Planning', date: now })}>Plan a post</button></div>}
          {after.length > 0 && <ul className="rows">{after.map(row)}</ul>}
  </>;
  const ig = useOverview().data, had = !!ig?.connected && !!ig.stats, stuck = had && (!!ig.problem || Date.now() - ig.stats!.at > 3 * 864e5), live = had && !stuck, asOf = stuck ? new Date(ig.stats!.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' }) : '', silent = can(me, 'money') && !resting ? quiet(deals) : [], mine = results.posts.filter((p) => p.igMediaId);
  // Her numbers come first once there are any; the first steps then wait underneath.
  const welcome = me?.owner && (!letter || prefs.letterOpened) && !reading && <Welcome />;
  return (
    <>
      <Head title={`${greeting()}, ${me?.name.split(' ')[0] ?? ''}`} action={<button className="btn solid" onClick={() => make('project', { stage: 'Planning' })}>New project</button>}>{long(now)}</Head>
      <NewYear />
      {reading ? <Letter text={letter} onClose={() => { setReading(false); savePrefs({ letterOpened: true }); }} /> : letter && !prefs.letterOpened && <section className="notice"><p>There’s a letter for you.</p><button className="btn solid" onClick={() => setReading(true)}>Open it</button></section>}
      {!prefs.igLater && can(me, 'admin') && <ConnectCard onLater={() => { savePrefs({ igLater: true }); toast('You can connect any time from Profile, Settings'); }} />}
      {me?.owner && (!letter || prefs.letterOpened) && !reading && <LetterWaiting />}
      {ig && !live && welcome}
      <RestNudge />
      {stuck && <section className="notice stuck"><p>Instagram hasn’t sent new numbers since {asOf}.<small>Everything else works. You can add a post’s numbers from a screenshot meanwhile.</small></p><div className="actions"><button className="btn solid" onClick={() => go('insights/results/add')}>Add from a screenshot</button>{can(me, 'admin') && <button className="btn quiet" onClick={() => go('profile/settings')}>See why</button>}</div></section>}
      <AwayNote /><PlanNudge />
      <Laid parts={{
        numbers: live ? <div className="bento"><Hero o={ig!} posts={mine} /><section className="panel up-next s4">{upNext}{ig!.can.comments && can(me, 'inbox') && <Answer />}</section><Small o={ig!} /><Latest posts={mine} n={8} span={8} /><Moved o={ig!} /><Watchers o={ig!} span={3} /><Formats o={ig!} span={3} /><Online o={ig!} span={3} /><Places o={ig!} by="city" title="Cities" span={3} /></div> : <div className="dash"><section className="views"><SectionHead title="Views on recent posts"><button className="btn small quiet" onClick={() => go('insights/results')}>Open insights</button></SectionHead>
          {viewed.length ? <><Columns format={(n) => n.toLocaleString('en-IN')} items={viewed.map((p) => ({ key: p.key, label: dm(p.date), value: p.metrics.views!, tip: `${p.title}: ${p.metrics.views!.toLocaleString('en-IN')} views`, onOpen: () => (p.projectId ? edit('project', p.projectId) : go('insights/results')) }))} />{results.sample && <Hint>Sample numbers, made up.</Hint>}</> : <Empty>Post something and add its views, or connect Instagram, to see a chart here.</Empty>}</section><section className="up-next">{upNext}</section></div>,
        stats: <Stats items={[
        { name: 'Posted this week', value: String(posts.filter((e) => e.type === 'posted').length), note: posts.some((e) => e.type === 'post') ? `${posts.filter((e) => e.type === 'post').length} more planned` : 'nothing else planned', icon: 'sent', href: '#/calendar/calendar' },
        { name: 'In progress', value: String(open.length), note: open.length === 1 ? 'project' : 'projects', icon: 'content', href: '#/content/projects' },
        { name: 'Ideas', value: String(ideas.length), note: waiting ? `${waiting} new to review` : 'saved', icon: 'idea', href: '#/content/ideas' },
        ...(!can(me, 'money') ? [] : [{ name: 'Owed to you', value: rupees(owed), note: overdue ? `${rupees(overdue)} late` : 'nothing late', icon: 'rupee' as const, href: '#/brands/deals' }]),
      ]} />,
        week: <section className="week-panel"><SectionHead title="This week"><button className="btn small quiet" onClick={() => go('calendar/calendar')}>Open calendar</button></SectionHead>
          <ol className="planner">{days.map((x) => <li key={x} aria-current={x === now ? 'date' : undefined}><header><small>{fromIso(x).toLocaleDateString('en-IN', { weekday: 'short' })}</small><b>{fromIso(x).getDate()}</b></header>{events.filter((e) => e.date === x).slice(0, 4).map((e) => <button key={e.key} className={e.type} onClick={() => edit(e.open[0], e.open[1])}>{e.img && <img src={`/api/instagram/thumb/${e.img}`} alt="" loading="lazy" />}<strong>{e.title}</strong><small>{e.type === 'post' ? 'Post' : e.note}{e.time && `, ${e.time}`}</small></button>)}</li>)}</ol>
          <div className="strip-days" role="group" aria-label="Days this week">{days.map((x) => { const its = events.filter((e) => e.date === x); return <button key={x} aria-pressed={day === x} aria-current={x === now ? 'date' : undefined} aria-label={`${long(x)}, ${its.length} planned`} onClick={() => setDay(x)}><small>{fromIso(x).toLocaleDateString('en-IN', { weekday: 'short' })}</small><b>{fromIso(x).getDate()}</b><span>{its.slice(0, 3).map((e) => <i key={e.key} className={`dot ${e.type}`} />)}</span></button>; })}</div>
          <div className="day-list">{on.length ? <ul className="rows">{on.map(row)}</ul> : <Empty>{day === now ? 'Nothing planned today.' : `Nothing planned for ${when(day)}.`}</Empty>}</div>
        </section>,
        attention: (late.length > 0 || review.length > 0 || waiting > 0 || offers.length > 0 || fresh.length > 0 || ahead.length > 0 || silent.length > 0) && <section><h2>Needs your attention</h2><ul className="rows">{review.map((p) => <li key={p.id}><button className="row" onClick={() => go(`content/review/${p.id}`)}><span><strong>{p.title || 'Untitled'}</strong><small>Ready for your approval</small></span></button></li>)}{late.map(row)}{silent.slice(0, 3).map(({ deal, days }) => <li key={deal.id}><button className="row" onClick={() => edit('deal', deal.id)}><span><strong>{deal.brand || 'A brand'} has gone quiet</strong><small>Nothing for {days} days. Send a follow-up?</small></span></button></li>)}{offers.length > 0 && <li><button className="row" onClick={() => go('agents/team')}><span><strong>{count(offers.length, 'suggestion')} from your agents</strong><small>{offers[0].title || offers[0].about}</small></span></button></li>}{ahead.map((w) => <li key={w.key}><button className="row" onClick={() => go('instagram/posts')}><span><strong>“{w.title}” is ahead of your usual</strong><small>{w.views.toLocaleString('en-IN')} views so far, {w.times.toFixed(1)} times your middle post</small></span></button></li>)}{fresh.length > 0 && <li><button className="row" onClick={() => go('instagram/posts')}><span><strong>{fresh.length} new {fresh.length === 1 ? (fresh[0].type === 'Reel' ? 'reel' : 'post') : 'posts'} from Instagram</strong><small>Brought in for you</small></span></button></li>}{waiting > 0 && <li><button className="row" onClick={() => go('content/ideas')}><span><strong>{waiting} new {waiting === 1 ? 'concept' : 'concepts'}</strong><small>Keep or reject</small></span></button></li>}</ul></section>,
        capture: <section><form className="capture" onSubmit={(e) => { e.preventDefault(); add('idea'); }}>
          <label htmlFor="cap">Capture an idea</label>
          <textarea id="cap" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a thought or paste a link" />
          <div>{text.trim() ? <><button className="btn solid">Save as idea</button><button type="button" className="btn" onClick={() => add('todo')}>Add to my list</button></> : <><Recorder label="Voice note" onDone={(f) => attach(f.id, f.name, true)} /><Upload accept="image/*" label="Picture" multiple={false} onDone={(f) => attach(f.id, f.name, false)} /></>}</div>
        </form></section>,
        tasks: <HomeTasks />,
        aims: <HomeAims />,
        list: <section><h2>My list</h2>
          {todo.length ? <ul className="rows todo">{todo.map((t) => <li key={t.id}><label className={t.done ? 'done' : ''}><input type="checkbox" checked={t.done} onChange={(e) => save('todo', t.id, { done: e.target.checked })} /><span>{t.title}{t.date && !t.done && <small className={t.date < now ? 'late' : ''}>{when(t.date)}</small>}</span></label><button className="btn small quiet" aria-label={`Delete ${t.title}`} onClick={() => { remove(t.id); undoable(t.id, 'Deleted'); }}>Delete</button></li>)}</ul> : <Empty>Nothing on your list.</Empty>}</section>,
        progress: <section><SectionHead title="In progress"><button className="btn small quiet" onClick={() => go('content/projects')}>See all</button></SectionHead>
          {drafts.length ? <ul className="rows">{drafts.map((p) => <li key={p.id}><button className="row" onClick={() => edit('project', p.id)}><span><strong>{p.title || 'Untitled'}{p.sample && <Sample />}</strong><small>{nextStep(p)}</small></span><em><Pill>{p.stage}</Pill></em></button></li>)}</ul> : <Empty>Nothing in progress. Start a project, or turn an idea into one.</Empty>}</section>,
        coming: (nudges.length > 0 || soon) && <section><h2>Coming up</h2><ul className="points">{nudges.map((n) => <li key={n}>{n}</li>)}{soon && <li>{soon.name} is {when(soon.date)}. <a href="#/calendar/dates">Key dates</a></li>}</ul></section>,
        dos: dos && <section><SectionHead title={<>Dos and don’ts{dos.sample && <Sample />}</>}><button className="btn small quiet" onClick={() => go('agents/reports/dos')}>Open report</button></SectionHead>
          <ul className="brief-dos">{dos.sections.flatMap((x) => x.items.slice(0, 2).map((i, n) => <li key={x.title + n} className={x.tone}><span className="mark"><Icon name={x.tone === 'good' ? 'yes' : 'no'} /></span><p><span className="sr">{x.title}: </span>{i.text}</p></li>))}</ul></section>,
      }} />
      {stuck && !view.hidden.includes('numbers') && <><h2 className="as-of">Your Instagram, as of {asOf}</h2><div className="bento"><Hero o={ig!} posts={mine} /><Small o={ig!} /><Latest posts={mine} n={8} span={12} /><Watchers o={ig!} span={4} /><Formats o={ig!} span={4} /><Places o={ig!} by="city" title="Cities" span={4} /></div></>}
      {(!ig || live) && welcome}
      <ArrangeHome />
    </>
  );
}
