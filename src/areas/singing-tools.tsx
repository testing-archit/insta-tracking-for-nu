// The practice tools: warm-ups, rhythm, raag, ear training and the voice diary.
import { useDark } from './everyday-look';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { COOLDOWN, dueSongs, EAR_GAMES, EAR_LEVELS, FEELS, heavyRun, HEAVY, hoarseDays, lift, notesOf, phrase, RAAGS, SARGAM, semitone, tapTempo, TAALS, voiceNudge, WARMUPS, type Step } from '../../shared/areas/singing';
import { useApp } from '../App';
import { audio, centsOf, listen, nearest, PITCHES, practising, rested, saHz, setSound, soundNow, startTanpura, stopListening, stopTanpura, SWARAS, trail, useSound } from '../audio';
import { Stats } from '../charts';
import { midiOf, noteName } from '../pitch';
import { addDays, create, fromIso, save, savePrefs, today, useAll, useCan, useItem, when, type Song } from '../store';
import { Choice, Field, Select, toast } from '../ui';
import { beatNow, hzOf, note, Player, setRhythm, stopRhythm, useRhythm } from './singing-sound';

export const colour = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#10262b';
/** Sargam with its Western name beside it, for her Sa. */
export const both = (semi: number, sa: string) => `${SARGAM[((semi % 12) + 12) % 12]} (${PITCHES[(((PITCHES.indexOf(sa) + semi) % 12) + 12) % 12]})`;
export const LEGEND = 'Small letters are komal: re, ga, dha, ni. Plain ma is small, and Ma is tivra.';

/** Her voice moving across the notes. `only` keeps the lines of one raag. */
export function Trail({ only }: { only?: number[] }) {
  const ref = useRef<HTMLCanvasElement>(null), keep = useRef(only), dark = useDark(); keep.current = only;
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d')!, ink = colour('--ink'), soft = colour('--soft'), line = colour('--line'), c1 = colour('--c1'); let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw); const w = cv.clientWidth, h = cv.clientHeight, dpr = devicePixelRatio || 1, sa = soundNow().sa;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); const y = (c: number) => h - 14 - (c / 1200) * (h - 28); g.textBaseline = 'middle';
      SWARAS.concat({ name: 'Sa', ratio: 2, key: 7 }).forEach((s, i) => { const main = keep.current ? keep.current.includes(i % 12) : Number.isInteger(s.key), at = y(centsOf(s.ratio)); if (!main && keep.current) return; g.font = `${main ? 640 : 420} 13px "Host Grotesk Variable"`; g.fillStyle = main ? ink : soft; g.fillText(SARGAM[i % 12], 4, at + 1); g.font = '420 12px "Host Grotesk Variable"'; g.fillStyle = soft; g.fillText(PITCHES[(PITCHES.indexOf(sa) + i) % 12], 36, at + 1); g.globalAlpha = main ? 1 : 0.5; g.fillStyle = line; g.fillRect(60, at, w - 60, 1); g.globalAlpha = 1; });
      g.strokeStyle = c1; g.lineWidth = 4; g.lineJoin = g.lineCap = 'round'; g.beginPath(); let prev: number | null = null;
      trail.forEach((c, i) => { const x = 64 + (i / 239) * (w - 72); if (c === null) { prev = null; return; } if (prev === null || Math.abs(c - prev) > 350) g.moveTo(x, y(c)); else g.lineTo(x, y(c)); prev = c; }); g.stroke();
    };
    draw(); return () => cancelAnimationFrame(raf);
  }, [dark]);
  return <canvas ref={ref} className="trail tall" aria-hidden="true" />;
}
/** The note she's holding, in both names, and which way it leans. */
export function Heard({ only }: { only?: number[] }) {
  const s = useSound(), h = s.heard, off = h?.off ?? 0, out = h && only && !only.includes(h.swara);
  return <div className="heard"><span>{h ? SARGAM[h.swara] : ''}</span><b className="western">{h ? noteName(midiOf(h.hz)) : ''}</b><p>{!h ? 'Sing a note and hold it.' : out ? 'Not a note of this raag' : Math.abs(off) <= 15 ? 'Right on it' : `${off < 0 ? 'A little low' : 'A little high'}, ${Math.round(Math.abs(off))} cents`}</p></div>;
}
export const ListenButton = () => { const s = useSound(); return <button className="btn" onClick={() => (s.listening ? stopListening() : void listen())}>{s.listening ? 'Stop listening' : 'Listen to me'}</button>; };
export const MicError = () => { const e = useSound().micError; return e ? <p className="error" role="alert">{e}</p> : null; };

