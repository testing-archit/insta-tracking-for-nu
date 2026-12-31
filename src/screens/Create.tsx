// The smaller making tools in Content: openings, templates, moodboards, carousels, stories, collabs, covers.
import { useEffect, useRef, useState } from 'react';
import { COLLAB_STAGES, FORMATS, LOOKS, PILLARS, type Frame, type Slide } from '../../shared/constants';
import { median } from '../../shared/results';
import { Head, useApp } from '../App';
import { askAi, get, post, useFiles, type FileRow } from '../api';
import { canvas, COVER_LOOKS, drawCover, drawSlide, keep, picture } from '../draw';
import { Order, Shelf } from '../shelf';
import { create, flush, getItem, newId, remove, save, sync, today, useAll, when, type Project } from '../store';
import { Choice, copy, Field, Select, Sheet, src, Switch, Tabs, toast, undoable, Upload } from '../ui';
import { FrameStrip, PlainFrame } from '../areas/posting';
import { useResults } from './Insights';

const TABS: [string, string][] = [['projects', 'Projects'], ['ideas', 'Ideas'], ['hooks', 'Openings'], ['templates', 'Templates'], ['boards', 'Moodboards'], ['carousels', 'Carousels'], ['stories', 'Stories'], ['collabs', 'Collabs'], ['hashtags', 'Hashtags']];
export const contentTabs = (at: string) => <Tabs base="content" at={at} items={TABS} />;
const fail = (e: unknown) => toast((e as Error).message), num = (n: number) => Math.round(n).toLocaleString('en-IN');
const projectsList = (all: Project[]): [string, string][] => [['', 'None'], ...all.map((p): [string, string] => [p.id, p.title || 'Untitled'])];
/** Waits for a server job, and gives back what it found. */
export async function finish<T = any>(id: string, seconds = 240): Promise<T> { for (let i = 0; i < seconds; i++) { const j = await get(`/api/jobs/${id}`); if (j.status === 'done') return j.result; if (j.status === 'failed') throw new Error(j.error || 'That didn’t work. Try again.'); await new Promise((r) => setTimeout(r, 1000)); } throw new Error('This is taking longer than usual. Come back in a few minutes.'); }

