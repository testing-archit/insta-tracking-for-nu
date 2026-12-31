import { useEffect, useRef, type ReactNode } from 'react';
import { Head } from '../App';
import { centsOf, listen, PITCHES, setSound, startTanpura, stopListening, stopTanpura, SWARAS, trail, useSound } from '../audio';
import { addDays, savePrefs, today, useAll, usePrefs } from '../store';
import { ink, useDark } from '../areas/everyday-look';
import { Choice, Select } from '../ui';

function Trail() {
  const ref = useRef<HTMLCanvasElement>(null), dark = useDark();
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d')!, [name, rule, voice] = ['ink', 'well', 'c1'].map(ink);
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const w = cv.clientWidth, h = cv.clientHeight, dpr = devicePixelRatio || 1;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      const y = (c: number) => h - 16 - (c / 1200) * (h - 32);
      g.font = '600 13px "Host Grotesk Variable"'; g.textBaseline = 'middle';
      for (const s of [...SWARAS.filter((x) => Number.isInteger(x.key)), { name: 'Sa', ratio: 2 }]) { const at = y(centsOf(s.ratio)); g.fillStyle = name; g.fillText(s.name, 4, at + 1); g.fillStyle = rule; g.fillRect(34, at, w - 34, 1); }
      g.strokeStyle = voice; g.lineWidth = 4; g.lineJoin = g.lineCap = 'round'; g.beginPath();
      let prev: number | null = null;
      trail.forEach((c, i) => { const x = 38 + (i / 239) * (w - 46); if (c === null) { prev = null; return; } if (prev === null || Math.abs(c - prev) > 350) g.moveTo(x, y(c)); else g.lineTo(x, y(c)); prev = c; });
      g.stroke();
    };
    draw(); return () => cancelAnimationFrame(raf);
  }, [dark]);
  return <canvas ref={ref} className="trail" aria-hidden="true" />;
}
export function Practice({ tabs }: { tabs: ReactNode }) {
  const s = useSound(), prefs = usePrefs(), days = new Map(useAll('riyaz').map((r) => [r.date, r.minutes]));
  useEffect(() => { if (!s.playing) setSound({ sa: s.sa === 'A' ? prefs.sa : s.sa }); return () => stopListening(); }, []);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6)), total = week.reduce((n, d) => n + (days.get(d) ?? 0), 0), sw = s.heard && SWARAS[s.heard.swara], off = s.heard?.off ?? 0;
  let streak = 0;
  for (let d = days.has(today()) ? today() : addDays(today(), -1); days.has(d); d = addDays(d, -1)) streak++;
  return (
    <>
      <Head>{total ? `${total} ${total === 1 ? 'minute' : 'minutes'} of practice this week${streak > 1 ? `, ${streak} days in a row` : ''}.` : 'Tanpura, pitch check and a practice log.'}</Head>{tabs}
      <div className="cols even"><section className="tanpura"><h2>Tanpura</h2><button className="btn solid big" onClick={() => (s.playing ? stopTanpura() : startTanpura())}>{s.playing ? 'Stop tanpura' : 'Start tanpura'}</button>
        <div className="pair"><Select label="Your Sa" value={s.sa} onChange={(sa) => { setSound({ sa }); savePrefs({ sa }); }} options={PITCHES.map((p) => [p, p])} /><div className="field"><label htmlFor="vol">Volume</label><input id="vol" type="range" min="0" max="1" step="0.02" value={s.volume} onChange={(e) => setSound({ volume: +e.target.value })} /></div></div>
        <Choice label="First string" value={s.first} options={['Pa', 'Ma', 'Ni']} onChange={(first) => setSound({ first })} /></section>
      <section><h2>Last seven days</h2><ol className="week">{week.map((d) => { const m = days.get(d) ?? 0; return <li key={d}><span style={{ height: `${Math.min(100, (m / 30) * 100)}%` }} /><b>{m || ''}</b><small>{new Date(`${d}T12:00`).toLocaleDateString('en-IN', { weekday: 'short' })}</small></li>; })}</ol><p className="hint">Minutes count while the tanpura or listening is on.</p></section></div>
      <section><div className="section-head"><h2>See what you’re singing</h2><button className="btn solid" onClick={() => (s.listening ? stopListening() : void listen())}>{s.listening ? 'Stop listening' : 'Listen to me'}</button></div>
        {s.micError && <p className="error" role="alert">{s.micError}</p>}
        {s.listening ? <><div className="heard"><span>{sw ? sw.name : ''}</span><p>{sw ? <>{Math.abs(off) <= 15 ? 'Right on it' : off < 0 ? 'A little low' : 'A little high'}</> : 'Sing a note and hold it.'}</p></div><Trail /></> : <p className="lead">See the note you’re holding and whether it’s high or low. Wear earphones if the tanpura is on, or the app will hear that too. The sound stays on your phone.</p>}</section>
    </>
  );
}
