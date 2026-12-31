import { useMemo, useState } from 'react';
import { FORMATS, IDEA_STATUS, PILLARS, STAGES } from '../../shared/constants';
import { Head, useApp } from '../App';
import { askAi, get, useFiles, useGet } from '../api';
import { Cover } from '../cover';
import { PHASES, stepOf } from '../plan';
import { create, newId, remove, save, useAll, useItem, when, type Concept, type Idea } from '../store';
import { Choice, Field, Files, Recorder, Sample, Select, Sheet, toast, undoable } from '../ui';
import { Boards, Carousels, Collabs, contentTabs, Hooks, SplitIdeas, Stories, Templates } from './Create';
import { Hashtags } from '../areas/posting';
import { ProjectPage } from './Project';
import { ReviewPage } from './Review';
import { Empty, Hint, More, Pair, SectionHead, count, fail } from '../parts';

const uniq = (v: string[]) => [...new Set(v.map((x) => x.trim()).filter(Boolean))].sort();
export const safeUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : '');

export function toProject(i: Idea, c?: Concept) {
  const id = create('project', {
    title: c?.title || i.title, ideaId: i.id, pillar: i.pillar, series: i.series, format: c?.format ?? 'Reel', stage: 'Planning', fileIds: i.fileIds, sample: i.sample,
    brief: [c?.angle, c?.plan, i.note, i.link && `Reference: ${i.link}`].filter(Boolean).join('\n\n'), hook: c?.hook ?? '', shots: (c?.shots ?? []).map((text) => ({ id: newId(), text, done: false })),
  });
  save('idea', i.id, { status: 'Project', projectId: id });
  return id;
}
export function Content({ route }: { route: string[] }) {
  if (route[1] === 'project') return <ProjectPage id={route[2]} />;
  if (route[1] === 'review') return <ReviewPage id={route[2]} />;
  const Page = { ideas: Ideas, hooks: Hooks, templates: Templates, boards: Boards, carousels: Carousels, stories: Stories, collabs: Collabs, hashtags: Hashtags }[route[1]] ?? Projects;
  return <Page />;
}
const tabs = contentTabs;

function Projects() {
  const { edit, make } = useApp(), files = useFiles().data?.files, all = useAll('project'), [stage, setStage] = useState('In progress');
  const shown = all.filter((p) => (stage === 'In progress' ? p.stage !== 'Published' : p.stage === stage)).sort((a, b) => (a.date || '9').localeCompare(b.date || '9') || b.updatedAt - a.updatedAt);
  const n = (s: string) => all.filter((p) => p.stage === s).length;
  return (
    <>
      <Head action={all.length > 0 && <button className="btn solid" onClick={() => make('project', { stage: 'Planning' })}>New project</button>}>{n('Ready for review') ? `${n('Ready for review')} waiting for your yes.` : ''}</Head>
      {tabs('projects')}
      {all.length > 0 && <div className="filters" role="group" aria-label="Show">{['In progress', ...STAGES].map((s) => <button key={s} aria-pressed={stage === s} onClick={() => setStage(s)}>{s}{s !== 'In progress' && n(s) > 0 && <b>{n(s)}</b>}</button>)}</div>}
      {shown.length ? <ul className="wall">{shown.map((p) => { const { phase, todo } = stepOf(p), at = PHASES.indexOf(phase), sent = p.stage === 'Published'; return <li key={p.id}><button onClick={() => edit('project', p.id)}><span className="wall-pic"><Cover p={p} files={files} moves />{p.date && !sent && <em>{when(p.date)}</em>}</span><strong>{p.title || 'Untitled'}{p.sample && <Sample />}</strong><small>{p.stage === 'Scheduled' ? 'Scheduled' : todo}</small><i className="wall-at" aria-hidden="true">{PHASES.map((x, i) => <u key={x} className={sent || i < at ? 'done' : i === at ? 'now' : ''} />)}</i></button></li>; })}</ul>
        : all.length ? <Empty>Nothing at this stage.</Empty> : <Empty eg={['Terrace song', 'Idea, film, edit, post: one step at a time']} act={['New project', () => make('project', { stage: 'Planning' })]}>A project takes one post from an idea to Instagram.</Empty>}
    </>
  );
}

