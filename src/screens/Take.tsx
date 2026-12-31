import { useEffect, useRef, useState } from 'react';
import type { Cue, Cut } from '../../shared/constants';
import { cutsFromSilence, kept, short } from '../../shared/edit';
import { useApp } from '../App';
import { TakeCheck } from './Voice';
import { LoopSlow, WithTrack } from '../areas/singing-track';
import { askAi, post, useGet, type FileRow } from '../api';
import { flush, getItem, newId, save, useAll, useItem, type Take } from '../store';
import { ink, useDark } from '../areas/everyday-look';
import { useTrackControls } from '../areas/everyday-media';
import { ShareFile } from '../areas/everyday-share';
import { Field, deleteFile, Select, src, Switch, Title, toast } from '../ui';

function Wave({ f, cuts, marks, cues, time, onSeek }: { f: FileRow; cuts: Cut[]; marks: number[]; cues: Cue[]; time: number; onSeek: (t: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), d = f.info.duration || 1, dark = useDark();
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!, draw = () => {
      const w = c.clientWidth, h = c.clientHeight, r = devicePixelRatio || 1, peaks = f.info.peaks ?? [];
      c.width = w * r; c.height = h * r; g.scale(r, r);
      const grey = ink('bar-grey'), bold = ink('mist-ink'), off = (t: number) => cuts.some((x) => !x.keep && t >= x.start && t < x.end), n = Math.floor(w / 4);
      for (let i = 0; i < n; i++) { const t = (i / n) * d, v = peaks.length ? Math.max(...peaks.slice(Math.floor((i / n) * peaks.length), Math.floor(((i + 1) / n) * peaks.length) + 1)) : 8, bar = Math.max(2, (v / 100) * (h - 26)); g.fillStyle = off(t) ? grey : bold; g.fillRect(i * 4, (h - 12 - bar) / 2, 2.6, bar); }
      g.fillStyle = ink('c4'); for (const q of cues) g.fillRect((q.start / d) * w, h - 7, Math.max(2, ((q.end - q.start) / d) * w - 1), 4);
      g.fillStyle = ink('c1'); for (const m of marks) { g.beginPath(); g.arc((m / d) * w, 6, 5, 0, 7); g.fill(); }
    };
    draw(); const o = new ResizeObserver(draw); o.observe(c); return () => o.disconnect();
  }, [f, cuts, marks.join(), cues, dark]);
  return <div className="wave"><canvas ref={ref} aria-hidden="true" /><i style={{ left: `${(time / d) * 100}%` }} /><input type="range" min={0} max={d} step={0.05} value={time} aria-label="Position" aria-valuetext={short(time)} onChange={(e) => onSeek(+e.target.value)} /></div>;
}
export function TakePage({ id }: { id: string }) {
  const { go } = useApp(), busyJob = (d: FileRow) => (d.status === 'processing' || ['queued', 'running'].includes(d.transcript?.status ?? '')) && 1500;
  const file = useGet<FileRow>(`/api/files/${id}`, busyJob), jobs = useGet<{ id: string; type: string; status: string; progress: number; error: string; result: any }[]>(`/api/files/${id}/jobs`, (j) => j.some((x) => x.type === 'render' && ['queued', 'running'].includes(x.status)) && 1000);
  const saved = useItem('take', `take-${id}`), songs = useAll('song'), projects = useAll('project'), media = useRef<HTMLVideoElement>(null), [time, setTime] = useState(0), [cutView, setCutView] = useState(false), [note, setNote] = useState(''), [tab, setTab] = useState<'cuts' | 'subtitles' | 'notes'>('cuts'), [shape, setShape] = useState('as shot'), [burn, setBurn] = useState(false), [opens, setOpens] = useState<{ start: number; end: number; text: string; why: string }[] | null>(null), [busy, setBusy] = useState(''), [asked, setAsked] = useState(false), [clips, setClips] = useState<{ title: string; why: string; start: number; end: number; text: string }[] | null>(null), [look, setLook] = useState('Plain'), [place, setPlace] = useState('Bottom');
  const f = file.data, t: Pick<Take, 'title' | 'songId' | 'projectId' | 'notes' | 'best' | 'marks' | 'cues' | 'cuts'> = saved ?? { title: '', songId: '', projectId: '', notes: '', best: false, marks: [], cues: [], cuts: [] };
  const set = (p: Partial<Take>) => save('take', `take-${id}`, { fileId: id, ...(saved ? {} : { title: f?.name.replace(/\.\w+$/, '') ?? '' }), ...p });
  const cuts = t.cuts, heard = f?.transcript?.result;
  const seek = (x: number) => { if (media.current) media.current.currentTime = x; setTime(x); };
  useTrackControls(media, t.title || f?.name.replace(/\.\w+$/, '') || 'Recording', f?.status === 'ready');
  useEffect(() => { const at = Number(location.hash.split('/')[4]); if (f && at) setTimeout(() => seek(at), 300); }, [!!f]);
  useEffect(() => {
    let raf = 0;
    const loop = () => { raf = requestAnimationFrame(loop); const m = media.current; if (!m || m.paused) return; const gap = cutView && cuts.find((c) => !c.keep && m.currentTime >= c.start - 0.02 && m.currentTime < c.end - 0.05); if (gap) { if (gap.end >= (f?.info.duration ?? 0) - 0.1) m.pause(); else m.currentTime = gap.end; } setTime(m.currentTime); };
    loop(); return () => cancelAnimationFrame(raf);
  }, [cutView, cuts, f]);
  if (!f) return <div className="page"><p className={file.error ? 'error' : 'empty'}>{file.error || 'Opening…'}</p><a className="back" href="#/music/recordings">All recordings</a></div>;
  if (f.status !== 'ready') return <div className="page"><p><a className="back" href="#/music/recordings">All recordings</a></p><h1 className="plain">{f.name}</h1><p className="lead">{f.status === 'broken' ? f.error : f.status === 'uploading' ? 'This upload didn’t finish. Delete it and upload again.' : 'Getting it ready. This can take a minute for long videos.'}</p>{f.status !== 'processing' && <button className="btn" onClick={async () => { if (await deleteFile(f)) go('music/recordings'); }}>Delete it</button>}</div>;
  const d = f.info.duration, whole = (): Cut[] => (cuts.length ? cuts : [{ id: newId(), start: 0, end: d, label: '', keep: true }]);
  const split = () => { const at = +time.toFixed(2); set({ cuts: whole().flatMap((c) => (at > c.start + 0.1 && at < c.end - 0.1 ? [{ ...c, end: at }, { ...c, id: newId(), start: at, label: '' }] : [c])) }); };
  const pauses = () => { const s = [...(f.info.silences ?? []), ...(heard?.fillers ?? []).map((x) => ({ start: x.start - 0.15, end: x.end + 0.15 }))].sort((a, b) => a.start - b.start).reduce<{ start: number; end: number }[]>((o, x) => { const l = o.at(-1); if (l && x.start <= l.end) l.end = Math.max(l.end, x.end); else o.push({ ...x }); return o; }, []); const next = cutsFromSilence(s, d).map((c) => ({ ...c, id: newId() })); if (next.length < 2) { toast('No long pauses found.'); return; } set({ cuts: next }); const n = next.filter((c) => !c.keep).length; toast(`${n} ${n === 1 ? 'pause' : 'pauses'} marked. Bring back any you want.`); };
  const putCut = (cid: string, p: Partial<Cut>) => set({ cuts: cuts.map((c) => (c.id === cid ? { ...c, ...p } : c)) }), putCue = (n: number, p: Partial<Cue>) => set({ cues: t.cues.map((c, i) => (i === n ? { ...c, ...p } : c)) });
  const run = async (name: string, fn: () => Promise<unknown>) => { setBusy(name); try { await flush(); await fn(); } catch (e) { toast((e as Error).message); } setBusy(''); };
  const renders = jobs.data?.filter((j) => j.type === 'render') ?? [], length = cuts.length ? kept(cuts).reduce((n, c) => n + c.end - c.start, 0) : d;
  const attach = (fileId: string, label: string) => { const p = getItem('project', t.projectId); if (!p) return; save('project', p.id, { fileIds: [...new Set([...p.fileIds, fileId])], ...(p.format === 'Carousel' ? {} : { finalIds: [fileId] }) }); toast(`${label} added to ${p.title || 'the project'}`); };
  return (
    <div className="take">
      <p><a className="back" href="#/music/recordings">All recordings</a></p>
      <Title value={t.title || f.name.replace(/\.\w+$/, '')} onChange={(title) => set({ title })} label="Name of this take" />
      <div className="cols even"><div className="player">
      <video ref={media} src={src(f)} controls playsInline preload="metadata" className={f.type === 'audio' ? 'sound' : ''} onSeeked={(e) => setTime(e.currentTarget.currentTime)} />
      <Wave f={f} cuts={cuts} marks={t.marks.map((m) => m.t)} cues={t.cues} time={time} onSeek={seek} />
      <div className="actions"><button className="btn solid" onClick={() => { const m = media.current!; if (m.paused) void m.play(); else m.pause(); }}>Play or pause</button><span className="clock">{short(time)} of {short(length)}{cuts.length > 0 && ' after cuts'}</span>{cuts.length > 0 && <label className="agree"><input type="checkbox" checked={cutView} onChange={(e) => setCutView(e.target.checked)} /><span>Skip what’s cut</span></label>}</div>
      <LoopSlow media={media} time={time} length={d} cues={t.cues} loops={saved?.loops ?? []} onChange={(loops) => set({ loops })} />
      </div><div>
      <div className="tabs" role="tablist">{(['cuts', 'subtitles', 'notes'] as const).map((x) => <button key={x} role="tab" aria-selected={tab === x} onClick={() => setTab(x)}>{{ cuts: 'Cuts', subtitles: 'Subtitles', notes: 'Take notes' }[x]}</button>)}</div>
      {tab === 'cuts' && <section>
        <div className="actions"><button className="btn" onClick={pauses}>Find pauses and ums</button><button className="btn" onClick={split}>Split here</button>{t.cues.length > 1 && <button className="btn" disabled={busy === 'open'} onClick={() => run('open', async () => setOpens((await askAi('openings', { id: `take-${id}` })).openings))}>{busy === 'open' ? 'Listening…' : 'Find other openings'}</button>}{d > 40 && (t.cues.length > 3 || (heard?.cues.length ?? 0) > 3) && <button className="btn" disabled={busy === 'clips'} onClick={() => run('clips', async () => { if (!saved) { set({}); await flush(); } setClips((await askAi('clips', { id: `take-${id}` })).clips); })}>{busy === 'clips' ? 'Watching…' : 'Find clips'}</button>}{cuts.length > 0 && <button className="btn quiet" onClick={() => { const old = cuts; set({ cuts: [] }); toast('Cuts cleared', () => set({ cuts: old })); }}>Clear cuts</button>}</div>
        {opens && <ul className="concepts">{opens.map((o) => <li key={o.start}><p>“{o.text}”</p><p>{o.why}</p><div className="actions"><button className="btn small" onClick={() => { seek(o.start); void media.current?.play(); }}>Play from {short(o.start)}</button><button className="btn small solid" onClick={() => { set({ cuts: [{ id: newId(), start: o.start, end: o.end, label: 'Opening', keep: true }, ...whole()] }); setOpens(null); toast('Added to the front'); }}>Put it first</button></div></li>)}{!opens.length && <li>No other opening stood out.</li>}</ul>}
        {clips && <ul className="concepts" aria-label="Clips">{clips.map((c) => <li key={c.start}><h3>{c.title}</h3><p>{c.why}</p><p>{short(c.start)} to {short(c.end)}, {Math.round(c.end - c.start)} seconds</p><div className="actions"><button className="btn small" onClick={() => { seek(c.start); void media.current?.play(); }}>Play it</button><button className="btn small solid" onClick={() => { const old = cuts; set({ cuts: [{ id: newId(), start: +c.start.toFixed(2), end: +c.end.toFixed(2), label: c.title, keep: true }] }); setClips(null); seek(c.start); toast('Cut down to this clip', () => set({ cuts: old })); }}>Cut to this</button></div></li>)}{!clips.length && <li>Nothing stood on its own.</li>}</ul>}
        {cuts.length ? <ol className="cuts">{cuts.map((c) => <li key={c.id} className={c.keep ? '' : 'gone'}><button className="btn small quiet" onClick={() => seek(c.start)}>{short(c.start)} to {short(c.end)}</button><input value={c.label} placeholder={c.keep ? 'Name this part' : 'Cut'} aria-label="Name of this part" onChange={(e) => putCut(c.id, { label: e.target.value })} /><button className="btn small" onClick={() => putCut(c.id, { keep: !c.keep })}>{c.keep ? 'Cut' : 'Bring back'}</button><details><summary>Trim</summary><div className="actions"><button className="btn small" disabled={time >= c.end - 0.1} onClick={() => putCut(c.id, { start: +time.toFixed(2) })}>Start here</button><button className="btn small" disabled={time <= c.start + 0.1} onClick={() => putCut(c.id, { end: +time.toFixed(2) })}>End here</button></div></details></li>)}</ol> : <p className="empty">Find the pauses for a quick first cut, or split at the playhead.</p>}
      </section>}
      {tab === 'subtitles' && <section>
        <div className="actions">
          {heard && !t.cues.length && <button className="btn solid" onClick={() => set({ cues: heard.cues })}>Use what was heard</button>}
          {f.info.acodec && (!heard || t.cues.length > 0) && <button className="btn" disabled={!!file.data && !!busyJob(f)} onClick={() => run('hear', async () => { await post(`/api/files/${id}/transcribe`); await file.reload(); })}>{busyJob(f) ? 'Writing it out…' : heard ? 'Listen again' : 'Write it out'}</button>}
          {t.cues.length > 0 && heard && <button className="btn" onClick={() => { const old = t.cues; set({ cues: heard.cues }); toast('Replaced with what was heard', () => set({ cues: old })); }}>Start over from the recording</button>}
          {t.cues.some((c) => /[\u0900-\u097f]/.test(c.text)) && <button className="btn" disabled={busy === 'roman'} onClick={() => run('roman', async () => { const old = getItem('take', `take-${id}`)!.cues, r = await askAi<{ lines: string[] }>('roman', { id: `take-${id}` }); set({ cues: old.map((c, i) => ({ ...c, text: r.lines[i] })) }); toast('Spelled in English letters', () => set({ cues: old })); })}>{busy === 'roman' ? 'Spelling…' : 'Spell Hindi in English letters'}</button>}
          <button className="btn" onClick={() => set({ cues: [...t.cues, { start: +time.toFixed(2), end: +Math.min(d, time + 2).toFixed(2), text: '' }].sort((a, b) => a.start - b.start) })}>Add one here</button>
        </div>
        {f.transcript?.status === 'failed' && <p className="error">{f.transcript.error}</p>}
        {heard && !t.cues.length && <blockquote>{heard.text || 'No words were heard.'}</blockquote>}
        {t.cues.length > 0 && <ol className="cues">{t.cues.map((c, n) => <li key={n} className={time >= c.start && time < c.end ? 'on' : ''}><button className="btn small quiet" onClick={() => seek(c.start)}>{short(c.start)}</button><input value={c.text} aria-label={`Subtitle at ${short(c.start)}`} onChange={(e) => putCue(n, { text: e.target.value })} /><button className="btn small quiet" aria-label="Start here" title="Start at the playhead" disabled={time >= c.end - 0.05} onClick={() => putCue(n, { start: +time.toFixed(2) })}>In</button><button className="btn small quiet" aria-label="End here" title="End at the playhead" disabled={time <= c.start + 0.05} onClick={() => putCue(n, { end: +time.toFixed(2) })}>Out</button><button className="btn small quiet" aria-label={`Delete subtitle: ${c.text}`} onClick={() => set({ cues: t.cues.filter((_, i) => i !== n) })}>Delete</button></li>)}</ol>}
      </section>}
      {tab === 'notes' && <section>
        <form className="inline" onSubmit={(e) => { e.preventDefault(); if (note.trim()) { set({ marks: [...t.marks, { id: newId(), t: +time.toFixed(2), text: note.trim() }].sort((a, b) => a.t - b.t) }); setNote(''); } }}><input value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note at this moment" placeholder={`Note at ${short(time)}`} /><button className="btn">Add</button></form>
        <ul className="cues">{t.marks.map((m) => <li key={m.id}><button className="btn small quiet" onClick={() => seek(m.t)}>{short(m.t)}</button><span>{m.text}</span><button className="btn small quiet" aria-label={`Delete note: ${m.text}`} onClick={() => set({ marks: t.marks.filter((x) => x.id !== m.id) })}>Delete</button></li>)}</ul>
        <Field label="About this take" rows={3} value={t.notes} onChange={(notes) => set({ notes })} />
        <Switch label="This is the best take" on={t.best} onChange={(best) => set({ best })} />
        <div className="pair"><Select label="Song" value={t.songId} onChange={(songId) => set({ songId })} options={[['', 'None'], ...songs.map((s): [string, string] => [s.id, s.title || 'Untitled'])]} /><Select label="Project" value={t.projectId} onChange={(projectId) => { set({ projectId }); const p = getItem('project', projectId); if (p && !p.fileIds.includes(id)) save('project', projectId, { fileIds: [...p.fileIds, id] }); }} options={[['', 'None'], ...projects.map((p): [string, string] => [p.id, p.title || 'Untitled'])]} /></div>
      </section>}
      {f.info.acodec && d < 900 && <TakeCheck url={src(f)} songId={t.songId} fileId={id} />}{saved?.backingId && <WithTrack voiceId={id} trackId={saved.backingId} semis={saved.backingKey} />}
      <section><h2>Finish</h2>
        <div className="pair">{f.info.vcodec && <Select label="Shape" value={shape} onChange={setShape} options={[['as shot', 'As shot'], ['vertical', 'Vertical 9:16, cropped']]} />}{f.info.vcodec && t.cues.length > 0 && <Switch label="Burn in subtitles" on={burn} onChange={setBurn} />}</div>
        {burn && <div className="pair"><Select label="Subtitle look" value={look} onChange={setLook} options={['Plain', 'Boxed', 'Yellow', 'Dark on light', 'One word at a time'].map((x) => [x, x])} /><Select label="Where" value={place} onChange={setPlace} options={[['Bottom', 'Near the bottom'], ['Middle', 'Middle of the screen']]} /></div>}
        <button className="btn solid" disabled={busy === 'render' || renders.some((r) => ['queued', 'running'].includes(r.status))} onClick={() => run('render', async () => { await post(`/api/files/${id}/render`, { shape, subtitles: burn, look, place }); await jobs.reload(); })}>Make the finished {f.info.vcodec ? 'video' : 'audio'}</button>
        <ul className="rows">{renders.map((r) => <li key={r.id} className="render">{r.status === 'done' ? <><strong>Finished {f.info.vcodec ? 'video' : 'audio'}</strong><div className="actions"><a className="btn small" href={`#/music/take/${r.result.fileId}`}>Watch</a><a className="btn small" href={`/api/files/${r.result.fileId}/original?download`}>Download</a><ShareFile f={{ id: r.result.fileId, name: `${t.title || f.name.replace(/\.\w+$/, '')}.${f.info.vcodec ? 'mp4' : 'm4a'}` }} />{t.projectId && <button className="btn small solid" onClick={() => attach(r.result.fileId, 'Finished video')}>Post this in its project</button>}</div></> : r.status === 'failed' ? <p className="error">Couldn’t finish it: {r.error}</p> : <><strong>Making it, {Math.round(r.progress * 100)}%</strong><progress value={r.progress} /></>}</li>)}</ul>
        <h3>For your editing app</h3><p className="hint">The edit list opens in DaVinci Resolve and Premiere next to the original file.</p>
        <div className="actions">{t.cues.length > 0 && <><a className="btn small" onClick={() => void flush()} href={`/api/files/${id}/export/srt`}>Subtitles (SRT)</a><a className="btn small" href={`/api/files/${id}/export/vtt`}>Subtitles (VTT)</a></>}{t.cues.length > 0 && cuts.length > 0 && <a className="btn small" href={`/api/files/${id}/export/cut.srt`}>Subtitles for the cut (SRT)</a>}{cuts.length > 0 && <a className="btn small" href={`/api/files/${id}/export/edl`}>Edit list (EDL)</a>}{(cuts.length > 0 || t.marks.length > 0) && <a className="btn small" href={`/api/files/${id}/export/csv`}>Cuts and notes (CSV)</a>}<a className="btn small" href={`/api/files/${id}/original?download`}>Original file</a><ShareFile f={f} /></div>
      </section>
      </div></div>
      <p className="end">{asked ? <><span>Delete the recording for good? This can’t be undone. </span><button className="btn" onClick={async () => { if (await deleteFile(f)) { save('take', `take-${id}`, { deleted: true }); go('music/recordings'); } }}>Yes, delete it</button> <button className="btn quiet" onClick={() => setAsked(false)}>Keep it</button></> : <button className="btn quiet" onClick={() => setAsked(true)}>Delete recording</button>}</p>
    </div>
  );
}
