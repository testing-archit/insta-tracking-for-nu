import { useEffect, type ReactNode } from 'react';
import { Head } from '../App';
import { listen, PITCHES, setSound, startTanpura, stopListening, stopTanpura, useSound } from '../audio';
import { Diary, EarTool, Heard, LEGEND, LongSession, RaagTool, RestNudge, RhythmTool, SingToday, Sounding, ToolNav, Trail, WarmUp } from '../areas/singing-tools';
import { MatchTool, TrackTool } from '../areas/singing-track';
import { addDays, savePrefs, today, useAll, usePrefs } from '../store';
import { Choice, Select } from '../ui';

const TOOLS: Partial<Record<string, () => ReactNode>> = { warmup: () => <WarmUp />, cooldown: () => <WarmUp cool />, rhythm: RhythmTool, raag: RaagTool, ear: EarTool, match: MatchTool, track: TrackTool, diary: Diary };
export function Practice({ tabs, tool = '' }: { tabs: ReactNode; tool?: string }) {
  const s = useSound(), prefs = usePrefs(), days = new Map(useAll('riyaz').map((r) => [r.date, r.minutes]));
  useEffect(() => { if (!s.playing) setSound({ sa: s.sa === 'A' ? prefs.sa : s.sa }); return () => stopListening(); }, []);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6)), total = week.reduce((n, d) => n + (days.get(d) ?? 0), 0), Tool = TOOLS[tool], at = Tool ? tool : '';
  let streak = 0;
  for (let d = days.has(today()) ? today() : addDays(today(), -1); days.has(d); d = addDays(d, -1)) streak++;
  return (
    <>
      <Head>{total ? `${total} ${total === 1 ? 'minute' : 'minutes'} of practice this week${streak > 1 ? `, ${streak} days in a row` : ''}.` : 'Tanpura, pitch check and a practice log.'}</Head>{tabs}<ToolNav at={at === 'cooldown' ? 'warmup' : at} /><Sounding at={at} />{!at && <RestNudge />}{at !== 'warmup' && at !== 'cooldown' && <LongSession />}
      {Tool ? <Tool /> : <><SingToday />
      <div className="cols even"><section className="tanpura"><h2>Tanpura</h2><button className="btn solid big" onClick={() => (s.playing ? stopTanpura() : startTanpura())}>{s.playing ? 'Stop tanpura' : 'Start tanpura'}</button>
        <div className="pair"><Select label="Your Sa" value={s.sa} onChange={(sa) => { setSound({ sa }); savePrefs({ sa }); }} options={PITCHES.map((p) => [p, p])} /><div className="field"><label htmlFor="vol">Volume</label><input id="vol" type="range" min="0" max="1" step="0.02" value={s.volume} onChange={(e) => setSound({ volume: +e.target.value })} /></div></div>
        <Choice label="First string" value={s.first} options={['Pa', 'Ma', 'Ni']} onChange={(first) => setSound({ first })} /></section>
      <section><h2>Last seven days</h2><ol className="week">{week.map((d) => { const m = days.get(d) ?? 0; return <li key={d}><span style={{ height: `${Math.min(100, (m / 30) * 100)}%` }} /><b>{m || ''}</b><small>{new Date(`${d}T12:00`).toLocaleDateString('en-IN', { weekday: 'short' })}</small></li>; })}</ol><p className="hint">Minutes count while any of these tools is running.</p></section></div>
      <section><div className="section-head"><h2>See what you’re singing</h2><button className="btn solid" onClick={() => (s.listening ? stopListening() : void listen())}>{s.listening ? 'Stop listening' : 'Listen to me'}</button></div>
        {s.micError && <p className="error" role="alert">{s.micError}</p>}
        {s.listening ? <><Heard /><Trail /><p className="hint">{LEGEND}</p></> : <p className="lead">See the note you’re holding and whether it’s high or low. Wear earphones if the tanpura is on, or the app will hear that too. The sound stays on your phone.</p>}</section></>}
    </>
  );
}
