// Working with recordings: loop and slow a line, match a tune, sing over a track in any key, and progress for each song.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { lyricLines, MARKS, markedText, matchScore, SARGAM, wav, type Frame, type LineNote, type Loop, type LyricMark } from '../../shared/areas/singing';
import type { Cue } from '../../shared/constants';
import { short } from '../../shared/edit';
import { Head, useApp } from '../App';
import { upload, useFiles, type FileRow } from '../api';
import { audio, listen, saHz, soundNow, stopListening, useSound } from '../audio';
import { Columns } from '../charts';
import { analyse, midiOf, noteName, trace, type Check, type Trace } from '../pitch';
import { getItem, iso, newId, save, today, useAll, useItem, when } from '../store';
import { Field, Prompter, Select, Sheet, src, toast, Upload } from '../ui';
import { colour, Heard, MicError, noteSung } from './singing-tools';
import { delay, inKey, loadTrack, measureDelay, playTogether, recordOver } from './singing-sound';
import { count, dm, Empty, Hint, Pair, SectionHead } from '../parts';

const say = (e: unknown) => toast((e as Error).message);
const useSounds = () => { const f = useFiles(), takes = new Map(useAll('take').map((t) => [t.fileId, t])), list = (f.data?.files ?? []).filter((x) => x.status === 'ready' && ['audio', 'video'].includes(x.type) && x.info.acodec); return { ...f, takes, list, name: (x: FileRow) => takes.get(x.id)?.title || x.name }; };
const SPEEDS = ['0.5', '0.6', '0.75', '0.85', '1'], pace = (el: HTMLMediaElement, v: number) => { el.preservesPitch = true; (el as any).webkitPreservesPitch = true; el.playbackRate = v; };

/** Moves the player, after any move still under way: Chrome can hang when they overlap. */
const jump = (m: HTMLMediaElement, to: number) => { if (m.seeking) m.addEventListener('seeked', () => { m.currentTime = to; }, { once: true }); else m.currentTime = to; };
// Loop a hard line, slower if she likes, at the same pitch
export function LoopSlow({ media, time, length, cues, loops, onChange }: { media: RefObject<HTMLVideoElement | null>; time: number; length: number; cues: Cue[]; loops: Loop[]; onChange: (l: Loop[]) => void }) {
  const [a, setA] = useState<number | null>(null), [b, setB] = useState<number | null>(null), [speed, setSpeed] = useState('1'), [times, setTimes] = useState(0), ready = a !== null && b !== null && b - a > 0.2;
  useEffect(() => { const m = media.current; if (m) pace(m, Number(speed)); }, [speed]);
  useEffect(() => {
    const m = media.current; if (!ready || !m) return; let raf = 0; setTimes(0);
    const f = () => { raf = requestAnimationFrame(f); if (m.paused || m.seeking) return; if (m.currentTime >= b! - 0.02) { m.currentTime = a!; setTimes((n) => n + 1); } else if (m.currentTime < a! - 0.3) m.currentTime = a!; };
    f(); const again = () => { m.currentTime = a!; void m.play().catch(() => {}); setTimes((n) => n + 1); }; m.addEventListener('ended', again); return () => { cancelAnimationFrame(raf); m.removeEventListener('ended', again); };
  }, [a, b, ready]);
  const go = (from: number, to: number) => { setA(from); setB(to); const m = media.current; if (m) { jump(m, from); void m.play().catch(() => {}); } }, clear = () => { setA(null); setB(null); };
  const kept = loops.find((l) => l.start === a && l.end === b), line = (c: Cue) => `${short(c.start)} ${c.text}`.slice(0, 70);
  return <section className="loops"><h2>Practise a line</h2><div className="speeds" role="group" aria-label="Speed">{SPEEDS.map((s) => <button key={s} className="btn small" aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s === '1' ? 'Full speed' : `${Math.round(Number(s) * 100)}%`}</button>)}</div>
    <div className="loop-bar" aria-hidden="true">{ready && <i style={{ left: `${(a! / length) * 100}%`, width: `${((b! - a!) / length) * 100}%` }} />}<u style={{ left: `${(time / length) * 100}%` }} /></div>
    <div className="actions"><button className="btn small" onClick={() => { setA(+time.toFixed(2)); if (b !== null && b <= time) setB(null); }}>{a === null ? 'Loop starts here' : `Starts ${short(a)}`}</button><button className="btn small" disabled={a === null || time - a < 0.2} onClick={() => go(a!, +time.toFixed(2))}>{b === null ? 'Loop ends here' : `Ends ${short(b)}`}</button>{(a !== null || b !== null) && <button className="btn small quiet" onClick={clear}>Stop looping</button>}{ready && !kept && <button className="btn small" onClick={() => onChange([...loops, { id: newId(), start: a!, end: b!, label: cues.find((c) => c.end > a! && c.start < b!)?.text.slice(0, 80) ?? '' }].sort((x, y) => x.start - y.start))}>Keep this loop</button>}{ready && <small role="status">{times ? `Round ${times + 1}` : 'Looping'}</small>}</div>
    {cues.length > 0 && <Select label="Or pick a line" value="" onChange={(v) => { const c = cues[Number(v)]; if (v && c) go(Math.max(0, +(c.start - 0.15).toFixed(2)), Math.min(length, +(c.end + 0.15).toFixed(2))); }} options={[['', 'Choose from the subtitles'], ...cues.map((c, i): [string, string] => [String(i), line(c)])]} />}
    {loops.length > 0 && <ul className="kept-loops">{loops.map((l) => <li key={l.id}><button className="btn small" aria-pressed={l === kept} onClick={() => go(l.start, l.end)}>{short(l.start)} to {short(l.end)}</button><input value={l.label} aria-label={`Name for the loop at ${short(l.start)}`} placeholder="Name this line" onChange={(e) => onChange(loops.map((x) => (x.id === l.id ? { ...x, label: e.target.value } : x)))} /><button className="btn small quiet" aria-label={`Remove the loop at ${short(l.start)}`} onClick={() => onChange(loops.filter((x) => x.id !== l.id))}>Remove</button></li>)}</ul>}</section>;
}

