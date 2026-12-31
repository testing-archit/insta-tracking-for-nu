import { useState } from 'react';
import { RIGHTS, SONG_STAGES } from '../../shared/constants';
import { Head, useApp } from '../App';
import { mb, useFiles, useGet } from '../api';
import { PITCHES, setSound, startTanpura } from '../audio';
import { clearSamples, create, getPrefs, remove, save, useAll, useItem, type Song } from '../store';
import { Checks, Choice, Field, Prompter, Recorder, Sample, Select, Sheet, Tabs, Thumb, toast, undoable, Upload } from '../ui';
import { short } from '../../shared/edit';
import { Practice } from './Practice';
import { TakePage } from './Take';
import { Compare, Originals, Range, Requests, SetlistPage, Setlists } from './Voice';
import { NOTES } from '../pitch';
import { safeUrl } from './Content';
import { SongPermissions, stagePage } from '../areas/stage';

const tabs = (at: string) => <Tabs base="music" at={at} items={[['songs', 'Songs'], ['recordings', 'Recordings'], ['practice', 'Practice'], ['originals', 'Your songs'], ['setlists', 'Setlists'], ['gigs', 'Gigs'], ['releases', 'Releases'], ['range', 'Range'], ['requests', 'Requests']]} />;
export function Music({ route }: { route: string[] }) {
  if (route[1] === 'take') return <TakePage id={route[2]} />;
  if (route[1] === 'recordings') return <Recordings />;
  if (route[1] === 'practice') return <Practice tabs={tabs('practice')} />;
  if (route[1] === 'compare') return <Compare a={route[2]} b={route[3]} />;
  if (route[1] === 'setlist') return <SetlistPage id={route[2]} />;
  const mine = stagePage(route, tabs); if (mine) return mine;
  const Page = { originals: Originals, setlists: Setlists, range: Range, requests: Requests }[route[1]];
  return Page ? <Page tabs={tabs(route[1])} /> : <Songs />;
}
function Songs() {
  const { edit, make } = useApp(), songs = useAll('song'), [stage, setStage] = useState('All'), [pick, setPick] = useState('');
  const shown = songs.filter((s) => stage === 'All' || s.stage === stage).sort((a, b) => a.title.localeCompare(b.title)), picked = songs.find((s) => s.id === pick);
  const choose = () => { const known = songs.filter((s) => s.stage !== 'Want to learn'), from = (known.length ? known : songs).filter((s) => s.id !== pick || songs.length === 1); if (from.length) setPick(from[Math.floor(Math.random() * from.length)].id); };
  return (
    <>
      <Head action={<button className="btn solid" onClick={() => make('song')}>New song</button>}>Songs, credits and permissions.</Head>{tabs('songs')}
      {songs.length > 0 && <div className="pick">{picked ? <><p>Sing this one</p><button className="picked" onClick={() => edit('song', picked.id)}>{picked.title || 'Untitled song'}</button></> : <p>Can’t decide what to sing?</p>}<button className="btn" onClick={choose}>{picked ? 'Pick another' : 'Pick a song for me'}</button></div>}
      <div className="filters" role="group" aria-label="Show">{['All', ...SONG_STAGES].map((s) => <button key={s} aria-pressed={stage === s} onClick={() => setStage(s)}>{s}</button>)}</div>
      {shown.length ? <ul className="rows">{shown.map((s) => <li key={s.id}><button className="row" onClick={() => edit('song', s.id)}><span><strong>{s.title || 'Untitled song'}{s.sample && <Sample />}</strong><small>{[s.artist, s.mood].filter(Boolean).join(', ') || s.stage}</small></span><em>{s.sa && `Sa is ${s.sa}`}<small>{s.rights === 'Allowed' ? 'Permission noted' : s.rights === 'Not checked' ? 'Rights not checked' : s.rights}</small></em></button></li>)}</ul> : <p className="empty">{songs.length ? 'No songs match. Try another filter.' : 'Add the first song. The one you always end up humming is a good start.'}</p>}
    </>
  );
}
export function SongSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { go, edit } = useApp(), s = useItem('song', id), takes = useAll('take').filter((t) => t.songId === id), projects = useAll('project').filter((p) => p.songId === id), [prompt, setPrompt] = useState(false);
  if (!s) return null;
  const set = (p: Partial<Song>) => save('song', id, p);
  return (
    <Sheet label="Song" onClose={onClose} foot={<button className="btn quiet" onClick={() => { remove(id); undoable(id, 'Song deleted'); onClose(); }}>Delete song</button>}>
      <Field label="Song" value={s.title} onChange={(title) => set({ title })} autoFocus={!s.title} />
      <div className="pair"><Field label="Original artist" value={s.artist} onChange={(artist) => set({ artist })} /><Field label="Composer and lyricist" value={s.writers} onChange={(writers) => set({ writers })} /></div>
      <Choice label="How well do you know it?" value={s.stage} options={[...SONG_STAGES]} onChange={(v) => set({ stage: v as Song['stage'] })} />
      <div className="pair"><Select label="Your Sa for this song" value={s.sa} onChange={(sa) => set({ sa })} options={[['', 'Not set'], ...PITCHES.map((p): [string, string] => [p, p])]} /><Field label="Mood" value={s.mood} onChange={(mood) => set({ mood })} placeholder="Rainy, heartbreak" /></div>
      <div className="pair"><Select label="Lowest note" value={s.low} onChange={(low) => set({ low })} options={[['', 'Not set'], ...NOTES.map((n): [string, string] => [n, n])]} /><Select label="Highest note" value={s.high} onChange={(high) => set({ high })} options={[['', 'Not set'], ...NOTES.map((n): [string, string] => [n, n])]} /></div>
      <div className="actions"><button className="btn solid" onClick={() => { if (s.sa) setSound({ sa: s.sa }); startTanpura(s.sa || undefined); onClose(); go('music/practice'); }}>Practise with tanpura</button><button className="btn" onClick={() => { const pid = create('project', { title: `${s.title} cover`, songId: id, pillar: 'Music', stage: 'Planning', sample: s.sample, checklist: s.checklist.map((c) => ({ ...c })) }); onClose(); edit('project', pid); }}>Start a cover project</button></div>
      {(takes.length > 0 || projects.length > 0) && <ul className="rows">{takes.map((t) => <li key={t.id}><a className="row" href={`#/music/take/${t.fileId}`}><span><strong>{t.title || 'Recording'}</strong><small>{t.best ? 'Best take' : 'Take'}</small></span></a></li>)}{projects.map((p) => <li key={p.id}><button className="row" onClick={() => edit('project', p.id)}><span><strong>{p.title}</strong><small>Project, {p.stage.toLowerCase()}</small></span></button></li>)}</ul>}
      <Field label="Recording notes" value={s.notes} onChange={(notes) => set({ notes })} rows={2} placeholder="Where to breathe, the tricky line" />
      <h3>Rights and permission</h3>
      <Choice hideLabel label="Permission" value={s.rights} options={[...RIGHTS]} onChange={(v) => set({ rights: v as Song['rights'] })} />
      <Field label="Permission notes" value={s.rightsNotes} onChange={(rightsNotes) => set({ rightsNotes })} rows={2} placeholder="Who you asked, what they said, licence for the backing track" hint="This is your own record. The app can’t tell you whether you have the rights." />
      <SongPermissions songId={id} />
      <Checks label="Before publishing" items={s.checklist} onChange={(checklist) => set({ checklist })} add="Add a step" />
      <Field label="Lyrics, for your eyes" value={s.lyrics} onChange={(lyrics) => set({ lyrics })} rows={4} hint="Kept private and never sent to AI." aside={s.lyrics && <button className="btn small" onClick={() => setPrompt(true)}>Open prompter</button>} />
      <Field label="Link to listen" type="url" value={s.url} onChange={(url) => set({ url })} aside={safeUrl(s.url) && <a className="btn small" href={safeUrl(s.url)} target="_blank" rel="noreferrer">Open</a>} />
      {prompt && <Prompter title={s.title} text={s.lyrics} onClose={() => setPrompt(false)} />}
    </Sheet>
  );
}
function Recordings() {
  const { data, error, reload } = useFiles(), takes = new Map(useAll('take').map((t) => [t.fileId, t])), [q, setQ] = useState('');
  const found = useGet<{ fileId: string; name: string; start: number; text: string }[]>(q.trim().length > 1 ? `/api/transcripts?q=${encodeURIComponent(q.trim())}` : null);
  const list = data?.files.filter((f) => f.type === 'audio' || f.type === 'video') ?? [];
  return (
    <>
      <Head>Every take, transcribed and searchable.</Head>{tabs('recordings')}
      <div className="actions"><Upload solid accept="video/*,audio/*" label="Upload a recording" onDone={(f) => { if (getPrefs().samples === 'on') clearSamples(); save('take', `take-${f.id}`, { fileId: f.id, title: f.name.replace(/\.\w+$/, ''), owned: true }); toast('Uploaded. It will be written out shortly.'); void reload(); }} /><Recorder label="Record now" onDone={(f) => { if (getPrefs().samples === 'on') clearSamples(); save('take', `take-${f.id}`, { fileId: f.id, title: f.name.replace(/\.\w+$/, ''), owned: true }); void reload(); }} />{list.length > 1 && <a className="btn" href="#/music/compare">Compare two takes</a>}</div>
      <p className="hint">Upload only what you recorded or are allowed to use.{data && data.used > 0 && ` ${mb(data.used)} of ${mb(data.max)} used.`}</p>
      {error && <p className="error">{error}</p>}
      {list.length > 0 && <Field label="Find something you said" type="search" value={q} onChange={setQ} />}
      {q.trim().length > 1 && found.data && <ul className="rows">{found.data.map((r, n) => <li key={n}><a className="row" href={`#/music/take/${r.fileId}/${r.start}`}><span><strong>{r.text}</strong><small>{r.name}</small></span><em>{short(r.start)}</em></a></li>)}{!found.data.length && <li><p className="empty">Nobody said that in your recordings.</p></li>}</ul>}
      {list.length ? <ul className="grid big">{list.map((f) => { const t = takes.get(f.id); return <li key={f.id}><a href={`#/music/take/${f.id}`}><Thumb f={f} /><strong>{t?.title || f.name}</strong><small>{f.status === 'uploading' ? 'Upload not finished' : f.status === 'processing' ? 'Preparing' : f.status === 'broken' ? f.error : `${short(f.info.duration).split('.')[0]}${t?.best ? ', best take' : ''}${['queued', 'running'].includes(f.transcript?.status ?? '') ? ', writing it out' : ''}`}</small></a></li>; })}</ul> : data && <p className="empty">No recordings yet. Upload a take from your phone and it gets a waveform, subtitles and suggested cuts.</p>}
    </>
  );
}