const TOOLS: [string, string][] = [['', 'Today'], ['warmup', 'Warm up'], ['rhythm', 'Rhythm'], ['raag', 'Raags'], ['ear', 'Ear training'], ['match', 'Match a tune'], ['track', 'Sing over a track'], ['diary', 'Voice diary']];
export const ToolNav = ({ at }: { at: string }) => { const admin = useCan('admin'); return <nav className="tool-nav" aria-label="Practice tools" ref={(n) => { const on = n?.querySelector<HTMLElement>('[aria-current]'); if (n && on) n.scrollLeft = on.offsetLeft - 60; }}>{TOOLS.filter(([k]) => k !== 'diary' || admin).map(([k, n]) => <a key={k} href={`#/music/practice${k ? `/${k}` : ''}`} aria-current={at === k ? 'page' : undefined}>{n}</a>)}</nav>; };
/** What’s sounding, with a way to stop it from any tool. */
export function Sounding({ at }: { at: string }) {
  const s = useSound(), r = useRhythm(), tan = s.playing && !['', 'raag'].includes(at), rhy = r.on && at !== 'rhythm';
  if (!tan && !rhy) return null;
  return <div className="sounding">{tan && <span>Tanpura in {s.sa}<button className="btn small" onClick={stopTanpura}>Stop tanpura</button></span>}{rhy && <span>{r.on === 'tabla' ? r.taal : 'Metronome'} at {r.bpm}<button className="btn small" onClick={stopRhythm}>Stop {r.on}</button></span>}</div>;
}
export function SaPick() { const s = useSound(); return <Select label="Your Sa" value={s.sa} onChange={(sa) => { setSound({ sa }); savePrefs({ sa }); }} options={PITCHES.map((p) => [p, p])} />; }