// Match a tune
const WINDOW = 8;
export function MatchTool() {
  const s = useSound(), { list, name, data } = useSounds(), [id, setId] = useState(''), f = list.find((x) => x.id === id) ?? list[0], [got, setGot] = useState<Trace | null>(null), [n, setN] = useState(-1), [on, setOn] = useState(false), [score, setScore] = useState<ReturnType<typeof matchScore> | 'short' | null>(null), [speed, setSpeed] = useState('1'), el = useRef<HTMLVideoElement>(null), cv = useRef<HTMLCanvasElement>(null), mine = useRef<Frame[]>([]);
  const read = async () => { if (!f) return; setN(0); try { const t = await trace(src(f), setN); if (t.frames.length < 40) throw new Error('No clear tune was heard. It works best on one voice or instrument.'); setGot(t); } catch (e) { say(e); } setN(-1); };
  const done = () => { el.current?.pause(); stopListening(); setOn(false); if (got) setScore(matchScore(got.frames, mine.current) ?? 'short'); };
  const start = async () => { mine.current = []; setScore(null); await listen(); if (!soundNow().listening) return; setOn(true); const m = el.current!; pace(m, Number(speed)); if (m.ended || m.currentTime > m.duration - 0.3) m.currentTime = 0; await m.play().catch(() => {}); };
  useEffect(() => () => stopListening(), []);
  useEffect(() => { setGot(null); setScore(null); mine.current = []; }, [f?.id]);
  useEffect(() => {
    if (!got) return; const c = cv.current!, g = c.getContext('2d')!, ink = colour('--ink'), soft = colour('--soft'), line = colour('--line'), a = colour('--c2'), b = colour('--c1'); let raf = 0, last: unknown = null;
    const sorted = got.frames.map((x) => x.midi).sort((x, y) => x - y), lo = sorted[Math.floor(sorted.length * 0.03)] - 2, hi = sorted[Math.floor(sorted.length * 0.97)] + 2, mid = (lo + hi) / 2;
    const draw = () => {
      raf = requestAnimationFrame(draw); const now = el.current?.currentTime ?? 0, h = soundNow().heard;
      if (on && h && h !== last && !el.current?.paused) { last = h; mine.current.push({ t: now, midi: midiOf(h.hz) }); }
      const w = c.clientWidth, H = c.clientHeight, dpr = devicePixelRatio || 1; if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(H * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, H); const y = (m: number) => H - 12 - ((m - lo) / Math.max(6, hi - lo)) * (H - 24), from = Math.max(0, now - WINDOW * 0.4), x = (t: number) => 62 + ((t - from) / WINDOW) * (w - 62), sa = midiOf(saHz(soundNow().sa));
      g.textBaseline = 'middle'; for (let m = Math.ceil(lo); m <= hi; m++) { const k = (((Math.round(m - sa)) % 12) + 12) % 12, main = [0, 2, 4, 5, 7, 9, 11].includes(k); if (!main && hi - lo > 14) continue; g.globalAlpha = main ? 1 : 0.5; g.font = `${k ? 420 : 640} 13px "Host Grotesk Variable"`; g.fillStyle = k ? soft : ink; g.fillText(SARGAM[k], 4, y(m)); g.fillText(noteName(m), 34, y(m)); g.fillStyle = line; g.fillRect(62, y(m), w, 1); } g.globalAlpha = 1;
      const path = (frames: Frame[], colour: string, width: number, fold: boolean) => { g.strokeStyle = colour; g.lineWidth = width; g.lineCap = g.lineJoin = 'round'; g.beginPath(); let p: Frame | null = null; for (const q of frames) { if (q.t < from - 0.2 || q.t > from + WINDOW) continue; const m = fold ? q.midi - 12 * Math.round((q.midi - mid) / 12) : q.midi; if (!p || q.t - p.t > 0.13 || Math.abs(m - p.midi) > 4) g.moveTo(x(q.t), y(m)); else g.lineTo(x(q.t), y(m)); p = { t: q.t, midi: m }; } g.stroke(); };
      g.save(); g.beginPath(); g.rect(62, 0, w, H); g.clip(); path(got.frames, a, 7, false); path(mine.current, b, 3, true); g.fillStyle = ink; g.fillRect(x(now), 0, 1.5, H); g.restore();
    }; draw(); return () => cancelAnimationFrame(raf);
  }, [got, on]);
  return <><section><h2>Match a tune</h2>{data && !list.length ? <Empty>Upload a recording first, under <a href="#/music/recordings">Recordings</a>. One clear voice or instrument works best.</Empty> : <Pair><Select label="Sing along with" value={f?.id ?? ''} onChange={setId} options={list.map((x) => [x.id, name(x)])} /><Select label="Speed" value={speed} onChange={setSpeed} options={SPEEDS.map((x) => [x, x === '1' ? 'Full speed' : `${Math.round(Number(x) * 100)}%`])} /></Pair>}
    {f && !got && <button className="btn solid" disabled={n >= 0} onClick={() => void read()}>{n >= 0 ? `Finding the tune, ${Math.round(n * 100)}%` : 'Find its tune'}</button>}{f && !got && <Hint>The app draws the recording’s tune, then yours on top as you sing. It all happens on this device.</Hint>}</section>
    {f && got && <section><video ref={el} src={src(f)} playsInline preload="auto" className={on ? 'sound off' : 'sound'} controls={!on} onEnded={() => on && done()} /><canvas ref={cv} className="trail tall" role="img" aria-label="The recording’s tune and yours" /><ul className="key"><li><i style={{ background: 'var(--c2)' }} />The recording</li><li><i style={{ background: 'var(--c1)' }} />You, moved to the same octave</li></ul>
      {on && <Heard />}<div className="actions"><button className="btn solid" onClick={() => (on ? done() : void start())}>{on ? 'Stop and see how it went' : 'Sing with it'}</button></div><MicError />{score && (score === 'short' ? <p className="lead">Not enough singing was heard to compare. Try a longer stretch.</p> : <p className="match" role="status"><b>{Math.round(score.hit * 100)}%</b> of what you sang was within half a semitone of the recording{Math.abs(score.lean) >= 8 ? `, leaning ${score.lean < 0 ? 'low' : 'high'} by about ${Math.round(Math.abs(score.lean))} cents` : ''}.</p>)}<Hint>Wear earphones, or the app hears the recording and scores that instead.</Hint></section>}{s.listening && !on && <Hint>Listening…</Hint>}</>;
}

