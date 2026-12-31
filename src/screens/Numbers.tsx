// Her numbers from a screenshot, for when Instagram isn't sending them. She checks every figure before it is saved.
import { useState } from 'react';
import { METRICS, type Metric } from '../../shared/constants';
import { METRIC_NAMES, type Post } from '../../shared/results';
import { askAi, del, type FileRow } from '../api';
import { create, save, today, when } from '../store';
import { Field, Select, Sheet, src, toast, Upload } from '../ui';
import { Hint, Pair } from '../parts';

interface Read { title: string; posted: string; metrics: Partial<Record<Metric, string>> }
const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The post the screenshot is most likely about, or none. She can always change it. */
const guess = (posts: Post[], r: Read) => { const t = words(r.title).slice(0, 24); return (t.length > 5 && posts.find((p) => words(p.title).startsWith(t) || t.startsWith(words(p.title)) && words(p.title).length > 5)?.key) || ''; };

export function ReadNumbers({ posts, onClose, onSaved }: { posts: Post[]; onClose: () => void; onSaved: () => void }) {
  const [file, setFile] = useState<FileRow | null>(null), [got, setGot] = useState<Read | null>(null), [error, setError] = useState(''), [to, setTo] = useState('');
  const real = posts.filter((p) => !p.sample).slice(0, 60);
  const tidy = (f: FileRow | null) => { if (f) void del(`/api/files/${f.id}`).catch(() => {}); };
  const read = async (f: FileRow) => {
    tidy(file); setFile(f); setGot(null); setError('');
    try { const r = await askAi<Read>('numbers', { id: f.id }); setGot(r); setTo(guess(real, r)); } catch (e) { setError((e as Error).message); }
  };
  const close = () => { tidy(file); onClose(); };
  const store = () => {
    const p = real.find((x) => x.key === to), projectId = p ? p.projectId : create('project', { title: got!.title || 'Untitled post', stage: 'Published', publishedOn: got!.posted || today() });
    save('metric', `metric-${projectId || p!.igMediaId}`, { projectId, date: today(), ...Object.fromEntries(Object.entries(got!.metrics).filter(([, v]) => v?.trim())) });
    tidy(file); toast('Numbers saved'); onSaved();
  };
  const set = (m: Metric, v: string) => setGot({ ...got!, metrics: { ...got!.metrics, [m]: v } });
  return (
    <Sheet cancel label="Numbers from a screenshot" onClose={close} foot={got && <button className="btn solid" disabled={!Object.values(got.metrics).some((v) => v?.trim())} onClick={store}>Save these numbers</button>}>
      {!got && <><p className="lead">In Instagram, open a post, tap View insights and take a screenshot. Add it here and the figures are filled in for you to check.</p><Hint>The picture goes to Google’s Gemini to be read, and is deleted from here afterwards.</Hint></>}
      {file && <img className="shot" src={src(file)} alt="Your screenshot" onError={(e) => { e.currentTarget.hidden = true; }} />}
      {error && <p className="error" role="alert">{error}</p>}
      {file && !got && !error ? <p role="status">Reading the numbers…</p> : <Upload accept="image/*" multiple={false} solid={!got} label={file ? 'Use another screenshot' : 'Choose a screenshot'} onDone={(f) => void read(f)} />}
      {got && <><h2 className="check">Check these</h2><div className="numbers">{METRICS.map((m) => <Field key={m} label={METRIC_NAMES[m]} inputMode="numeric" value={got.metrics[m] ?? ''} onChange={(v) => set(m, v)} />)}</div>
        <Select label="Which post is this?" value={to} onChange={setTo} options={[['', 'A post that isn’t here yet'], ...real.map((p): [string, string] => [p.key, `${p.title.slice(0, 60)}${p.date ? `, ${when(p.date)}` : ''}`])]} />
        {!to && <Pair><Field label="What was it?" value={got.title} onChange={(title) => setGot({ ...got, title })} /><Field label="Posted on" type="date" value={got.posted} onChange={(posted) => setGot({ ...got, posted })} /></Pair>}
        <Hint>Empty boxes are left out. If Instagram sends newer numbers later, those take over.</Hint></>}
    </Sheet>
  );
}