function Ideas() {
  const { edit, make } = useApp(), all = useAll('idea'), [q, setQ] = useState(''), [board, setBoard] = useState(''), [pillar, setPillar] = useState(''), [status, setStatus] = useState('');
  const boards = uniq(all.map((i) => i.board)), needle = q.trim().toLowerCase();
  const { data: files } = useFiles();
  const said = useGet<{ fileId: string; text: string }[]>(needle.length > 1 ? `/api/transcripts?q=${encodeURIComponent(needle)}` : null);
  const shown = useMemo(() => all.filter((i) => (!board || i.board === board) && (!pillar || i.pillar === pillar) && (status ? i.status === status : i.status !== 'Parked')
    && (!needle || [i.title, i.note, i.link, i.mood, i.series, i.campaign, i.board].join(' ').toLowerCase().includes(needle) || said.data?.some((s) => i.fileIds.includes(s.fileId)))).sort((a, b) => b.updatedAt - a.updatedAt), [all, board, pillar, status, needle, said.data]);
  return (
    <>
      <Head action={all.length > 0 && <button className="btn solid" onClick={() => make('idea', { board })}>New idea</button>}>{all.length > 0 && `${count(all.length, 'idea')} saved.`}</Head>
      {tabs('ideas')}
      {all.length > 0 && <><Field label="Search ideas and voice notes" type="search" value={q} onChange={setQ} />
      <div className="filters" role="group" aria-label="Pillar and status">{PILLARS.map((p) => <button key={p} aria-pressed={pillar === p} onClick={() => setPillar(pillar === p ? '' : p)}>{p}</button>)}{IDEA_STATUS.map((s) => <button key={s} aria-pressed={status === s} onClick={() => setStatus(status === s ? '' : s)}>{s === 'Project' ? 'Became a project' : s}</button>)}</div></>}
      {boards.length > 0 && <div className="filters" role="group" aria-label="Boards">{['', ...boards].map((b) => <button key={b} aria-pressed={board === b} onClick={() => setBoard(b)}>{b || 'All boards'}</button>)}</div>}
      {shown.length ? <ul className="ideas-wall">{shown.map((i) => { const pic = files?.files.find((f) => i.fileIds.includes(f.id) && f.info.thumb); return <li key={i.id}><button onClick={() => edit('idea', i.id)}>{pic && <img src={`/api/files/${pic.id}/thumb`} alt="" loading="lazy" />}<strong>{i.title || i.note.slice(0, 60) || 'Untitled idea'}{i.sample && <Sample />}</strong>{i.note && <p>{i.note}</p>}<small>{[i.pillar, i.mood, i.series, i.status !== 'New' && (i.status === 'Project' ? 'became a project' : i.status.toLowerCase())].filter(Boolean).join(', ')}</small></button></li>; })}</ul> : all.length ? <Empty>No ideas match. Clear a filter or try another word.</Empty> : <Empty eg={['Sing to the scooters', 'They honk in tune at the signal']} act={['New idea', () => make('idea', { board })]}>Drop anything here: a line, a link, a voice note, a picture.</Empty>}
    </>
  );
}