// Warm up and cool down
const clockOf = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
export function WarmUp({ cool }: { cool?: boolean }) {
  const s = useSound(), ranges = useAll('range').sort((a, b) => b.date.localeCompare(a.date)), top = ranges[0]?.high, [mins, setMins] = useState(cool ? 'Cool down' : '10 minutes'), steps = mins === 'Cool down' ? COOLDOWN : WARMUPS[parseInt(mins, 10)];
  const [at, setAt] = useState(-1), [left, setLeft] = useState(0), [paused, setPaused] = useState(false), [guide, setGuide] = useState(true), player = useRef<Player | null>(null), end = useRef(0);
  const hush = () => { player.current?.stop(); player.current = null; };
  const guideFor = (step: Step) => {
    hush(); if (!step.notes || !guide) return;
    const sa = saHz(soundNow().sa), room = top ? top - 1 - midiOf(sa) : 14, line = step.notes, len = step.glide ? line.length - 1 : line.length, gap = step.beat!;
    player.current = new Player((n, t, out) => { const i = n % (len + 1), up = lift(Math.floor(n / (len + 1)), step, room); if (i < len) { const hz = hzOf(line[i]) * 2 ** (up / 12); note(t, out, hz, gap, step.glide ? hzOf(line[i + 1]) * 2 ** (up / 12) : hz); } return i === len ? Math.max(0.7, gap) : gap; }, 0.7);
  };
  const go = (i: number) => { if (i >= steps.length) return stop(true); audio(); setAt(i); setPaused(false); setLeft(steps[i].seconds); end.current = Date.now() + steps[i].seconds * 1000; practising('warmup', true); guideFor(steps[i]); };
  const stop = (whole = false) => { hush(); setAt(-1); setPaused(false); practising('warmup', false); if (whole) { rested(); toast(steps === COOLDOWN ? 'Cooled down. Go easy on talking for a while' : 'Warmed up. Your voice is ready'); } };
  const pause = () => { if (paused) { end.current = Date.now() + left * 1000; setPaused(false); guideFor(steps[at]); practising('warmup', true); } else { hush(); setPaused(true); practising('warmup', false); } };
  useEffect(() => { if (at < 0 || paused) return; const t = setInterval(() => { const n = (end.current - Date.now()) / 1000; if (n <= 0) go(at + 1); else setLeft(n); }, 200); return () => clearInterval(t); }, [at, paused, mins, guide]);
  useEffect(() => { if (at >= 0 && !paused) guideFor(steps[at]); }, [guide, s.sa]);
  useEffect(() => () => { hush(); practising('warmup', false); }, []);
  const total = steps.reduce((n, x) => n + x.seconds, 0), done = at < 0 ? 0 : steps.slice(0, at).reduce((n, x) => n + x.seconds, 0) + steps[at].seconds - left, now = steps[at];
  return <div className="cols even"><section className="guide"><h2>{mins === 'Cool down' ? 'Cool down' : 'Guided warm-up'}</h2>
    {!now ? <><Choice label="How long?" value={mins} options={['5 minutes', '10 minutes', '15 minutes', 'Cool down']} onChange={setMins} /><SaPick /><button className="btn solid big" onClick={() => go(0)}>Start</button><p className="hint">{top ? `Guide notes stay below ${noteName(top)}, the top of the range you saved.` : <>Save your range under <a href="#/music/range">Range</a> and the guide notes will stay inside it.</>} Stop if anything hurts.</p></>
      : <div aria-live="polite"><div className="now-step"><b>{clockOf(left)}</b><div><h3>{now.name}</h3><p>{now.how}</p></div></div><div className="actions"><button className="btn solid" onClick={pause}>{paused ? 'Carry on' : 'Pause'}</button><button className="btn" onClick={() => go(at + 1)}>{at === steps.length - 1 ? 'Finish' : 'Next step'}</button><button className="btn quiet" onClick={() => stop()}>Stop</button><button className="btn quiet" aria-pressed={guide} onClick={() => setGuide(!guide)}>{guide ? 'Mute guide notes' : 'Play guide notes'}</button></div></div>}
    </section><section><div className="section-head"><h2>Steps</h2><small>{clockOf(now ? total - done : total)}{now ? ' left' : ''}</small></div><div className="run" aria-hidden="true">{steps.map((x, i) => <i key={i} style={{ flex: x.seconds }}><u style={{ width: `${i < at ? 100 : i === at ? ((x.seconds - left) / x.seconds) * 100 : 0}%` }} /></i>)}</div>
      <ol className="figures steps">{steps.map((x, i) => <li key={i} aria-current={i === at ? 'step' : undefined}><span>{x.name}<small>{x.notes ? x.notes.slice(0, Math.max(3, x.notes.indexOf(Math.max(...x.notes)) + 1)).map((n) => SARGAM[n % 12]).join(' ') : x.how}</small></span><b>{clockOf(x.seconds)}</b></li>)}</ol></section></div>;
}

// Rhythm
export function RhythmTool() {
  const r = useRhythm(), [at, setAt] = useState(-1), taps = useRef<number[]>([]), taal = TAALS.find((t) => t.name === r.taal)!;
  useEffect(() => { if (!r.on) { setAt(-1); return; } let raf = 0; const f = () => { raf = requestAnimationFrame(f); setAt(beatNow()); }; f(); return () => cancelAnimationFrame(raf); }, [r.on]);
  const tap = () => { const t = performance.now(); if (t - (taps.current.at(-1) ?? 0) > 2200) taps.current = []; taps.current.push(t); const bpm = tapTempo(taps.current); if (bpm) setRhythm({ bpm }); };
  let n = 0;
  return <><section className="tempo"><div><b>{r.bpm}</b><small>beats a minute</small></div><input type="range" min="30" max="240" value={r.bpm} aria-label="Beats a minute" onChange={(e) => setRhythm({ bpm: +e.target.value })} /><div className="actions"><button className="btn" aria-label="Slower by one" onClick={() => setRhythm({ bpm: Math.max(30, r.bpm - 1) })}>−1</button><button className="btn" aria-label="Faster by one" onClick={() => setRhythm({ bpm: Math.min(240, r.bpm + 1) })}>+1</button><button className="btn" onClick={tap}>Tap the beat</button></div><label className="vol">Volume<input type="range" min="0" max="1.4" step="0.05" value={r.volume} onChange={(e) => setRhythm({ volume: +e.target.value })} /></label></section>
    <div className="cols even"><section><div className="section-head"><h2>Tabla</h2><button className="btn solid" onClick={() => (r.on === 'tabla' ? stopRhythm() : setRhythm({ on: 'tabla' }))}>{r.on === 'tabla' ? 'Stop tabla' : 'Play tabla'}</button></div><Choice label="Taal" value={r.taal} options={TAALS.map((t) => t.name)} onChange={(x) => setRhythm({ taal: x })} />
      <ol className="taal" aria-label={`${taal.name}, ${taal.bols.length} beats`}>{taal.groups.map((g, k) => <li key={`${taal.name}${k}`}><small>{taal.claps[k]}</small><span>{Array.from({ length: g }, () => { const i = n++; return <b key={i} className={r.on === 'tabla' && at === i ? 'on' : ''}>{taal.bols[i]}<i>{i + 1}</i></b>; })}</span></li>)}</ol><p className="hint">The small drum is tuned to your Sa. The sound is made on this device, so it’s plainer than a real tabla.</p></section>
      <section><div className="section-head"><h2>Metronome</h2><button className="btn solid" onClick={() => (r.on === 'metronome' ? stopRhythm() : setRhythm({ on: 'metronome' }))}>{r.on === 'metronome' ? 'Stop metronome' : 'Start metronome'}</button></div><Choice label="Beats in a bar" value={String(r.beats)} options={['1', '2', '3', '4', '5', '6', '7', '8']} onChange={(b) => setRhythm({ beats: Number(b) })} /><div className="pulses" aria-hidden="true">{Array.from({ length: r.beats }, (_, i) => <i key={i} className={`${i ? '' : 'strong'} ${r.on === 'metronome' && at === i ? 'on' : ''}`} />)}</div></section></div></>;
}

