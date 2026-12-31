// New Year on Home, a short burst of confetti for real wins, and the switch for all of it.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { clock, firstName, season, wins, type Seen } from '../../shared/areas/celebrate';
import { useGet } from '../api';
import { useAll, useMe, useSynced } from '../store';
import { Switch, toast } from '../ui';
import { byItself, isCalm, isOn, setOn, useOn } from './celebrate-motion';
import { play } from './celebrate-sky';
import { Film, Lanterns, WishOpen } from './newyear';


/** The time. Tests can put their own clock here. */
const now = () => (window as any).avniNow?.() ?? Date.now();
const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } };
const keep = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full: it may play twice */ } };
/** Typing, reading a letter or in a panel: the party waits. */
const busy = () => document.hidden || !!document.querySelector('dialog[open], main .letter') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');

const PLAYED = 'avni-newyear', LASTS = 13_000;
type Scene = { year: number; from: number };

/** Over everything until she taps, presses Escape, or it ends. */
function Party({ year, from, name, onDone }: Scene & { name: string; onDone: (skipped: boolean) => void }) {
  const box = useRef<HTMLDialogElement>(null), sky = useRef<HTMLCanvasElement>(null), done = useRef(onDone), opened = useRef(performance.now()), [count, setCount] = useState(from), [out, setOut] = useState(false), skipped = useRef(false), still = isCalm();
  done.current = onDone;
  const skip = () => { skipped.current = true; setOut(true); };
  const close = () => { if (performance.now() - opened.current > 350) setOut(true); }; // a tap already on its way doesn't count
  useEffect(() => { const d = box.current!; d.showModal(); d.focus(); return () => d.close(); }, []);
  useEffect(() => { if (!count) return; const t = setTimeout(() => setCount(count - 1), 1000); return () => clearTimeout(t); }, [count]);
  useEffect(() => {
    if (count) return;
    const stop = still ? undefined : play(sky.current!, { rain: innerWidth < 700 ? 230 : 430, rainFor: LASTS - 5000, fireworks: LASTS - 4000 }), t = setTimeout(() => setOut(true), LASTS);
    return () => { clearTimeout(t); stop?.(); };
  }, [count === 0]);
  useEffect(() => { if (!out) return; const t = setTimeout(() => done.current(skipped.current), still ? 0 : 260); return () => clearTimeout(t); }, [out]);
  const hello = `Happy New Year${name ? `, ${name}` : ''}`; let n = 0;
  return <dialog ref={box} tabIndex={-1} className={`party${out ? ' out' : ''}`} aria-label={hello} onCancel={(e) => { e.preventDefault(); skip(); }} onClick={close}>
    {!still && <canvas ref={sky} aria-hidden="true" />}
    {count > 0 ? <p key={count} className="party-count" role="timer">{count}</p> : <div className="party-in">
      <p className="party-year" aria-label={String(year)}>{[...String(year)].map((d, i) => { const was = String(year - 1)[i]; return <span key={i} aria-hidden="true">{was === d ? <b>{d}</b> : <b className="roll"><i>{was}</i><i>{d}</i></b>}</span>; })}</p>
      <h2 aria-label={hello}>{hello.split(' ').map((w, i) => <span key={i} className="word" aria-hidden="true">{[...w].map((c, k) => <span key={k} style={{ '--n': n++ } as CSSProperties}>{c}</span>)}</span>)}</h2>
    </div>}
    <button className="party-close" onClick={(e) => { e.stopPropagation(); skip(); }}>Close</button>
  </dialog>;
}