export function Hooks() {
  const { edit } = useApp(), r = useResults(), projects = useAll('project'), tags = useAll('posttag'), saved = useAll('snippet').filter((s) => s.type === 'hook'), [text, setText] = useState(''), [busy, setBusy] = useState(false), mid = median(r.posts.map((p) => p.metrics.views ?? 0).filter(Boolean));
  const used = r.posts.flatMap((p) => { const hook = projects.find((x) => x.id === p.projectId)?.hook || tags.find((t) => t.id === `tag-${p.key}`)?.opening; return hook ? [{ key: p.key, hook, title: p.title, views: p.metrics.views, times: mid && p.metrics.views ? p.metrics.views / mid : 0, igId: p.igMediaId, projectId: p.projectId }] : []; }).sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
  const use = (hook: string) => edit('project', create('project', { hook, stage: 'Planning' }));
  const read = async () => { setBusy(true); try { const x = await finish(((await post('/api/instagram/openings')) as any).job); await sync(); await r.reload(); toast(x.read ? `${x.read} ${x.read === 1 ? 'opening' : 'openings'} written out${x.closed ? `. Instagram holds back ${x.closed} with licensed music` : ''}` : x.closed ? 'Instagram doesn’t share videos that use its licensed music, so those can’t be read.' : 'No words were heard in the first seconds.'); } catch (e) { fail(e); } setBusy(false); };
  return <><Head action={r.data?.instagram.connected && <button className="btn solid" disabled={busy} onClick={read}>{busy ? 'Listening…' : 'Read my best reels'}</button>}>Your own first lines, next to how those posts did.</Head>{contentTabs('hooks')}
    {used.length ? <ul className="rows">{used.slice(0, 40).map((h) => <li key={h.key} className="hook"><blockquote>{h.hook}</blockquote><small>{h.title}{h.views !== undefined && `. ${num(h.views)} views${h.times ? `, ${h.times.toFixed(1)} times your middle post` : ''}`}</small><div className="actions"><button className="btn small" onClick={() => use(h.hook)}>Start a project with it</button><button className="btn small quiet" onClick={() => { create('snippet', { type: 'hook', text: h.hook }); toast('Kept below'); }}>Keep</button></div></li>)}</ul> : <p className="empty">Openings appear here from posted projects. {r.data?.instagram.connected ? '“Read my best reels” listens to the first seven seconds of your ten most viewed reels and writes them down.' : 'Connect Instagram to read them from your reels too.'}</p>}
    {used.length > 0 && <p className="hint">One line doing well once doesn’t prove the line did it. Look for a pattern across several.</p>}
    <section><h2>Openings to try</h2><form className="inline" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { create('snippet', { type: 'hook', text: text.trim() }); setText(''); } }}><input value={text} onChange={(e) => setText(e.target.value)} aria-label="Save an opening" placeholder="A line you want to use one day" /><button className="btn">Save</button></form>
      {saved.length > 0 && <ul className="rows">{saved.map((s) => <li key={s.id} className="hook"><blockquote>{s.text}</blockquote><div className="actions"><button className="btn small" onClick={() => use(s.text)}>Start a project with it</button><button className="btn small quiet" onClick={() => { remove(s.id); undoable(s.id, 'Opening removed'); }}>Remove</button></div></li>)}</ul>}</section></>;
}
export const templateFrom = (p: Project) => { create('template', { title: p.series || p.title, pillar: p.pillar, series: p.series, format: p.format, hook: p.hook, script: p.script, shots: p.shots.map((x) => x.text), checklist: p.checklist.map((x) => x.text), caption: p.caption }); toast('Saved in Content, Templates'); };
const lines = (v: string) => v.split('\n').slice(0, 60);
export function Templates() {
  const { edit } = useApp(), ticks = (v: string[]) => v.filter((x) => x.trim()).map((text) => ({ id: newId(), text, done: false }));
  return <Shelf kind="template" label="Template" add="New template" sub="Reusable starts for things you make often." tabs={contentTabs('templates')} empty="No templates yet. Make one here, or open a project you liked and press “Save as template”."
    line={(t) => ({ title: t.title || 'Untitled', note: [t.format, t.pillar, t.shots.length ? `${t.shots.length} shots` : ''].filter(Boolean).join(', ') })}
    foot={(t) => <button className="btn solid" onClick={() => edit('project', create('project', { title: '', pillar: t.pillar, series: t.series, format: t.format, hook: t.hook, script: t.script, caption: t.caption, shots: ticks(t.shots), checklist: ticks(t.checklist), stage: 'Planning' }))}>Start a project</button>}>
    {(t, set) => <><Field label="Name" value={t.title} onChange={(title) => set({ title })} autoFocus={!t.title} /><div className="pair"><Select label="Format" value={t.format} onChange={(v) => set({ format: v as any })} options={FORMATS.map((f) => [f, f])} /><Field label="Series" value={t.series} onChange={(series) => set({ series })} /></div><Choice label="Pillar" value={t.pillar} options={[...PILLARS]} onChange={(v) => set({ pillar: v as any })} />
      <Field label="Opening" value={t.hook} rows={1} onChange={(hook) => set({ hook })} /><Field label="Script outline" value={t.script} rows={5} onChange={(script) => set({ script })} /><Field label="Shots, one per line" value={t.shots.join('\n')} rows={3} onChange={(v) => set({ shots: lines(v) })} /><Field label="Checklist, one per line" value={t.checklist.join('\n')} rows={3} onChange={(v) => set({ checklist: lines(v) })} /><Field label="Caption outline" value={t.caption} rows={3} onChange={(caption) => set({ caption })} /></>}
  </Shelf>;
}
export function Boards() {
  const { data, reload } = useFiles(), projects = useAll('project'), file = (id: string) => data?.files.find((f) => f.id === id);
  return <Shelf kind="board" label="Moodboard" add="New moodboard" sub="Pictures, props and places for a shoot." tabs={contentTabs('boards')} empty="No moodboards yet. Collect outfits, light, places and props for a shoot."
    line={(b) => { const f = b.items.map((i) => file(i.fileId)).find((x) => x?.info.thumb); return { title: b.title || 'Untitled', note: [`${b.items.length} ${b.items.length === 1 ? 'thing' : 'things'}`, projects.find((p) => p.id === b.projectId)?.title].filter(Boolean).join(', '), img: f && `/api/files/${f.id}/thumb` }; }}>
    {(b, set) => { const latest = () => getItem('board', b.id)?.items ?? b.items, put = (id: string, p: object) => set({ items: b.items.map((x) => (x.id === id ? { ...x, ...p } : x)) });
      return <><Field label="Name" value={b.title} onChange={(title) => set({ title })} autoFocus={!b.title} /><Field label="The feeling" value={b.note} rows={2} onChange={(note) => set({ note })} placeholder="Colours, light, what it should remind people of" /><Select label="For project" value={b.projectId} onChange={(projectId) => set({ projectId })} options={projectsList(projects)} />
        <div className="actions"><Upload accept="image/*" label="Add pictures" onDone={(f) => { set({ items: [...latest(), { id: newId(), fileId: f.id, note: '', link: '' }] }); void reload(); }} /><button className="btn" onClick={() => set({ items: [...b.items, { id: newId(), fileId: '', note: '', link: '' }] })}>Add a prop or note</button></div>
        <ul className="moodboard">{b.items.map((i, n) => { const f = file(i.fileId); return <li key={i.id}>{f && <img src={f.info.thumb ? `/api/files/${f.id}/thumb` : src(f)} alt={i.note} />}<Field label="Note" value={i.note} onChange={(note) => put(i.id, { note })} />{!i.fileId && <Field label="Link" type="url" value={i.link} onChange={(link) => put(i.id, { link })} />}<Order items={b.items} at={n} name={i.note || `item ${n + 1}`} onChange={(items) => set({ items })} /></li>; })}</ul><p className="hint">Use other people’s pictures only as a private reference.</p></>; }}
  </Shelf>;
}

