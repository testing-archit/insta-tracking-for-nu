import { useState } from 'react';
import { FORMATS, HOOKS, METRICS, PILLARS, STAGES, TEXT_FIELDS } from '../../shared/constants';
import { METRIC_NAMES } from '../../shared/results';
import { useApp } from '../App';
import { askAi, post, useFiles, useGet } from '../api';
import { nextStep } from '../plan';
import { ago, flush, getItem, newId, remove, save, today, useAll, useCan, useItem, type Project } from '../store';
import { PostOptions, TagSets } from '../areas/posting';
import { CoverMaker, templateFrom } from './Create';
import { Checks, Choice, copy, Field, Files, Prompter, Proposals, Sample, Select, Sheet, Title, toast, undoable } from '../ui';

function Translate({ id, use }: { id: string; use: (v: string) => void }) {
  const [to, setTo] = useState('Hinglish');
  return <div className="translate"><Select label="Put the caption into" value={to} onChange={setTo} options={['Hinglish', 'Hindi', 'English'].map((x) => [x, x])} /><Proposals key={to} task="translate" id={id} text={to} keep={id} button="Translate" use={use} /></div>;
}
export function ProjectPage({ id }: { id: string }) {
  const { go, edit } = useApp(), money = useCan('money'), p = useItem('project', id), songs = useAll('song'), deals = useAll('deal'), series = [...new Set(useAll('project').map((x) => x.series).filter(Boolean))];
  const [history, setHistory] = useState(false), [prompt, setPrompt] = useState(false), [cover, setCover] = useState(false), [notes, setNotes] = useState<{ notes: { quote: string; problem: string; fix: string }[]; strongest: string } | null>(null), [busy, setBusy] = useState(false);
  const voice = useItem('voice', 'voice');
  if (!p) return <p className="empty">This project was deleted. <a href="#/content/projects">See all projects</a></p>;
  const set = (x: Partial<Project>) => save('project', id, x), song = songs.find((s) => s.id === p.songId), locked = p.stage === 'Scheduled';
  const add = (key: 'shots' | 'checklist') => (v: string) => set({ [key]: [...(getItem('project', id)?.[key] ?? []), ...v.split('\n').filter((t) => t.trim()).map((text) => ({ id: newId(), text: text.replace(/^[-*\d.]+\s*/, ''), done: false }))] });
  const review = async () => { setBusy(true); try { setNotes(await askAi('review', { id })); } catch (e) { toast((e as Error).message); } setBusy(false); };
  const apply = async (n: { quote: string; fix: string }) => {
    const field = (['script', 'hook', 'caption'] as const).find((f) => p[f].includes(n.quote));
    if (!field) { toast('That line has changed since. Copy the suggestion instead.'); return; }
    await post(`/api/versions/${id}`, { note: 'Before a suggestion' }).catch(() => {});
    set({ [field]: p[field].replace(n.quote, () => n.fix) }); setNotes({ ...notes!, notes: notes!.notes.filter((x) => x !== n) });
  };
  return (
    <div className="project">
      <p><a className="back" href="#/content/projects">All projects</a></p>
      <div className="titlebar"><Title value={p.title} onChange={(title) => set({ title })} placeholder="Name this project" label="Project title" />{p.sample && <Sample />}</div>
      <p className="next">{p.stage === 'Published' ? 'Posted. Add how it did below.' : `Next: ${nextStep(p).toLowerCase()}.`}</p>
      {locked && <p className="offline">This is approved and scheduled. Changing the caption, files or anything that goes along with the post cancels that approval. <a href={`#/content/review/${id}`}>See the schedule</a></p>}
      <Choice label="Stage" value={p.stage} options={[...STAGES]} onChange={(s) => (s === 'Scheduled' || (s === 'Published' && p.stage !== 'Published') ? go(`content/review/${id}`) : set({ stage: s as Project['stage'] }))} />
      <div className="actions"><button className="btn solid" onClick={() => go(`content/review/${id}`)}>{p.stage === 'Published' ? 'See the post' : 'Preview and approve'}</button><button className="btn" onClick={() => setHistory(true)}>Earlier versions</button><button className="btn" onClick={() => templateFrom(p)}>Save as template</button></div>

      <div className="cols"><div>
      <section><h2>Write</h2>
        {!voice?.examples.length && !voice?.sound && <p className="lead">Suggestions are neutral for now. <a href="#/profile/voice">Describe your voice</a> and they’ll sound more like you.</p>}
        <Field label="What’s it about?" value={p.brief} onChange={(brief) => set({ brief })} rows={3} />
        <Field label="Opening" value={p.hook} onChange={(hook) => set({ hook })} rows={1} placeholder="The first three seconds" />
        <Proposals task="hooks" id={id} keep={id} button="Sharpen the opening" use={(hook) => set({ hook })} />
        <Field label="Script" value={p.script} onChange={(script) => set({ script })} rows={8} aside={p.script && <button className="btn small" onClick={() => setPrompt(true)}>Open prompter</button>} hint={p.script ? `About ${Math.max(1, Math.round(p.script.replace(/\[[^\]]*\]/g, '').split(/\s+/).filter(Boolean).length / 2.4))} seconds of talking` : undefined} />
        <div className="suggest-row">{p.script ? <><Proposals task="shorter" id={id} keep={id} button="Make it shorter" use={(script) => set({ script })} /><Proposals task="structures" id={id} keep={id} button="Other structures" use={(script) => set({ script })} /></> : <Proposals task="draft" id={id} keep={id} button="Draft a script" use={(script) => set({ script })} />}
          <div className="suggest"><button className="btn" onClick={review} disabled={busy}>{busy ? 'Reading…' : 'What’s weak or unclear?'}</button></div></div>
        {notes && <div className="notes"><p><strong>Strongest part</strong> {notes.strongest}</p>{notes.notes.map((n) => <div key={n.quote}><q>{n.quote}</q><p>{n.problem}</p><p><strong>Try</strong> {n.fix}</p><div className="actions"><button className="btn small solid" onClick={() => void apply(n)}>Use this</button><button className="btn small quiet" onClick={() => setNotes({ ...notes, notes: notes.notes.filter((x) => x !== n) })}>Leave it</button></div></div>)}{!notes.notes.length && <p>Nothing else to flag.</p>}</div>}
      </section>
      <section><h2>Footage and files</h2>
        <Files ids={p.fileIds} onChange={(fileIds) => set({ fileIds, finalIds: p.finalIds.filter((x) => fileIds.includes(x)) })} extra={(f) => (f.type === 'video' || f.type === 'image') && <button className="btn small" aria-pressed={p.finalIds.includes(f.id)} onClick={() => set({ finalIds: p.finalIds.includes(f.id) ? p.finalIds.filter((x) => x !== f.id) : p.format === 'Carousel' ? [...p.finalIds, f.id] : [f.id] })}>{p.finalIds.includes(f.id) ? `Posting this${p.format === 'Carousel' ? ` (${p.finalIds.indexOf(f.id) + 1})` : ''}` : 'Post this one'}</button>} />
        <p className="hint">Upload only what you made or are allowed to use. Tap a recording to cut it and add subtitles.</p>
      </section>
      <section><h2>Post</h2>
        <Field label="Caption" value={p.caption} onChange={(caption) => set({ caption })} rows={4} hint={`${p.caption.length} of 2,200 characters`} aside={p.caption && <button className="btn small" onClick={() => copy(p.caption, 'Caption copied')}>Copy</button>} />
        <TagSets p={p} set={set} />
        <Proposals task="captions" id={id} keep={id} button={voice?.examples.length || voice?.sound ? 'Draft captions in my voice' : 'Draft captions'} use={(caption) => set({ caption })} />
        {p.caption.trim() && <Translate id={id} use={(caption) => set({ caption })} />}
        <Field label="Words on the cover" value={p.coverText} onChange={(coverText) => set({ coverText })} aside={p.format === 'Reel' && <button className="btn small" onClick={() => setCover(true)}>{p.coverId || p.coverAt >= 0 ? 'Change the cover' : 'Make a cover'}</button>} />
        <Field label="Credits" value={p.credits} onChange={(credits) => set({ credits })} rows={2} placeholder="Singer, composer, lyricist, who held the camera" aside={song && !p.credits && <button className="btn small" onClick={() => set({ credits: [`Song: ${song.title}`, song.artist && `Original artist: ${song.artist}`, song.writers && `Written by: ${song.writers}`].filter(Boolean).join('\n') })}>Fill from song</button>} />
        <div className="pair"><Field label="Post on" type="date" value={p.date} onChange={(date) => set({ date })} /><Field label="Time" type="time" value={p.time} onChange={(time) => set({ time })} /></div>
        <Choice label="Pillar" value={p.pillar} options={[...PILLARS]} onChange={(v) => set({ pillar: v as Project['pillar'] })} />
        <div className="pair"><Field label="Series" value={p.series} onChange={(v) => set({ series: v })} list={series} /><Select label="Opening type" value={p.hookType} onChange={(v) => set({ hookType: v as Project['hookType'] })} options={[['', 'Not set'], ...HOOKS.map((h): [string, string] => [h, h])]} /></div>
      </section>
      <PostOptions p={p} set={set} />
      </div><div>
      {p.stage === 'Published' && <Numbers p={p} />}
      <section><h2>Plan</h2>
        <div className="pair"><Field label="Shoot day" type="date" value={p.shootDate} onChange={(shootDate) => set({ shootDate })} /><Select label="Format" value={p.format} onChange={(f) => set({ format: f as Project['format'] })} options={FORMATS.map((f) => [f, f])} /></div>
        <Checks label="Shots" items={p.shots} onChange={(shots) => set({ shots })} add="Add a shot"><Proposals small task="shots" id={id} button={p.script ? 'Turn the script into shots' : 'Suggest a shot list'} pick={(r) => [r.items.join('\n')]} use={add('shots')} useLabel="Add these" /></Checks>
        <Checks label="Checklist" items={p.checklist} onChange={(checklist) => set({ checklist })} add="Add something to remember"><Proposals small task="checklist" id={id} button="Suggest a checklist" pick={(r) => [r.items.join('\n')]} use={add('checklist')} useLabel="Add these" /></Checks>
        <div className="pair"><Select label="Song" value={p.songId} onChange={(songId) => set({ songId })} options={[['', 'No song'], ...songs.map((s): [string, string] => [s.id, s.title || 'Untitled song'])]} />{money && <Select label="Brand deal" value={p.dealId} onChange={(dealId) => set({ dealId })} options={[['', 'My own post'], ...deals.map((d): [string, string] => [d.id, d.brand || 'Unnamed brand'])]} />}</div>
        {(song || deals.some((d) => d.id === p.dealId)) && <div className="actions">{song && <button className="btn small" onClick={() => edit('song', song.id)}>Open song and permissions</button>}{deals.some((d) => d.id === p.dealId) && <button className="btn small" onClick={() => edit('deal', p.dealId)}>Open deal</button>}</div>}
      </section>
      </div></div>
      <p className="end"><button className="btn quiet" onClick={() => { remove(id); undoable(id, 'Project deleted'); go('content/projects'); }}>Delete project</button></p>
      {prompt && <Prompter title={p.title} text={p.script} onClose={() => setPrompt(false)} />}
      {cover && <CoverMaker p={p} onClose={() => setCover(false)} />}
      {history && <History p={p} onClose={() => setHistory(false)} />}
    </div>
  );
}
export function Numbers({ p }: { p: Project }) {
  const m = useItem('metric', `metric-${p.id}`);
  return <section id="numbers"><h2>How it did</h2><p className="lead">{p.igMediaId ? 'Instagram updates these for you. Anything you type here is used until Instagram sends newer numbers.' : 'Copy these from the post’s insights on Instagram. Leave out what you don’t have.'}</p>
    <Field label="Link to the post" type="url" value={p.url} onChange={(url) => save('project', p.id, { url })} />
    <div className="numbers">{METRICS.map((k) => <Field key={k} label={METRIC_NAMES[k]} inputMode="numeric" value={m?.[k] ?? ''} onChange={(v) => save('metric', `metric-${p.id}`, { projectId: p.id, date: today(), [k]: v, sample: p.sample })} />)}<Field label="Length in seconds" inputMode="numeric" value={p.lengthSec} onChange={(lengthSec) => save('project', p.id, { lengthSec })} /></div>
    {m && <p className="hint">Entered by you, updated {ago(m.updatedAt)}.</p>}</section>;
}
const LABELS: Record<string, string> = { title: 'Title', brief: 'What it’s about', hook: 'Opening', script: 'Script', caption: 'Caption', coverText: 'Cover', credits: 'Credits' };
function History({ p, onClose }: { p: Project; onClose: () => void }) {
  const { data, error, reload } = useGet<{ id: number; at: number; note: string; data: Record<string, any> }[]>(`/api/versions/${p.id}`), [open, setOpen] = useState(0);
  const keep = async (note: string) => { try { await flush(); await post(`/api/versions/${p.id}`, { note }); await reload(); return true; } catch (e) { toast((e as Error).message); return false; } };
  const back = async (v: Record<string, any>) => { if (await keep('Before going back')) { save('project', p.id, Object.fromEntries(Object.entries(v).filter(([k, x]) => k !== 'shots' || Array.isArray(x)))); toast('Brought back. The version you had is kept here too.'); onClose(); } };
  return (
    <Sheet label="Earlier versions" onClose={onClose}>
      <button className="btn" onClick={async () => { if (await keep('Saved by you')) toast('This version is kept'); }}>Keep this version</button>
      <p className="hint">Versions are also kept by themselves as you write.</p>{error && <p className="error">{error}</p>}
      {data?.length === 0 && <p className="empty">No earlier versions yet.</p>}
      <ul className="rows">{data?.map((v) => { const changed = TEXT_FIELDS.filter((f) => v.data[f] !== p[f]); return <li key={v.id}><button className="row" aria-expanded={open === v.id} onClick={() => setOpen(open === v.id ? 0 : v.id)}><span><strong>{new Date(v.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</strong><small>{v.note || (changed.length ? `Different: ${changed.map((f) => LABELS[f].toLowerCase()).join(', ')}` : 'Same as now')}</small></span></button>
        {open === v.id && <div className="version">{changed.map((f) => <div key={f}><h3>{LABELS[f]}</h3><p>{v.data[f] || 'Empty'}</p></div>)}{!changed.length && <p>The writing is the same as now.</p>}<button className="btn solid small" onClick={() => void back(v.data)}>Go back to this</button></div>}</li>; })}</ul>
    </Sheet>
  );
}
