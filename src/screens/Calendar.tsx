import { useState } from 'react';
import { STAGES } from '../../shared/constants';
import { Head, useApp } from '../App';
import { useGet } from '../api';
import { nextStep, useDiary } from '../plan';
import { n0 } from '../charts';
import { useResults } from './Insights';
import { fromIso, getItem, iso, long, save, today, useAll, usePrefs, type Project } from '../store';
import { Sample, Tabs, toast, useDrag } from '../ui';
import { KEY_DATES } from '../../shared/dates';
import { workload } from '../../shared/grow';
import { FilmingDays, KeyDates } from './Filming';
import { CommentState, GridPage, PauseBar, Rescue } from '../areas/posting';
import { awayOn } from '../../shared/areas/everyday';
import { Tasks } from '../areas/everyday-tasks';
import { AwayNote, AwaySheet, PlanWeek } from '../areas/everyday-week';
import { Empty, Hint, SectionHead } from '../parts';

const tabs = (at: string) => <Tabs base="calendar" at={at} items={[['calendar', 'Calendar'], ['week', 'Plan the week'], ['tasks', 'Tasks'], ['grid', 'Profile grid'], ['pipeline', 'Pipeline'], ['filming', 'Filming days'], ['dates', 'Key dates'], ['log', 'Publishing log']]} />;
export function CalendarPages({ route }: { route: string[] }) { return route[1] === 'grid' ? <GridPage tabs={tabs('grid')} /> : route[1] === 'week' ? <PlanWeek tabs={tabs('week')} /> : route[1] === 'tasks' ? <Tasks tabs={tabs('tasks')} /> : route[1] === 'pipeline' ? <Pipeline /> : route[1] === 'log' ? <Log /> : route[1] === 'filming' ? <FilmingDays tabs={tabs('filming')} /> : route[1] === 'dates' ? <KeyDates tabs={tabs('dates')} /> : <Calendar />; }