function SlideView({ s, look, n, of, f }: { s: Slide; look: string; n: number; of: number; f?: FileRow }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { let on = true; void (async () => { await document.fonts.ready; const img = f ? await picture(src(f)).catch(() => null) : null; if (on && ref.current) drawSlide(ref.current.getContext('2d')!, s, look, img, n, of); })(); return () => { on = false; }; }, [s.title, s.text, s.fileId, look, n, of, f?.id]);
  return <canvas ref={ref} width={1080} height={1350} role="img" aria-label={`Slide ${n}: ${s.title || s.text || 'empty'}`} />;
}
export function Carousels() {
  const { edit } = useApp(), files = useFiles(), projects = useAll('project'), [busy, setBusy] = useState(false), file = (id: string) => files.data?.files.find((f) => f.id === id);
  const save2 = async (id: string) => {
    const c = getItem('carousel', id)!; setBusy(true);
    try {
      const made: string[] = []; await document.fonts.ready;
      for (const [i, s] of c.slides.entries()) { const [cv, g] = canvas(1350), f = file(s.fileId); drawSlide(g, s, c.look, f ? await picture(src(f)) : null, i + 1, c.slides.length); made.push((await keep(cv, `${c.title || 'Carousel'} ${i + 1}`)).id); }
      const p = getItem('project', c.projectId), pid = p?.id ?? create('project', { title: c.title || 'Carousel', format: 'Carousel', stage: 'Editing' });
      save('project', pid, { format: 'Carousel', fileIds: [...new Set([...(p?.fileIds ?? []), ...made])], finalIds: made }); save('carousel', id, { projectId: pid }); await flush(); edit('project', pid); toast('Slides saved to the project');
    } catch (e) { fail(e); }
    setBusy(false);
  };
  return <Shelf kind="carousel" label="Carousel" add="New carousel" sub="Write the slides here and save them as pictures." tabs={contentTabs('carousels')} empty="No carousels yet. Lyrics you wrote, a story in five slides, before and after: anything people swipe through." start={() => ({ slides: [{ id: newId(), title: '', text: '', fileId: '' }] })}
    line={(c) => ({ title: c.title || c.slides[0]?.title || 'Untitled', note: `${c.slides.length} ${c.slides.length === 1 ? 'slide' : 'slides'}` })}
    foot={(c) => <button className="btn solid" disabled={busy || c.slides.length < 2} onClick={() => void save2(c.id)}>{busy ? 'Saving…' : c.projectId ? 'Update its project' : 'Save to a project'}</button>}>
    {(c, set) => { const put = (id: string, p: object) => set({ slides: c.slides.map((s) => (s.id === id ? { ...s, ...p } : s)) });
      return <><Field label="Name" value={c.title} onChange={(title) => set({ title })} autoFocus={!c.title} /><Choice label="Look" value={c.look} options={LOOKS.filter((l) => l !== 'Photo')} onChange={(v) => set({ look: v as any })} />
        <ol className="deck">{c.slides.map((s, n) => <li key={s.id}><SlideView s={s} look={c.look} n={n + 1} of={c.slides.length} f={file(s.fileId)} /><div><Field label={`Slide ${n + 1} title`} value={s.title} rows={1} onChange={(title) => put(s.id, { title })} /><Field label="Text" value={s.text} rows={2} onChange={(text) => put(s.id, { text })} /><div className="actions"><Upload accept="image/*" multiple={false} label={s.fileId ? 'Change photo' : 'Add a photo'} onDone={async (f) => { await files.reload(); set({ slides: (getItem('carousel', c.id)?.slides ?? c.slides).map((x) => (x.id === s.id ? { ...x, fileId: f.id } : x)) }); }} />{s.fileId && <button className="btn small quiet" onClick={() => put(s.id, { fileId: '' })}>Remove photo</button>}</div><Order items={c.slides} at={n} name={`slide ${n + 1}`} onChange={(slides) => set({ slides })} /></div></li>)}</ol>
        {c.slides.length < 20 ? <button className="btn" onClick={() => set({ slides: [...c.slides, { id: newId(), title: '', text: '', fileId: '' }] })}>Add a slide</button> : <p className="hint">Instagram allows 20 slides.</p>}<Select label="Project" value={c.projectId} onChange={(projectId) => set({ projectId })} options={[['', 'Make a new one'], ...projectsList(projects).slice(1)]} /></>; }}
  </Shelf>;
}
const STICKERS = ['', 'Poll', 'Question box', 'Quiz', 'Slider', 'Countdown', 'Link', 'Music', 'Location', 'Mention'];
export function Stories() {
  return <Shelf kind="storyplan" label="Story plan" add="New story plan" sub="Plan the frames, then tick them off as you post." tabs={contentTabs('stories')} empty="No story plans yet. Stickers, polls and links can only be added in the Instagram app, so this keeps the plan beside you while you post." start={() => ({ date: today(), frames: [{ id: newId(), text: '', sticker: '', done: false }] })} sort={(a, b) => b.date.localeCompare(a.date)}
    line={(s) => ({ title: s.title || 'Untitled', note: `${s.frames.filter((f) => f.done).length} of ${s.frames.length} posted`, end: s.date && when(s.date) })}>
    {(s, set) => { const put = (id: string, p: Partial<Frame>) => set({ frames: s.frames.map((f) => (f.id === id ? { ...f, ...p } : f)) });
      return <><Field label="Name" value={s.title} onChange={(title) => set({ title })} autoFocus={!s.title} /><Field label="Day" type="date" value={s.date} onChange={(date) => set({ date })} />
        <ol className="stack">{s.frames.map((f, n) => <li key={f.id}><label className="agree"><input type="checkbox" checked={f.done} onChange={(e) => put(f.id, { done: e.target.checked })} /><span>Frame {n + 1} posted</span></label><Field label="What we see" value={f.text} rows={1} onChange={(text) => put(f.id, { text })} /><Select label="Sticker" value={f.sticker} onChange={(sticker) => put(f.id, { sticker })} options={STICKERS.map((x) => [x, x || 'None'])} /><Order items={s.frames} at={n} name={`frame ${n + 1}`} onChange={(frames) => set({ frames })} /></li>)}</ol>
        <div className="actions"><button className="btn" onClick={() => set({ frames: [...s.frames, { id: newId(), text: '', sticker: '', done: false }] })}>Add a frame</button><button className="btn" onClick={() => copy(s.frames.map((f, n) => `${n + 1}. ${f.text}${f.sticker ? ` (${f.sticker})` : ''}`).join('\n'), 'Plan copied')}>Copy the plan</button></div></>; }}
  </Shelf>;
}
export function Collabs() {
  const { edit } = useApp(), projects = useAll('project');
  return <Shelf kind="collab" label="Collab" add="New collab" sub="Who you want to make something with, and where it stands." tabs={contentTabs('collabs')} empty="No collabs yet. Add someone you’d love to sing or film with." sort={(a, b) => COLLAB_STAGES.indexOf(a.stage) - COLLAB_STAGES.indexOf(b.stage) || (a.date || '9').localeCompare(b.date || '9')}
    line={(c) => ({ title: c.name || c.handle || 'Someone', note: c.idea, end: <>{c.stage}{c.date && <small>{when(c.date)}</small>}</> })}
    foot={(c) => <button className="btn solid" onClick={() => { if (getItem('project', c.projectId)) edit('project', c.projectId); else { const pid = create('project', { title: `With ${c.name || c.handle}`, brief: c.idea, date: '', shootDate: c.date, stage: 'Planning', credits: c.handle ? `With @${c.handle.replace('@', '')}` : '' }); save('collab', c.id, { projectId: pid }); edit('project', pid); } }}>{getItem('project', c.projectId) ? 'Open its project' : 'Make it a project'}</button>}>
    {(c, set) => <><div className="pair"><Field label="Name" value={c.name} onChange={(name) => set({ name })} autoFocus={!c.name} /><Field label="Instagram handle" value={c.handle} onChange={(handle) => set({ handle })} /></div><Choice label="Where is it?" value={c.stage} options={[...COLLAB_STAGES]} onChange={(v) => set({ stage: v as any })} /><Field label="The idea" value={c.idea} rows={3} onChange={(idea) => set({ idea })} /><Field label="Filming day" type="date" value={c.date} onChange={(date) => set({ date })} /><Field label="Notes" value={c.notes} rows={2} onChange={(notes) => set({ notes })} placeholder="Who posts it, credits, splits, what you agreed" /><Select label="Project" value={c.projectId} onChange={(projectId) => set({ projectId })} options={projectsList(projects)} /></>}
  </Shelf>;
}

