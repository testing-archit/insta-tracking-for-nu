// Music tools: her own songs, setlists, vocal range, requests, and checking or comparing takes.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { RequestRanks } from '../areas/fans';
import { Head, useApp } from '../App';
import { useFiles, useGet } from '../api';
import { listen, PITCHES, stopListening, useSound } from '../audio';
import { analyse, inWords, midiFrom, midiOf, noteName, type Check } from '../pitch';
import { keepCheck } from '../areas/singing-track';
import { Order, Shelf } from '../shelf';
import { create, fromIso, newId, remove, save, today, useAll, useCan, useItem, when } from '../store';
import { Field, Files, Prompter, Select, src, Switch, toast, undoable } from '../ui';
import { Empty, Hint, Pair, SectionHead, count } from '../parts';

export function Originals({ tabs }: { tabs: ReactNode }) {
  const [prompt, setPrompt] = useState<{ title: string; text: string } | null>(null);
  return <><Shelf kind="original" label="Your song" add="New song" sub="Songs you’re writing. Private, and never sent to the AI." tabs={tabs} eg={['Untitled, in C', 'One line and a hummed tune']} empty="Nothing yet. Start with one line, or hum it into a recording and attach it here."
    line={(x) => ({ title: x.title || x.text.split('\n')[0] || 'Untitled', note: x.title ? x.text.split('\n')[0] : '', end: x.finished ? 'Finished' : 'Writing' })} foot={(x) => x.text && <button className="btn" onClick={() => setPrompt({ title: x.title, text: x.text })}>Open prompter</button>}>
    {(x, set) => <><Field label="Title" value={x.title} onChange={(title) => set({ title })} autoFocus={!x.title} /><Field label="Words" value={x.text} rows={12} onChange={(text) => set({ text })} hint={`${x.text.split('\n').filter((l) => l.trim()).length} lines`} /><Field label="Chords, tune and ideas" value={x.notes} rows={3} onChange={(notes) => set({ notes })} /><Files ids={x.fileIds} accept="audio/*,video/*" onChange={(fileIds) => set({ fileIds })} /><Switch label="Finished" on={x.finished} onChange={(finished) => set({ finished })} /></>}
  </Shelf>{prompt && <Prompter title={prompt.title} text={prompt.text} onClose={() => setPrompt(null)} />}</>;
}
const span = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${Math.round(m)} min`);
export function Setlists({ tabs }: { tabs: ReactNode }) {
  const songs = useAll('song'), { go } = useApp();
  return <Shelf kind="setlist" label="Setlist" add="New setlist" sub="Order, keys and timing for a gig." tabs={tabs} eg={['Open mic, 20 minutes', 'Four songs, slowest one second']} empty="No setlists yet. Make one for your next open mic." sort={(a, b) => (b.date || '9').localeCompare(a.date || '9')}
    line={(x) => ({ title: x.title || x.place || 'Untitled', note: `${count(x.items.length, 'song')}, ${span(x.items.reduce((n, i) => n + i.minutes, 0))}`, end: x.date && when(x.date) })} foot={(x) => x.items.length > 0 && <button className="btn solid" onClick={() => go(`music/setlist/${x.id}`)}>Open to print</button>}>
    {(x, set) => { const put = (id: string, p: object) => set({ items: x.items.map((i) => (i.id === id ? { ...i, ...p } : i)) });
      return <><Field label="Name" value={x.title} onChange={(title) => set({ title })} autoFocus={!x.title} /><Pair><Field label="Place" value={x.place} onChange={(place) => set({ place })} /><Field label="Date" type="date" value={x.date} onChange={(date) => set({ date })} /></Pair>
        <p className="lead">{span(x.items.reduce((n, i) => n + i.minutes, 0))} in all.</p>
        <ol className="stack">{x.items.map((i, n) => { const s = songs.find((y) => y.id === i.songId); return <li key={i.id}><h3>{n + 1}. {s?.title || i.title || 'Something else'}{s?.sa && <small> Sa is {s.sa}</small>}</h3>{!s && <Field label="What is it?" value={i.title} onChange={(title) => put(i.id, { title })} placeholder="Talking, a break, a guest" />}<Pair><Field label="Minutes" inputMode="numeric" value={String(i.minutes || '')} onChange={(v) => put(i.id, { minutes: Math.min(600, Number(v.replace(/[^\d.]/g, '')) || 0) })} /><Field label="Note" value={i.note} onChange={(note) => put(i.id, { note })} placeholder="Start softly, clap on the hook" /></Pair><Order items={x.items} at={n} name={s?.title || i.title || `item ${n + 1}`} onChange={(items) => set({ items })} /></li>; })}</ol>
        <Select label="Add to the setlist" value="" onChange={(v) => v && set({ items: [...x.items, { id: newId(), songId: v === 'other' ? '' : v, title: '', minutes: 4, note: '' }] })} options={[['', 'Choose a song'], ...songs.map((s): [string, string] => [s.id, `${s.title || 'Untitled'}${s.stage === 'Ready to sing' ? '' : ` (${s.stage.toLowerCase()})`}`]), ['other', 'Something else']]} /></>; }}
  </Shelf>;
}
export function SetlistPage({ id }: { id: string }) {
  const x = useItem('setlist', id), songs = useAll('song'); if (!x) return <Empty>This setlist was deleted.</Empty>;
  let at = 0;
  return <div className="page"><p className="noprint"><a className="back" href="#/music/setlists">All setlists</a></p><article className="invoice paper"><header><h1>{x.title || 'Setlist'}</h1><p>{x.place}{x.date && <><br />{fromIso(x.date).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</>}</p></header><table><thead><tr><th>Song</th><th>Sa</th><th>Starts at</th></tr></thead><tbody>{x.items.map((i, n) => { const s = songs.find((y) => y.id === i.songId), from = at; at += i.minutes; return <tr key={i.id}><td><b>{n + 1}. {s?.title || i.title || 'Something else'}</b>{i.note && <><br />{i.note}</>}</td><td>{s?.sa}</td><td>{Math.floor(from)} min</td></tr>; })}</tbody><tfoot><tr><th>Total</th><th /><th>{span(at)}</th></tr></tfoot></table></article><button className="btn solid noprint" onClick={() => print()}>Print or save as PDF</button></div>;
}
/** Moves a song so its middle sits in the middle of her range. */
export function keyFor(song: { low: string; high: string; sa: string }, r: { low: number; high: number }) {
  const lo = midiFrom(song.low), hi = midiFrom(song.high); if (!lo || !hi || hi <= lo) return null;
  const inLow = r.low + 2, inHigh = r.high - 2, ideal = Math.round((inLow + inHigh) / 2 - (lo + hi) / 2), fits = lo >= inLow && hi <= inHigh, room = inHigh - inLow - (hi - lo), shift = fits ? 0 : room >= 0 ? Math.max(inLow - lo, Math.min(inHigh - hi, 0)) || ideal : ideal, sa = song.sa ? PITCHES[(((PITCHES.indexOf(song.sa) + shift) % 12) + 12) % 12] : '';
  return { fits, tight: room < 0, shift, sa };
}
export function Range({ tabs }: { tabs: ReactNode }) {
  const s = useSound(), all = useAll('range').sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt), last = all[0], songs = useAll('song'), [low, setLow] = useState(0), [high, setHigh] = useState(0), hold = useRef<number[]>([]);
  useEffect(() => () => stopListening(), []);
  useEffect(() => { if (!s.heard) { hold.current = []; return; } const m = midiOf(s.heard.hz), h = hold.current; if (h.length && Math.abs(m - h[0]) > 0.6) hold.current = []; hold.current.push(m); if (hold.current.length >= 14) { const n = Math.round(hold.current.reduce((a, b) => a + b, 0) / hold.current.length); setLow((x) => (x ? Math.min(x, n) : n)); setHigh((x) => Math.max(x, n)); hold.current = []; } }, [s.heard]);
  const words = (sh: number) => `${count(Math.abs(sh), 'semitone')} ${sh > 0 ? 'higher' : 'lower'}`;
  return <><Head>Your lowest and highest comfortable notes, and keys that suit you.</Head>{tabs}
    <section><SectionHead title="Find your range"><button className="btn solid" onClick={() => { if (s.listening) stopListening(); else { setLow(0); setHigh(0); void listen(); } }}>{s.listening ? 'Stop listening' : 'Start'}</button></SectionHead>{s.micError && <p className="error" role="alert">{s.micError}</p>}
      {s.listening || low ? <><div className="range-now"><div><small>Lowest</small><b>{low ? noteName(low) : '…'}</b></div><div><small>Now</small><b>{s.heard ? noteName(midiOf(s.heard.hz)) : '…'}</b></div><div><small>Highest</small><b>{high ? noteName(high) : '…'}</b></div></div><Hint>Hold each note for about half a second. Go down step by step, then up. Stop where it stops feeling easy.</Hint>{low > 0 && high > low && <button className="btn" onClick={() => { stopListening(); create('range', { date: today(), low, high }); setLow(0); setHigh(0); toast('Range saved'); }}>Save this range</button>}</> : <p className="lead">Warm up first, then sing down to your lowest easy note and up to your highest. The sound stays on this device.</p>}</section>
    <div className="cols even"><section><h2>Over time</h2>{all.length ? <ul className="ranges">{all.slice(0, 12).map((r) => <li key={r.id}><small>{when(r.date)}</small><span><i style={{ left: `${((r.low - 40) / 50) * 100}%`, width: `${((r.high - r.low) / 50) * 100}%` }} /></span><b>{noteName(r.low)} to {noteName(r.high)}</b><button className="btn small quiet" aria-label={`Delete range from ${when(r.date)}`} onClick={() => { remove(r.id); undoable(r.id, 'Range deleted'); }}>Delete</button></li>)}</ul> : <Empty>Save a range every month or so to see it change.</Empty>}</section>
      <section><h2>Keys for your songs</h2>{!last ? <Empty>Save your range first.</Empty> : !songs.length ? <Empty>Add songs to get suggestions.</Empty> : <ul className="figures">{songs.map((x) => { const k = keyFor(x, last); return <li key={x.id}><span>{x.title || 'Untitled'}<small>{x.low && x.high ? `${x.low} to ${x.high} as you have it` : 'Set its lowest and highest note in the song'}</small></span><b className={k ? '' : 'none'}>{!k ? 'Not known' : k.fits ? 'Fits you now' : `${k.shift ? words(k.shift) : 'Stay here'}${k.sa && k.shift ? `, Sa ${k.sa}` : ''}`}{k?.tight && <small>Wider than your easy range</small>}</b></li>; })}</ul>}<Hint>Suggestions keep two semitones free at each end of your range.</Hint></section></div></>;
}
export function Requests({ tabs }: { tabs: ReactNode }) {
  const { data } = useGet<Parameters<typeof RequestRanks>[0]['comments']>(useCan('inbox') ? '/api/comments' : null), any = data?.some((c) => c.sort);
  return <><Head>Songs people asked for in your comments, by how many asked.</Head>{tabs}{data?.some((c) => c.sort === 'Song request') ? <RequestRanks comments={data} /> : <Empty>{data && !any ? <>Sort your comments first: <a href="#/instagram/comments">open comments</a> and press “Sort comments”.</> : 'No song requests found in your comments yet.'}</Empty>}</>;
}
const Result = ({ c }: { c: Check }) => <dl className="check">{inWords(c).map((x) => <div key={x.name}><dt>{x.name}</dt><dd>{x.value}<small>{x.note}</small></dd></div>)}</dl>;
export function TakeCheck({ url, songId, fileId = '' }: { url: string; songId: string; fileId?: string }) {
  const [c, setC] = useState<Check | null>(null), [n, setN] = useState(-1), [err, setErr] = useState(''), song = useItem('song', songId);
  const run = async () => { setErr(''); setN(0); try { const got = await analyse(url, setN); setC(got); if (fileId) keepCheck(fileId, got); } catch (e) { setErr((e as Error).message); } setN(-1); };
  return <section><SectionHead title="Pitch and timing">{!c && <button className="btn" disabled={n >= 0} onClick={run}>{n >= 0 ? `Listening, ${Math.round(n * 100)}%` : 'Check this take'}</button>}</SectionHead>{err && <p className="error" role="alert">{err}</p>}{c ? <><Result c={c} />{song && <button className="btn small" onClick={() => { save('song', song.id, { low: noteName(c.low), high: noteName(c.high) }); toast('Saved to the song'); }}>Use these notes for “{song.title || 'this song'}”</button>}<Hint>Measured on this device, against your own tuning. Meends and gamaks can count as out of tune even when they’re right.</Hint></> : !err && <Hint>Best on one voice without loud backing music.</Hint>}</section>;
}
export function Compare({ a, b }: { a?: string; b?: string }) {
  const { data } = useFiles(), takes = new Map(useAll('take').map((t) => [t.fileId, t])), { go } = useApp(), list = (data?.files ?? []).filter((f) => f.status === 'ready' && ['audio', 'video'].includes(f.type)), ids = [a, b].map((x, i) => list.find((f) => f.id === x)?.id ?? list[i]?.id ?? ''), refs = [useRef<HTMLVideoElement>(null), useRef<HTMLVideoElement>(null)], [got, setGot] = useState<Record<string, Check>>({}), [busy, setBusy] = useState(false), [now, setNow] = useState(-1);
  const name = (id: string) => takes.get(id)?.title || list.find((f) => f.id === id)?.name || '';
  const play = (i: number) => { const x = refs[i].current!, y = refs[1 - i].current!; if (!y.paused || now === 1 - i) x.currentTime = Math.min(y.currentTime, (x.duration || 1e9) - 0.1); y.pause(); void x.play(); setNow(i); };
  const check = async () => { setBusy(true); for (const id of ids) try { const c = await analyse(src(list.find((f) => f.id === id)!)); setGot((g) => ({ ...g, [id]: c })); keepCheck(id, c); } catch (e) { toast(`${name(id)}: ${(e as Error).message}`); } setBusy(false); };
  return <><Head title="Compare two takes">Listen to the same moment in both, then choose.</Head><p><a className="back" href="#/music/recordings">All recordings</a></p>
    {list.length < 2 ? <Empty>You need two recordings for this.</Empty> : <><div className="cols even compare">{ids.map((id, i) => { const f = list.find((x) => x.id === id), t = takes.get(id); return f && <section key={i}><Select label={i ? 'Second take' : 'First take'} value={id} onChange={(v) => go(`music/compare/${i ? ids[0] : v}/${i ? v : ids[1]}`)} options={list.map((x) => [x.id, name(x.id)])} /><video ref={refs[i]} src={src(f)} controls playsInline preload="metadata" className={f.type === 'audio' ? 'sound' : ''} onPlay={() => { refs[1 - i].current?.pause(); setNow(i); }} /><div className="actions"><button className="btn solid" onClick={() => play(i)}>{now === 1 - i ? 'Switch to this one' : 'Play this one'}</button><button className="btn" aria-pressed={!!t?.best} onClick={() => { save('take', `take-${id}`, { fileId: id, best: true, ...(t ? {} : { title: name(id) }) }); const o = ids[1 - i]; if (takes.get(o)?.best) save('take', `take-${o}`, { best: false }); toast('Marked as the best take'); }}>{t?.best ? 'Best take' : 'This one’s better'}</button></div>{got[id] && <Result c={got[id]} />}</section>; })}</div><button className="btn" disabled={busy || ids[0] === ids[1]} onClick={check}>{busy ? 'Listening to both…' : 'Compare pitch and timing'}</button></>}</>;
}