export function IdeaSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { edit } = useApp(), i = useItem('idea', id), ideas = useAll('idea'), concepts = useAll('concept').filter((c) => c.ideaId === id), [busy, setBusy] = useState(false), [noted] = useState(!!i?.note);
  const notes = useGet<any[]>(i?.fileIds.length ? '/api/files' : null, () => false);
  if (!i) return null;
  const set = (p: Partial<Idea>) => save('idea', id, p);
  const go = (c?: Concept) => { const pid = toProject(i, c); onClose(); edit('project', pid); };
  const more = async () => {
    setBusy(true);
    try { const r = await askAi<{ concepts: any[] }>('concepts', { id }); r.concepts.forEach((c) => create('concept', { ...c, ideaId: id, state: 'proposed', sample: i.sample })); if (i.status === 'New') set({ status: 'Exploring' }); } catch (e) { fail(e); }
    setBusy(false);
  };
  const useWords = async () => { const said: string[] = []; for (const f of i.fileIds) { const x = await get(`/api/files/${f}`).catch(() => null); if (x?.transcript?.result?.text) said.push(x.transcript.result.text); } if (said.length) { set({ note: [i.note, ...said].filter(Boolean).join('\n') }); toast('Added to the note'); } else toast('Not written out yet. Give it a few seconds.'); };
  return (
    <Sheet label="Idea" onClose={onClose} foot={<><button className="btn solid" onClick={() => (i.projectId ? (onClose(), edit('project', i.projectId)) : go())}>{i.projectId ? 'Open its project' : 'Make it a project'}</button><button className="btn quiet" onClick={() => { remove(id); undoable(id, 'Idea deleted'); onClose(); }}>Delete</button></>}>
      <Field label="The idea" value={i.title} onChange={(title) => set({ title })} rows={2} autoFocus={!i.title} placeholder="A line, a song, something you saw" />
      {noted && <Field label="Notes" value={i.note} onChange={(note) => set({ note })} rows={3} />}
      <Files ids={i.fileIds} onChange={(fileIds) => { set({ fileIds }); void notes.reload(); }} accept="image/*,audio/*" />
      <div className="actions"><Recorder onDone={(f) => set({ fileIds: [...i.fileIds, f.id] })} />{i.fileIds.length > 0 && <button className="btn" onClick={useWords}>Write my voice note into the notes</button>}{(i.fileIds.length > 0 || i.note.length > 80) && <SplitIdeas fileIds={i.fileIds} text={i.fileIds.length ? '' : i.note} />}</div>
      <More title="Add details" note={[i.pillar, i.mood, i.board, i.series, i.campaign].filter(Boolean).join(', ') || 'Notes, a link, mood, board. All optional'} open={!!i.link}>
      {!noted && <Field label="Notes" value={i.note} onChange={(note) => set({ note })} rows={3} />}
      <Field label="Link" type="url" value={i.link} onChange={(link) => set({ link })} hint="The link is saved as a reference. Nothing is copied from the page." aside={safeUrl(i.link) && <a className="btn small" href={safeUrl(i.link)} target="_blank" rel="noreferrer">Open</a>} />
      <Choice label="Pillar" value={i.pillar} options={[...PILLARS]} onChange={(pillar) => set({ pillar: pillar as Idea['pillar'] })} />
      <Choice label="Status" value={i.status} options={IDEA_STATUS.filter((s) => s !== 'Project' || i.projectId) as string[]} onChange={(status) => set({ status: status as Idea['status'] })} />
      <Pair><Field label="Mood" value={i.mood} onChange={(mood) => set({ mood })} /><Field label="Board" value={i.board} onChange={(board) => set({ board })} list={uniq(ideas.map((x) => x.board))} /></Pair>
      <Pair><Field label="Series" value={i.series} onChange={(series) => set({ series })} list={uniq(ideas.map((x) => x.series))} /><Field label="Campaign" value={i.campaign} onChange={(campaign) => set({ campaign })} list={uniq(ideas.map((x) => x.campaign))} /></Pair>
      </More>
      {(concepts.length > 0 || i.title.trim() || i.note || i.fileIds.length > 0) && <section><SectionHead title="Ways to make it"><button className="btn" onClick={more} disabled={busy || !(i.title || i.note || i.fileIds.length)}>{busy ? 'Thinking…' : concepts.length ? 'Show me others' : 'Suggest concepts'}</button></SectionHead>
        {concepts.length ? <ul className="concepts">{concepts.sort((a, b) => b.updatedAt - a.updatedAt).map((c) => <ConceptCard key={c.id} c={c} onUse={() => go(c)} />)}</ul> : <Hint>Get four different takes on this idea, each with an opening, shots and a plan. Keep, change or reject any of them.</Hint>}
      </section>}
    </Sheet>
  );
}
function ConceptCard({ c, onUse }: { c: Concept; onUse: () => void }) {
  const [editing, setEditing] = useState(false), set = (p: Partial<Concept>) => save('concept', c.id, p);
  return (
    <li className={c.state}>
      {editing ? <><Field label="Title" value={c.title} onChange={(title) => set({ title })} /><Select label="Format" value={c.format} onChange={(f) => set({ format: f as Concept['format'] })} options={FORMATS.map((f) => [f, f])} /><Field label="Angle" value={c.angle} rows={2} onChange={(angle) => set({ angle })} /><Field label="Opening" value={c.hook} rows={2} onChange={(hook) => set({ hook })} /><Field label="Shots, one per line" value={c.shots.join('\n')} rows={3} onChange={(v) => set({ shots: v.split('\n').slice(0, 60) })} /><Field label="Plan" value={c.plan} rows={2} onChange={(plan) => set({ plan })} /></>
        : <><h3>{c.title}{c.sample && <Sample />}</h3><p>{c.angle}</p><p><strong>Opens with</strong> {c.hook}</p><ol>{c.shots.filter(Boolean).map((s, n) => <li key={n}>{s}</li>)}</ol><p>{c.format}. {c.plan}</p></>}
      <div className="actions"><button className="btn small solid" onClick={onUse}>Make this one</button>{c.state === 'proposed' && <button className="btn small" onClick={() => set({ state: 'saved' })}>Save for later</button>}<button className="btn small" onClick={() => setEditing(!editing)}>{editing ? 'Done editing' : 'Edit'}</button><button className="btn small quiet" onClick={() => { remove(c.id); undoable(c.id, 'Rejected'); }}>Reject</button></div>
    </li>
  );
}