// Sing over a track
const keyWord = (n: number) => (n ? `${count(Math.abs(n), 'semitone')} ${n > 0 ? 'higher' : 'lower'}` : 'As recorded');
const sendWav = (parts: Float32Array[], sr: number, name: string, progress: (n: number) => void) => upload(new Blob([wav(parts, sr)], { type: 'audio/wav' }), `${name.replace(/[/\\]/g, ' ').slice(0, 90)}.wav`, progress);
type Playing = ReturnType<typeof playTogether>;
/** Volumes for a voice and its track, playing from the same moment. */
function Mix({ get, nudge, onNudge }: { get: () => Promise<[AudioBuffer, AudioBuffer]>; nudge?: number; onNudge?: (n: number) => void }) {
  const [on, setOn] = useState(false), [v, setV] = useState([1, 0.7]), now = useRef<Playing | null>(null);
  useEffect(() => () => now.current?.stop(), []);
  const play = async () => { if (on) return now.current?.stop(); setOn(true); try { const [voice, track] = await get(); now.current = playTogether([{ buffer: voice, volume: v[0], offset: (nudge ?? 0) / 1000 }, { buffer: track, volume: v[1] }], () => setOn(false)); } catch (e) { say(e); setOn(false); } };
  const slide = (i: number, name: string) => <label>{name}<input type="range" min="0" max="1.5" step="0.05" value={v[i]} onChange={(e) => { const x = [...v]; x[i] = +e.target.value; setV(x); now.current?.volume(i, x[i]); }} /></label>;
  return <div className="mix">{slide(0, 'Your voice')}{slide(1, 'Track')}{onNudge && <label>Voice {nudge ? `${Math.abs(nudge)} ms ${nudge < 0 ? 'earlier' : 'later'}` : 'as lined up'}<input type="range" min="-250" max="250" step="5" value={nudge} onChange={(e) => { now.current?.stop(); onNudge(+e.target.value); }} /></label>}<button className="btn" onClick={() => void play()}>{on ? 'Stop' : 'Play both together'}</button></div>;
}
export function WithTrack({ voiceId, trackId, semis }: { voiceId: string; trackId: string; semis: number }) {
  return <section><h2>With its track</h2><Mix get={() => Promise.all([loadTrack(voiceId, true), inKey(trackId, semis)])} /><Hint>This file holds only your voice. It starts exactly where the track starts, so both line up in any editor.{semis ? ` The track is ${keyWord(semis)}.` : ''}</Hint></section>;
}
export function TrackTool() {
  const { list, name, reload, data } = useSounds(), songs = useAll('song'), { go } = useApp(), [id, setId] = useState(''), f = list.find((x) => x.id === id) ?? list[0], [semis, setSemis] = useState(0), [songId, setSongId] = useState(''), [busy, setBusy] = useState(''), [state, setState] = useState<'idle' | 'playing' | 'recording'>('idle'), [voice, setVoice] = useState<{ x: Float32Array<ArrayBuffer>; sr: number } | null>(null), [nudge, setNudge] = useState(0), [level, setLevel] = useState(0), [lag, setLag] = useState<ReturnType<typeof delay> | null>(null), [secs, setSecs] = useState(0);
  const rec = useRef<Awaited<ReturnType<typeof recordOver>> | null>(null), play = useRef<Playing | null>(null), here = useRef(true);
  const work = async <T,>(what: string, fn: () => Promise<T>) => { setBusy(what); try { return await fn(); } catch (e) { say(e); } finally { setBusy(''); } };
  const track = () => inKey(f!.id, semis, (n) => setBusy(`Changing the key, ${Math.round(n * 100)}%`));
  const finish = () => { const got = rec.current?.stop(); rec.current = null; setState('idle'); setLevel(0); if (!got || got.x.length < got.sr / 2) return toast('Nothing was recorded'); setNudge(0); setVoice(got); };
  useEffect(() => { here.current = true; return () => { here.current = false; rec.current?.stop(); play.current?.stop(); }; }, []);
  useEffect(() => { play.current?.stop(); setVoice(null); }, [f?.id, semis]);
  useEffect(() => { if (state !== 'recording') return; const t = setInterval(() => { if (!rec.current) return; setLevel(rec.current.peak()); setSecs(audio().currentTime - rec.current.start); }, 100); return () => clearInterval(t); }, [state]);
  const listenTo = async () => { if (state === 'playing') return play.current?.stop(); const b = await work('Opening…', track); if (!b) return; setState('playing'); play.current = playTogether([{ buffer: b, volume: 0.9 }], () => setState('idle')); };
  const record = async () => { const b = await work('Opening…', track); if (!b) return; const r = await work('Opening the microphone…', () => recordOver(b, 0.8, finish)); if (!r) return; if (!here.current) { r.stop(); return; } rec.current = r; setVoice(null); setLag(delay()); setState('recording'); };
  const voiceBuffer = () => { const b = audio().createBuffer(1, voice!.x.length, voice!.sr); b.copyToChannel(voice!.x, 0); return b; };
  const keepVoice = () => work('Saving…', async () => {
    const { x, sr } = voice!, by = Math.round((nudge / 1000) * sr), out = by >= 0 ? new Float32Array(x.length + by) : x.slice(-by); if (by >= 0) out.set(x, by);
    const title = `${songs.find((s) => s.id === songId)?.title || name(f!)}, voice`, up = await sendWav([out], sr, title, (n) => setBusy(`Saving, ${Math.round(n * 100)}%`));
    save('take', `take-${up.id}`, { fileId: up.id, title, songId, owned: true, backingId: f!.id, backingKey: semis }); const s = getItem('song', songId); if (s) noteSung(s); toast('Your voice is saved on its own'); go(`music/take/${up.id}`);
  });
  const keepTrack = () => work('Saving…', async () => { const b = await track(), title = `${name(f!)}, ${keyWord(semis)}`, up = await sendWav(Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)), b.sampleRate, title, (n) => setBusy(`Saving, ${Math.round(n * 100)}%`)); save('take', `take-${up.id}`, { fileId: up.id, title }); toast('Saved with your recordings'); setSemis(0); setId(up.id); await reload(); });
  return <div className="cols even"><section><SectionHead title="The track"><Upload accept="audio/*,video/*" label="Upload a track" onDone={(x) => { save('take', `take-${x.id}`, { fileId: x.id, title: x.name.replace(/\.\w+$/, '') }); setId(x.id); void reload(); }} /></SectionHead>{!f ? <Empty>{data ? 'Upload a backing track or any recording to sing over.' : 'Loading…'}</Empty> : <><Select label="Track" value={f.id} onChange={setId} options={list.map((x) => [x.id, name(x)])} />
      <div className="keys"><span>Key<b>{keyWord(semis)}</b></span><button className="btn" aria-label="Lower the key by a semitone" disabled={semis <= -7 || state !== 'idle'} onClick={() => setSemis(semis - 1)}>−1</button><button className="btn" aria-label="Raise the key by a semitone" disabled={semis >= 7 || state !== 'idle'} onClick={() => setSemis(semis + 1)}>+1</button></div>
      <div className="actions"><button className="btn" disabled={!!busy || state === 'recording'} onClick={() => void listenTo()}>{state === 'playing' ? 'Stop' : 'Play the track'}</button>{semis !== 0 && <button className="btn quiet" disabled={!!busy || state !== 'idle'} onClick={() => void keepTrack()}>Save it in this key</button>}</div><Hint>The speed stays the same. One to four semitones sounds cleanest. Use only tracks you’re allowed to use.</Hint></>}</section>
    <section><h2>Your voice</h2><Select label="Song" value={songId} onChange={setSongId} options={[['', 'None'], ...songs.map((s): [string, string] => [s.id, s.title || 'Untitled'])]} /><button className="btn solid big" disabled={!f || (!!busy && state === 'idle') || state === 'playing'} onClick={() => (state === 'recording' ? finish() : void record())}>{state === 'recording' ? `Stop, ${secs < 0 ? 'get ready' : short(Math.max(0, secs)).split('.')[0]}` : busy || 'Record over the track'}</button>{state === 'recording' && <div className="level" role="meter" aria-label="Microphone level" aria-valuenow={Math.round(level * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.min(100, level * 100)}%` }} className={level > 0.97 ? 'hot' : ''} /></div>}
      {voice && <><Mix key={voice.x.length} get={async () => [voiceBuffer(), await track()]} nudge={nudge} onNudge={setNudge} /><div className="actions"><button className="btn solid" disabled={!!busy} onClick={() => void keepVoice()}>{busy || 'Save my voice'}</button><button className="btn quiet" onClick={() => setVoice(null)}>Throw it away</button></div></>}
      <Hint>Wear earphones so the track stays out of your recording. Three beeps, then it starts. Up to ten minutes.</Hint>
      <div className="lag"><p>Delay on this device<b>{lag ? `${Math.round(lag.seconds * 1000)} ms, ${lag.measured ? 'measured' : 'estimated'}` : 'Used to line up your voice'}</b></p><button className="btn small" disabled={!!busy || state !== 'idle'} onClick={() => void work('Listening to the clicks…', async () => { await measureDelay(); setLag(delay()); toast('Measured. New recordings will line up'); })}>Measure it</button></div><Hint>To measure, take the earphones off and turn the sound up: it plays six clicks and hears when they come back. Bluetooth earphones add their own delay, so nudge the voice after recording if you use them.</Hint></section></div>;
}

// Progress for one song
export const keepCheck = (fileId: string, c: Check) => { const t = getItem('take', `take-${fileId}`); if (t) save('take', t.id, { heard: { inTune: c.inTune, steady: c.steady, drift: c.drift, low: Math.max(0, c.low), high: Math.max(0, c.high), on: today() } }); };
export function SongProgress({ id }: { id: string }) {
  const s = useItem('song', id), takes = useAll('take').filter((t) => t.songId === id), files = useFiles().data?.files, [busy, setBusy] = useState('');
  if (!s) return <Empty>This song was deleted.</Empty>;
  const rows = takes.flatMap((t) => { const f = files?.find((x) => x.id === t.fileId); return f && f.status === 'ready' && f.info.acodec ? [{ t, f, on: iso(new Date(f.created)) }] : []; }).sort((a, b) => a.f.created - b.f.created), known = rows.filter((r) => r.t.heard), todo = rows.filter((r) => !r.t.heard && r.f.info.duration < 900), sung = [...(s.sung ?? [])].sort(), first = known[0]?.t.heard, last = known.at(-1)?.t.heard;
  const check = async () => { for (const [i, r] of todo.entries()) { setBusy(`Listening to ${i + 1} of ${todo.length}`); try { keepCheck(r.t.fileId, await analyse(src(r.f))); } catch (e) { toast(`${r.t.title || r.f.name}: ${(e as Error).message}`); } } setBusy(''); };
  const change = first && last && known.length > 1 ? Math.round((last.inTune - first.inTune) * 100) : null;
  return <><Head title={s.title || 'Untitled song'}>{sung.length ? `Sung on ${count(sung.length, 'day')}, last ${when(sung.at(-1)!)}.` : 'How it’s coming along, take by take.'}</Head><p><a className="back" href="#/music/songs">All songs</a></p>
    <section><SectionHead title="Held notes in tune">{todo.length > 0 && <button className="btn" disabled={!!busy} onClick={() => void check()}>{busy || `Check ${count(todo.length, 'take')}`}</button>}</SectionHead>{known.length ? <><Columns format={(n) => `${Math.round(n)}%`} items={known.map((r) => ({ key: r.t.id, label: dm(r.on), value: r.t.heard!.inTune * 100, tip: `${r.t.title || 'Recording'}: ${Math.round(r.t.heard!.inTune * 100)}% in tune`, onOpen: () => { location.hash = `#/music/take/${r.t.fileId}`; } }))} />{change !== null && <p className="lead">{change === 0 ? 'About the same as your first take.' : `${Math.abs(change)} points ${change > 0 ? 'up' : 'down'} on your first take.`}{known.length < 4 ? ' A few more takes will say more.' : ''}</p>}</> : <Empty>{rows.length ? 'Check your takes to see them side by side.' : 'No takes yet. Record one, then choose this song on the recording’s page.'}</Empty>}<Hint>Takes with loud backing can’t be judged fairly. Meends and gamaks can count as out of tune even when they’re right.</Hint></section>
    {rows.length > 0 && <section><h2>Takes</h2><div className="scroll"><table className="takes"><thead><tr><th>Take</th><th>In tune</th><th>Wobble</th><th>Range</th></tr></thead><tbody>{[...rows].reverse().map((r) => <tr key={r.t.id}><td><a href={`#/music/take/${r.t.fileId}`}>{r.t.title || r.f.name}</a><small>{dm(r.on)}{r.t.best ? ', best take' : ''}</small></td><td>{r.t.heard ? `${Math.round(r.t.heard.inTune * 100)}%` : 'Not checked'}</td><td>{r.t.heard ? `${Math.round(r.t.heard.steady)} cents` : ''}</td><td>{r.t.heard ? `${noteName(r.t.heard.low)} to ${noteName(r.t.heard.high)}` : ''}</td></tr>)}</tbody></table></div></section>}</>;
}
export function SongPractice({ id, onClose }: { id: string; onClose: () => void }) {
  const s = useItem('song', id); if (!s) return null; const done = (s.sung ?? []).includes(today()), last = [...(s.sung ?? [])].sort().at(-1);
  return <div className="lag"><p>Practice<b>{last ? `Last sung ${when(last)}` : 'No days noted yet'}</b></p><div className="actions"><button className="btn small" disabled={done} onClick={() => { noteSung(s); toast('Noted for today'); }}>I sang it today</button><a className="btn small" href={`#/music/progress/${id}`} onClick={onClose}>See progress</a></div></div>;
}

// Marks on the lyrics
export function LyricMarks({ id }: { id: string }) { const s = useItem('song', id), [on, setOn] = useState(false); return s?.lyrics.trim() ? <><button className="btn small" onClick={() => setOn(true)}>Mark breaths and emphasis</button>{on && <MarkUp id={id} onClose={() => setOn(false)} />}</> : null; }
function MarkUp({ id, onClose }: { id: string; onClose: () => void }) {
  const s = useItem('song', id)!, [tool, setTool] = useState<LyricMark['kind']>('Breath'), [line, setLine] = useState<{ line: string; n: number } | null>(null), [prompt, setPrompt] = useState(false), marks = s.marks ?? [], notes = s.lineNotes ?? [], lines = lyricLines(s.lyrics);
  const flip = (l: string, n: number, word: number) => { const had = marks.find((m) => m.line === l && m.n === n && m.word === word && m.kind === tool); save('song', id, { marks: had ? marks.filter((m) => m !== had) : [...marks, { id: newId(), line: l, n, word, kind: tool }] }); };
  const noteOf = (l: { line: string; n: number }) => notes.find((x) => x.line === l.line && x.n === l.n), write = (l: { line: string; n: number }, text: string) => { const rest = notes.filter((x) => x !== noteOf(l)); save('song', id, { lineNotes: text ? [...rest, { id: noteOf(l)?.id ?? newId(), line: l.line, n: l.n, text } satisfies LineNote] : rest }); };
  return <Sheet label="Marked lyrics" onClose={onClose} foot={<button className="btn solid" onClick={() => setPrompt(true)}>Open prompter with marks</button>}><Hint>Choose a mark, then press a word. Press it again to take the mark off. Private, and never sent to the AI.</Hint><div className="speeds mark-tools" role="group" aria-label="Mark">{MARKS.map((m) => <button key={m} className={`btn small m-${m.toLowerCase().replace(/ /g, '-')}`} aria-pressed={tool === m} onClick={() => setTool(m)}>{m}</button>)}</div>
    <div className="lyrics">{lines.map((l, i) => (l.words.length ? <div key={i}><p>{l.words.map((w, k) => { const has = marks.filter((m) => m.line === l.line && m.n === l.n && m.word === k).map((m) => m.kind); return <button key={k} className={has.map((x) => `m-${x.toLowerCase().replace(/ /g, '-')}`).join(' ')} aria-label={`${w}${has.length ? `, ${has.join(', ').toLowerCase()}` : ''}`} onClick={() => flip(l.line, l.n, k)}>{w}</button>; })}<button className="add-note" aria-label={`Note on the line ${l.line}`} onClick={() => setLine(line?.line === l.line && line.n === l.n ? null : l)}>{noteOf(l) ? 'Edit note' : 'Note'}</button></p>{line?.line === l.line && line.n === l.n ? <Field label="Note for this line" value={noteOf(l)?.text ?? ''} onChange={(t) => write(l, t)} autoFocus /> : noteOf(l) && <small>{noteOf(l)!.text}</small>}</div> : <br key={i} />))}</div>
    {prompt && <Prompter title={s.title} text={markedText(s.lyrics, marks, notes)} onClose={() => setPrompt(false)} />}</Sheet>;
}