function Calendar() {
  const { edit, make } = useApp(), events = useDiary(), r = useResults(), now = today(), [day, setDay] = useState(now), [month, setMonth] = useState(now.slice(0, 7)), { away } = usePrefs(), [resting, setResting] = useState(false);
  const first = fromIso(`${month}-01`), lead = (first.getDay() + 6) % 7, days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const move = (n: number) => { const m = iso(new Date(first.getFullYear(), first.getMonth() + n, 1)).slice(0, 7); setMonth(m); setDay(m === now.slice(0, 7) ? now : `${m}-01`); };
  const drag = useDrag((what, date) => { const [kind, id] = what.split(':'), p = getItem('project', id); if (!p) return; const key = kind === 'shoot' ? 'shootDate' : 'date', old = p[key]; if (old === date) return; save('project', id, { [key]: date }); setDay(date); toast(`${p.title || 'Moved'}: ${kind === 'shoot' ? 'shoot' : 'post'} on ${long(date)}`, () => save('project', id, { [key]: old })); });
  const special = new Map(KEY_DATES.map((k) => [k.date, k.name])), busy = workload(events.filter((e) => !e.sample), now), its = events.filter((e) => e.date === day), loose = useAll('project').filter((p) => !p.date && !['Published', 'Scheduled'].includes(p.stage));
  const up = events.filter((e) => e.type === 'posted' && e.date.startsWith(month)), seen = r.sample ? 0 : r.posts.filter((p) => p.date.startsWith(month)).reduce((n, p) => n + (p.metrics.views ?? 0), 0), ahead = events.filter((e) => e.type !== 'posted' && e.date.startsWith(month) && e.date >= now).length;
  return (
    <div ref={drag}>
      <Head action={<div className="stepper"><button className="btn" onClick={() => move(-1)} aria-label="Previous month">Back</button><button className="btn" onClick={() => move(1)} aria-label="Next month">Next</button></div>}>{first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}{up.length > 0 && `. ${up.length} posted${seen ? `, ${n0(seen)} views on them so far` : ''}`}{ahead > 0 && `. ${ahead} still planned`}</Head>{tabs('calendar')}<PauseBar /><Rescue />
      <AwayNote />{resting && <AwaySheet onClose={() => setResting(false)} />}
      {busy.length > 0 && !awayOn(away, now) && <ul className="gentle" aria-label="A gentle nudge">{busy.map((b) => <li key={b}>{b}</li>)}</ul>}
      <div className="cal"><div><div className="month">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d} className="dow">{d}</span>)}
        {Array.from({ length: days }, (_, i) => { const d = `${month}-${String(i + 1).padStart(2, '0')}`, on = events.filter((e) => e.date === d); return <button key={d} data-drop={d} data-away={awayOn(away, d) || undefined} style={i ? undefined : { gridColumnStart: lead + 1 }} aria-pressed={day === d} aria-current={d === now ? 'date' : undefined} title={special.get(d)} aria-label={`${long(d)}${special.has(d) ? `, ${special.get(d)}` : ''}${awayOn(away, d) ? ', time off' : ''}${on.length ? `, ${on.length} ${on.every((e) => e.type === 'posted') ? 'posted' : 'planned'}` : ''}`} onClick={() => setDay(d)}><b>{i + 1}{special.has(d) && <u aria-hidden="true" />}</b>{on.some((e) => e.img) && <span className="pics">{on.filter((e) => e.img).slice(0, 3).map((e) => <img key={e.key} src={`/api/instagram/thumb/${e.img}`} alt="" loading="lazy" onError={(x) => { x.currentTarget.hidden = true; }} />)}</span>}{on.filter((e) => !e.img).slice(0, 3).map((e) => <i key={e.key} className={e.type} data-drag={e.drag || undefined}><span>{e.title}</span></i>)}</button>; })}
      </div>
      <ul className="legend"><li><i className="shoot" />Shoot</li><li><i className="post" />Post</li><li><i className="posted" />Posted</li><li><i className="work" />Brand work</li><li><i className="money" />Payment</li><li><u />Festival or key date</li><li><button className="btn small quiet" onClick={() => setResting(true)}>Take time off</button></li></ul></div><div>
      <section><SectionHead title={<>{day === now ? 'Today' : long(day)}{special.has(day) && <small>{special.get(day)}</small>}</>}><button className="btn solid" onClick={() => make('project', { date: day, stage: 'Planning' })}>Plan a post</button></SectionHead>
        {its.length ? <ul className="rows">{its.map((e) => <li key={e.key} data-drag={e.drag || undefined}><button className="row" onClick={() => edit(e.open[0], e.open[1])}>{e.img ? <img src={`/api/instagram/thumb/${e.img}`} alt="" /> : <i className={`dot ${e.type}`} />}<span><strong>{e.title}{e.sample && <Sample />}</strong><small>{e.note}</small></span><em>{e.time}</em></button></li>)}</ul> : <Empty>Nothing planned for this day.</Empty>}
      </section>
      {loose.length > 0 && <section><h2>No date yet</h2><Hint>Drag one onto a day. On a phone, press and hold first.</Hint><ul className="chips">{loose.map((p) => <li key={p.id} data-drag={`post:${p.id}`}><button onClick={() => edit('project', p.id)}>{p.title || 'Untitled'}</button></li>)}</ul></section>}
      </div></div>
    </div>
  );
}
function Pipeline() {
  const { edit, go } = useApp(), all = useAll('project');
  const drag = useDrag((id, stage) => { const p = getItem('project', id); if (!p || p.stage === stage) return; if (stage === 'Scheduled' || stage === 'Published') { go(`content/review/${id}`); return; } if (p.stage === 'Scheduled') { go(`content/review/${id}`); toast('Cancel the schedule first, then move it.'); return; } const old = p.stage; save('project', id, { stage: stage as Project['stage'] }); toast(`Moved to ${stage}`, () => save('project', id, { stage: old })); });
  return (
    <div ref={drag}><Head>Drag a project to change its stage.</Head>{tabs('pipeline')}
      <div className="board">{STAGES.map((s) => { const its = all.filter((p) => p.stage === s).sort((a, b) => (s === 'Published' ? b.publishedOn.localeCompare(a.publishedOn) : (a.date || '9').localeCompare(b.date || '9'))); return <section key={s} data-drop={s}><h2>{s} <small>{its.length || ''}</small></h2><ul>{its.slice(0, 30).map((p) => <li key={p.id} data-drag={p.id}><button onClick={() => edit('project', p.id)}><strong>{p.title || 'Untitled'}{p.sample && <Sample />}</strong><small>{s === 'Published' ? p.pillar : nextStep(p)}</small></button></li>)}</ul></section>; })}</div>
    </div>
  );
}
const STATE: Record<string, string> = { approved: 'Scheduled', preparing: 'Preparing', processing: 'Instagram is processing it', publishing: 'Posting', checking: 'Waiting for Instagram', published: 'Posted', failed: 'Not posted', cancelled: 'Cancelled' };
function Log() {
  const { data, error, reload } = useGet<any[]>('/api/publish', (d) => d.some((a) => ['preparing', 'processing', 'publishing', 'checking'].includes(a.state)) && 4000), [open, setOpen] = useState('');
  return <><Head>Every time the app posted for you, or tried to.</Head>{tabs('log')}<PauseBar />{error && <p className="error">{error}</p>}
    {data?.length ? <ul className="rows">{data.map((a) => <li key={a.id}><button className="row" aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? '' : a.id)}><span><strong>{a.snapshot.title || 'Untitled'}</strong><small>{a.error || `${a.snapshot.format}, ${new Date(a.run_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`}</small></span><em className={a.state === 'failed' ? 'late' : ''}>{a.held && a.state === 'approved' ? 'Held' : STATE[a.state]}</em></button>{open === a.id && <div className="version"><ol>{a.log.map((l: any, n: number) => <li key={n}>{new Date(l.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}: {l.text}</li>)}</ol><CommentState a={a} projectId={a.project_id} reload={reload} /><a className="btn small" href={`#/content/project/${a.project_id}`}>Open project</a></div>}</li>)}</ul> : data && <Empty>Nothing yet. Posts you put up by hand aren’t listed here.</Empty>}</>;
}