const SPECKS = Array.from({ length: 16 }, (_, i) => ({ '--x': `${(i * 61 + 7) % 100}%`, '--y': `${(i * 37 + 11) % 100}%`, '--d': `${-((i * 1.37) % 6)}s`, '--s': `${5 + (i % 4)}s`, '--c': `var(--c${(i % 5) + 1})` }) as CSSProperties);
/** At the top of Home from the evening of 31 December to 7 January. */
export function NewYear() {
  const me = useMe(), on = useOn(), [at, setAt] = useState(now), [scene, setScene] = useState<Scene | null>(null), [film, setFilm] = useState(0), s = season(at), counting = s?.phase === 'countdown', year = s?.year ?? 0;
  useEffect(() => {
    // Every second near midnight or while the party waits for its moment, otherwise once a minute.
    const waiting = !!s && on && byItself() && read<number>(PLAYED) !== year, t = setInterval(() => setAt(now()), counting || waiting ? 1000 : 60_000);
    if (waiting && me && !scene && !film && !busy()) {
      if (s.phase === 'new') { keep(PLAYED, year); setScene({ year, from: 0 }); }
      else if (s.left <= 10_000 && s.left > 900) { keep(PLAYED, year); setScene({ year, from: Math.ceil(s.left / 1000) }); }
    }
    return () => clearInterval(t);
  }, [at, on, me, scene, film, counting]);
  if (!s) return null;
  const name = firstName(me?.name), [h, m, sec] = counting ? clock(s.left) : ['', '', ''];
  return <>
    {on && <section className={`festive noprint ${s.phase}`} aria-label={counting ? `Counting down to ${year}` : 'Happy New Year'}>
      <div className="specks" aria-hidden="true">{SPECKS.map((x, i) => <i key={i} style={x} />)}</div>
      {counting ? <><p><b>{year}</b> begins in</p><p className="festive-clock" role="timer" aria-label={`${Number(h)} hours ${Number(m)} minutes`}>{[[h, 'hr'], [m, 'min'], [sec, 'sec']].map(([v, u]) => <span key={u} aria-hidden="true"><b key={v}>{v}</b><small>{u}</small></span>)}</p></>
        : <><p><b>{year}</b> Happy New Year{name && `, ${name}`}</p><span className="festive-acts">{me?.owner && <button className="btn small" onClick={() => setFilm(year)}>Your {year - 1}</button>}{me?.owner && <Lanterns />}<button className="btn small" onClick={() => setScene({ year, from: 0 })}>Play it again</button></span></>}
      {me?.owner && <WishOpen />}
    </section>}
    {scene && <Party {...scene} name={name} onDone={(skipped) => { setScene(null); if (me?.owner && !skipped) setFilm(year); }} />}
    {film > 0 && <Film year={film} name={name} onDone={() => setFilm(0)} />}
  </>;
}

let flying = false;
/** One small pop over whatever is open. It never catches a tap, and takes itself away. */
export function confetti() {
  if (flying || !isOn() || isCalm() || document.hidden) return;
  const c = document.createElement('canvas'); c.className = 'pop'; c.setAttribute('aria-hidden', 'true'); c.popover = 'manual'; document.body.append(c); c.showPopover?.(); flying = true;
  const end = () => { if (!c.isConnected) return; flying = false; c.remove(); }, stop = play(c, { pop: true, onEnd: end }); setTimeout(() => { stop(); end(); }, 4000);
}
const SEEN = 'avni-wins';
/** Watches her records for a post going up, a deal paid, a goal reached or a round number, each marked once on this device. */
export function Wins() {
  const me = useMe(), synced = useSynced(), projects = useAll('project'), deals = useAll('deal'), goals = useAll('goal'), ig = useGet<{ profile: { followers: number | null } | null }>(me ? '/api/instagram/overview' : null, () => 5 * 60_000).data, followers = ig?.profile?.followers ?? null;
  useEffect(() => {
    if (!me || !synced) return;
    const key = `${SEEN}-${me.id}`, was = read<Seen>(key), got = wins(was, {
      posts: projects.filter((p) => p.stage === 'Published' && !p.sample).map((p) => ({ id: p.id, title: p.title, day: p.publishedOn })),
      paid: deals.filter((d) => !d.sample && d.pay === 'Money' && (d.stage === 'Paid' || (d.payments.length > 0 && d.payments.every((p) => p.paidOn)))).map((d) => ({ id: d.id, title: d.brand, day: d.paidOn || d.payments.map((p) => p.paidOn).sort().at(-1) || '' })),
      goals: goals.map((g) => ({ id: g.id, target: Number(g.target), from: g.from })), followers,
    }, now());
    if (JSON.stringify(got.seen) !== JSON.stringify(was)) keep(key, got.seen);
    if (!got.wins.length || !isOn()) return;
    confetti(); toast(got.wins.length > 1 ? `${got.wins[0].text}, and ${got.wins.length - 1} more` : got.wins[0].text);
  }, [me?.id, synced, projects, deals, goals, followers]);
  return null;
}
export const MotionSwitch = () => <Switch label="Celebrations and motion" hint="Confetti, the New Year party and movement on screen, on this device" on={useOn()} onChange={setOn} />;