// Raags
export function RaagTool() {
  const s = useSound(), [name, setName] = useState(RAAGS[0].name), r = RAAGS.find((x) => x.name === name)!, only = notesOf(r), [on, setOn] = useState(''), [at, setAt] = useState(-1), [answer, setAnswer] = useState(true), [slow, setSlow] = useState('Medium'), player = useRef<Player | null>(null), raf = useRef(0);
  const hush = () => { cancelAnimationFrame(raf.current); player.current?.stop(); player.current = null; setOn(''); setAt(-1); practising('raag', false); };
  useEffect(() => hush, []); useEffect(hush, [name]);
  const play = (key: string, text: string) => {
    if (on === key) return hush(); hush(); const list = phrase(text), beat = { Slow: 0.95, Medium: 0.62, Quick: 0.38 }[slow]!, len = list.length, turn = answer ? len * 2 + 1 : len + 1;
    practising('raag', true); setOn(key);
    player.current = new Player((n, t, out) => { const i = n % turn; if (i < len && list[i]) note(t, out, hzOf(semitone(list[i]!)), list[i + 1] === null || i === len - 1 ? beat * 1.5 : beat * 0.96); return i < len && (list[i + 1] === null || i === len - 1) ? beat * 1.6 : i < len && !list[i] ? beat * 0.5 : beat; }, 0.8);
    const f = () => { raf.current = requestAnimationFrame(f); const n = player.current?.now() ?? -1; setAt(n < 0 ? -1 : n % turn); }; f();
  };
  const row = (key: string, label: string, text: string) => { const list = phrase(text); return <li key={key}><div><h3>{label}</h3><button className="btn small" aria-label={`${on === key ? 'Stop' : 'Play'} ${label.toLowerCase()}`} onClick={() => play(key, text)}>{on === key ? 'Stop' : 'Play'}</button></div><p className="swaras">{list.map((x, i) => (x === null ? <i key={i}>,</i> : <b key={i} className={on === key && at === i ? 'on' : ''}>{x.startsWith("'") ? <span className="lower">{x.slice(1)}</span> : x.endsWith("'") ? <span className="upper">{x.slice(0, -1)}</span> : x}<small>{PITCHES[(((PITCHES.indexOf(s.sa) + semitone(x)) % 12) + 12) % 12]}</small></b>))}</p>{on === key && at >= list.length && <em>Your turn</em>}</li>; };
  return <><Choice label="Raag" value={name} options={RAAGS.map((x) => x.name)} onChange={setName} />
    <div className="cols even"><section><div className="section-head"><h2>{r.name}</h2><small>{r.when}</small></div><ul className="phrases">{row('up', 'Aroh, going up', r.aroh)}{row('down', 'Avroh, coming down', r.avroh)}{row('catch', 'Pakad, its signature', r.pakad)}</ul><div className="pair"><Select label="Speed" value={slow} onChange={(x) => { hush(); setSlow(x); }} options={['Slow', 'Medium', 'Quick'].map((x) => [x, x])} /><SaPick /></div><label className="agree"><input type="checkbox" checked={answer} onChange={(e) => { hush(); setAnswer(e.target.checked); }} /><span>Leave a gap for me to sing it back</span></label><p className="hint">A dot below or above means the octave below or above. {LEGEND} These are common teaching phrases; your teacher’s version comes first.</p></section>
      <section><div className="section-head"><h2>Sing it</h2><div className="actions"><button className="btn" onClick={() => { if (s.playing) stopTanpura(); else { setSound({ first: r.first }); startTanpura(); } }}>{s.playing ? 'Stop tanpura' : `Tanpura with ${SARGAM[r.first === 'Ma' ? 5 : 7]}`}</button><ListenButton /></div></div><MicError />{s.listening ? <><Heard only={only} /><Trail only={only} /></> : <><p className="lead">Notes in {r.name}</p><ul className="scale">{SARGAM.map((x, i) => <li key={x} className={only.includes(i) ? 'in' : ''}><b>{x}</b><small>{PITCHES[(PITCHES.indexOf(s.sa) + i) % 12]}</small></li>)}</ul></>}</section></div></>;
}