/** Pick a frame or a photo, add a title, save it as the cover. */
export function CoverMaker({ p, onClose }: { p: Project; onClose: () => void }) {
  const { data } = useFiles(), pics = (data?.files ?? []).filter((f) => p.fileIds.includes(f.id) && f.status === 'ready' && (f.type === 'image' || f.type === 'video')), [id, setId] = useState(''), f = pics.find((x) => x.id === (id || p.finalIds[0])) ?? pics[0], [at, setAt] = useState(p.coverAt >= 0 ? p.coverAt : 0.5), [title, setTitle] = useState(p.coverText || p.title), [look, setLook] = useState<string>('Shade'), [place, setPlace] = useState('Bottom'), [busy, setBusy] = useState(false), [tick, setTick] = useState(0);
  const view = useRef<HTMLCanvasElement>(null), video = useRef<HTMLVideoElement>(null), img = useRef<HTMLImageElement | null>(null);
  useEffect(() => { img.current = null; if (f?.type === 'image') void picture(src(f)).then((x) => { img.current = x; setTick((n) => n + 1); }).catch(fail); }, [f?.id]);
  useEffect(() => { const v = video.current; if (v && f?.type === 'video') v.currentTime = Math.min(at, (f.info.duration || 1) - 0.05); }, [at, f?.id]);
  useEffect(() => { void document.fonts.ready.then(() => { const g = view.current?.getContext('2d'), v = video.current; if (g) drawCover(g, f?.type === 'video' && v?.videoWidth ? { el: v, w: v.videoWidth, h: v.videoHeight } : img.current ? { el: img.current, w: img.current.naturalWidth, h: img.current.naturalHeight } : null, title, look, place); }); }, [title, look, place, tick, f?.id]);
  const done = async () => { setBusy(true); try { const x = await keep(view.current!, `${p.title || 'Project'} cover`), now = getItem('project', p.id)!; save('project', p.id, { coverId: x.id, coverText: title, fileIds: [...new Set([...now.fileIds, x.id])] }); toast('Cover saved to the project'); onClose(); } catch (e) { fail(e); } setBusy(false); };
  return <Sheet label="Cover" onClose={onClose} foot={<><PlainFrame p={p} f={f} at={at} onDone={onClose} /><button className="btn solid" disabled={busy || !f} onClick={() => void done()}>{busy ? 'Saving…' : 'Use this cover'}</button></>}>
    {!pics.length ? <p className="empty">Add a video or photo to the project first.</p> : <div className="cover-maker"><div className="cover-view"><canvas ref={view} width={1080} height={1920} role="img" aria-label="Cover preview" /><i aria-hidden="true" /></div><div>
      {f?.type === 'video' && <video ref={video} src={src(f)} muted playsInline preload="auto" crossOrigin="anonymous" className="offscreen" onLoadedData={(e) => { e.currentTarget.currentTime = at; }} onSeeked={() => setTick((n) => n + 1)} />}
      {pics.length > 1 && <Select label="Picture from" value={f?.id ?? ''} onChange={setId} options={pics.map((x) => [x.id, x.name])} />}
      {f?.type === 'video' && <div className="field"><label htmlFor="frame">Moment in the video</label><input id="frame" type="range" min={0} max={f.info.duration || 1} step={0.05} value={at} onChange={(e) => setAt(+e.target.value)} /><FrameStrip f={f} at={at} onPick={setAt} /></div>}
      <Field label="Title" value={title} rows={2} onChange={setTitle} /><Choice label="Style" value={look} options={[...COVER_LOOKS]} onChange={setLook} /><Choice label="Where" value={place} options={['Top', 'Middle', 'Bottom']} onChange={setPlace} /><p className="hint">The dashed box is roughly what shows on your profile grid.</p></div></div>}
  </Sheet>;
}
/** Splits something she said or typed into separate ideas, and lets her pick which to keep. */
export function SplitIdeas({ fileIds = [], text = '', onDone }: { fileIds?: string[]; text?: string; onDone?: () => void }) {
  const [busy, setBusy] = useState(false), [got, setGot] = useState<{ title: string; note: string; pillar: any; mood: string; on: boolean }[] | null>(null);
  const run = async () => { setBusy(true); try { const all: any[] = []; for (const id of fileIds) all.push(...(await askAi('ideas', { id })).ideas); if (text) all.push(...(await askAi('ideas', { text })).ideas); setGot(all.map((x) => ({ ...x, on: true }))); } catch (e) { fail(e); } setBusy(false); };
  if (!got) return <button className="btn" disabled={busy} onClick={run}>{busy ? 'Sorting it out…' : 'Split into separate ideas'}</button>;
  return <div className="reply">{got.length ? <>{got.map((x, i) => <Switch key={i} label={x.title} hint={x.note} on={x.on} onChange={(on) => setGot(got.map((y, n) => (n === i ? { ...y, on } : y)))} />)}<div className="actions"><button className="btn small solid" disabled={!got.some((x) => x.on)} onClick={() => { const ks = got.filter((x) => x.on); ks.forEach(({ on: _, ...x }) => create('idea', x)); toast(`${ks.length} ${ks.length === 1 ? 'idea' : 'ideas'} saved`); setGot(null); onDone?.(); }}>Save these ideas</button><button className="btn small quiet" onClick={() => setGot(null)}>Never mind</button></div></> : <p>Nothing separate stood out in it.</p>}</div>;
}