// Ear training
const POOL: Record<string, number[]> = { Easy: [0, 4, 7, 12], Medium: [0, 2, 4, 5, 7, 9, 11, 12], Hard: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }, ROUND = 10, STEP: Record<string, number> = { Easy: 4, Medium: 2, Hard: 1 };
const noteAs = (n: number) => (n === 12 ? 'upper Sa' : SARGAM[n]);
export function EarTool() {
  const s = useSound(), past = useAll('earscore').sort((a, b) => b.updatedAt - a.updatedAt), [game, setGame] = useState<string>('Name the note'), [level, setLevel] = useState<string>('Easy'), [q, setQ] = useState<{ n: number; a: number; b: number } | null>(null), [right, setRight] = useState(0), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null), player = useRef<Player | null>(null), hold = useRef(0), quietUntil = useRef(0);
  const sound = (x: { a: number; b: number }) => { player.current?.stop(); const seq = game === 'Higher or lower' ? [x.a, x.b] : [0, x.b]; quietUntil.current = Date.now() + 2100; player.current = new Player((n, t, out) => { if (n >= seq.length) return null; note(t, out, hzOf(seq[n]), 0.8); return 0.95; }, 0.8); };
  const ask = (n: number) => { const pool = POOL[level], b = pool[Math.floor(Math.random() * pool.length)]; let a = 0, to = b; if (game === 'Higher or lower') { a = 2 + Math.floor(Math.random() * 8); to = a + (Math.random() < 0.5 ? -1 : 1) * STEP[level]; } if (game !== 'Higher or lower' && q?.b === b) return ask(n); const x = { n, a, b: to }; hold.current = 0; setSaid(null); setQ(x); sound(x); };
  const start = async () => { setRight(0); practising('ear', true); if (game === 'Sing it back' && !s.listening) { await listen(); if (!soundNow().listening) return practising('ear', false); } ask(1); };
  const finish = () => { create('earscore', { date: today(), game: game as any, level: level as any, right, of: ROUND }); player.current?.stop(); practising('ear', false); stopListening(); toast(`${right} out of ${ROUND}`); setQ(null); setSaid(null); };
  const mark = (ok: boolean, text: string) => { if (said) return; if (ok) setRight((x) => x + 1); setSaid({ ok, text }); };
  useEffect(() => { if (game !== 'Sing it back' || !q || said || !s.heard || Date.now() < quietUntil.current) return; const d = nearest(s.heard.hz, saHz(s.sa)); if (d.swara === q.b % 12 && Math.abs(d.off) <= 40) { if (++hold.current >= 14) mark(true, `That’s ${noteAs(q.b)}`); } else hold.current = Math.max(0, hold.current - 1); }, [s.heard]);
  useEffect(() => () => { player.current?.stop(); practising('ear', false); }, []);
  const bestOf = past.filter((x) => x.game === game && x.level === level), best = Math.max(0, ...bestOf.map((x) => x.right));
  return <div className="cols even"><section>{!q ? <><h2>Train your ear</h2><Choice label="Game" value={game} options={[...EAR_GAMES]} onChange={setGame} /><Choice label="Level" value={level} options={[...EAR_LEVELS]} onChange={setLevel} /><SaPick /><button className="btn solid big" onClick={() => void start()}>Start ten rounds</button><MicError /><p className="hint">{game === 'Name the note' ? 'You hear Sa, then another note. Say which it was.' : game === 'Higher or lower' ? `Two notes, ${STEP[level] === 1 ? 'one semitone' : `${STEP[level]} semitones`} apart. Was the second higher or lower?` : 'You hear Sa, then a note. Sing the note back and hold it, in any octave.'}</p></>
    : <><div className="section-head"><h2>Round {q.n} of {ROUND}</h2><small>{right} right</small></div><button className="btn" onClick={() => sound(q)}>Hear it again</button>
      {game === 'Name the note' && <div className="answers">{POOL[level].map((n) => <button key={n} className={`btn ${said && n === q.b ? 'solid' : ''}`} disabled={!!said} onClick={() => mark(n === q.b, n === q.b ? `Yes, ${noteAs(n)}` : `It was ${noteAs(q.b)}, not ${noteAs(n)}`)}>{n === 12 ? 'Upper Sa' : SARGAM[n]}</button>)}</div>}
      {game === 'Higher or lower' && <div className="answers">{['Higher', 'Lower'].map((x) => { const ok = (q.b > q.a) === (x === 'Higher'); return <button key={x} className={`btn ${said && ok ? 'solid' : ''}`} disabled={!!said} onClick={() => mark(ok, ok ? 'Yes' : `It was ${q.b > q.a ? 'higher' : 'lower'}`)}>{x}</button>; })}</div>}
      {game === 'Sing it back' && <><p className="lead">Sing it and hold for about half a second.</p><Heard />{!said && <button className="btn" onClick={() => mark(false, `It was ${noteAs(q.b)}`)}>Tell me</button>}</>}
      <p className={`said ${said ? (said.ok ? 'yes' : 'no') : ''}`} role="status">{said?.text}</p><div className="actions">{said && <button className="btn solid" onClick={() => (q.n >= ROUND ? finish() : ask(q.n + 1))}>{q.n >= ROUND ? 'See my score' : 'Next'}</button>}<button className="btn quiet" onClick={() => { player.current?.stop(); stopListening(); practising('ear', false); setQ(null); }}>Give up this set</button></div></>}</section>
    <section><h2>Your scores</h2>{bestOf.length > 0 && <p className="lead">Best at {game.toLowerCase()}, {level.toLowerCase()}: {best} out of {ROUND}.</p>}{past.length ? <ul className="figures">{past.slice(0, 10).map((x) => <li key={x.id}><span>{x.game}<small>{x.level}, {when(x.date)}</small></span><b>{x.right} of {x.of}</b></li>)}</ul> : <p className="empty">Finish ten rounds and your score lands here.</p>}</section></div>;
}

// Voice diary
const FEEL_TONE: Record<string, string> = { Fresh: 'c1', Fine: 'c4', Tired: 'c2', Hoarse: 'c3' };
export function useNudge() { const minutes = new Map(useAll('riyaz').map((r) => [r.date, r.minutes])), logs = useAll('voicelog'); return { minutes, logs, nudge: voiceNudge(minutes, logs, today()) }; }
/** Shown on Home and on Practice when her voice could do with a rest. */
export function RestNudge({ here }: { here?: boolean }) { const { nudge } = useNudge(); return nudge ? <section className={`notice rest-nudge ${nudge.tone}`}><p>{nudge.text}</p>{!here && <a className="btn" href="#/music/practice/diary">Open voice diary</a>}</section> : null; }
export function LongSession() { const s = useSound(); return s.long ? <section className="notice rest-nudge"><p>That was {s.long} minutes. Five minutes of cooling down?</p><div className="actions"><a className="btn solid" href="#/music/practice/cooldown">Cool down</a><button className="btn quiet" onClick={rested}>Not now</button></div></section> : null; }
export function Diary() {
  const { minutes, logs, nudge } = useNudge(), [day, setDay] = useState(today()), id = `voice-${day}`, log = useItem('voicelog', id), set = (p: object) => save('voicelog', id, { date: day, ...p }), by = new Map(logs.map((l) => [l.date, l])), days = Array.from({ length: 28 }, (_, i) => addDays(today(), i - 27)), top = Math.max(60, ...days.map((d) => minutes.get(d) ?? 0));
  const recent = logs.filter((l) => days.includes(l.date)), sleeps = recent.map((l) => l.slept).filter((x): x is number => x !== null), run = heavyRun(minutes, logs, today()), hoarse = hoarseDays(logs, today());
  return <><RestNudge here /><Stats items={[{ name: 'Practice, last 7 days', value: `${days.slice(-7).reduce((n, d) => n + (minutes.get(d) ?? 0), 0)} min` }, { name: 'Heavy days in a row', value: String(run), note: `${HEAVY} minutes or more, or a tired voice` }, { name: 'Sleep on days you noted it', value: sleeps.length ? `${Math.round((sleeps.reduce((a, b) => a + b, 0) / sleeps.length) * 10) / 10} h` : 'Not noted' }]} />
    <div className="cols even"><section><h2>{day === today() ? 'How’s your voice today?' : `Your voice ${when(day)}`}</h2><Choice hideLabel label="How your voice feels" value={log?.feel ?? ''} options={[...FEELS]} onChange={(feel) => set({ feel })} /><div className="pair"><Select label="Hours slept" value={log?.slept === null || log?.slept === undefined ? '' : String(log.slept)} onChange={(v) => set({ slept: v ? Number(v) : null })} options={[['', 'Not noted'], ...Array.from({ length: 21 }, (_, n): [string, string] => [String(2 + n / 2), `${2 + n / 2}`])]} /><Select label="Glasses of water" value={log?.water === null || log?.water === undefined ? '' : String(log.water)} onChange={(v) => set({ water: v ? Number(v) : null })} options={[['', 'Not noted'], ...Array.from({ length: 17 }, (_, n): [string, string] => [String(n), n === 16 ? '16 or more' : String(n)])]} /></div><Field label="Anything else" value={log?.note ?? ''} rows={2} onChange={(note) => set({ note })} placeholder="Long shoot, shouted at a match, a cold" /><Field label="Day" type="date" value={day} onChange={(d) => d && d <= today() && setDay(d)} /><p className="hint">Only you and other admins can see this. It’s a diary, not medical advice.{hoarse > 14 ? '' : ' If you’re hoarse for more than two weeks, see a doctor.'}</p></section>
      <section><h2>Last four weeks</h2><ol className="voice-days">{days.map((d) => { const l = by.get(d), m = minutes.get(d) ?? 0; return <li key={d}><button aria-label={`${fromIso(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}: ${m} minutes${l?.feel ? `, ${l.feel.toLowerCase()}` : ''}`} aria-pressed={d === day} onClick={() => setDay(d)}><span><i style={{ height: `${(m / top) * 100}%` }} /></span><u style={{ background: l?.feel ? `var(--${FEEL_TONE[l.feel]})` : undefined }} /></button></li>; })}</ol><div className="ends"><small>{fromIso(days[0]).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</small><small>Today</small></div><ul className="key">{FEELS.map((f) => <li key={f}><i style={{ background: `var(--${FEEL_TONE[f]})` }} />{f}</li>)}</ul><p className="hint">Bars are minutes of practice, the strip below is how your voice felt. Press a day to fill it in.</p></section></div></>;
}

// Songs
export const noteSung = (s: Pick<Song, 'id' | 'sung'>) => { const d = today(); if (!(s.sung ?? []).includes(d)) save('song', s.id, { sung: [...(s.sung ?? []), d].slice(-400) }); };
export function SingToday({ children }: { children?: ReactNode }) {
  const { edit } = useApp(), songs = useAll('song'), due = dueSongs(songs, today()), [n, setN] = useState(0), pick = due[n % Math.max(1, due.length)];
  if (!pick) return null;
  return <div className="pick"><p>Sing this today</p><button className="picked" onClick={() => edit('song', pick.song.id)}>{pick.song.title || 'Untitled song'}<small>{pick.why}{pick.song.sa ? `, Sa is ${pick.song.sa}` : ''}</small></button><div className="actions"><button className="btn" disabled={(pick.song.sung ?? []).includes(today())} onClick={() => { noteSung(pick.song); toast('Noted for today'); }}>I’ve sung it</button>{due.length > 1 && <button className="btn quiet" onClick={() => setN(n + 1)}>Another</button>}</div>{children}</div>;
}
