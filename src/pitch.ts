// Listens to a finished take on her device: how close held notes are, whether the tuning drifts, how steady the beat is.
import { yin } from './yin.ts';

export interface Check { seconds: number; held: number; inTune: number; lean: number; steady: number; drift: number | null; beat: { bpm: number; ms: number } | null; low: number; high: number; notes: { t: number; d: number; midi: number; off: number }[] }
export const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const noteName = (midi: number) => { const m = Math.round(midi); return `${NOTE[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`; };
export const midiOf = (hz: number) => 69 + 12 * Math.log2(hz / 440);
export const midiFrom = (name: string) => { const m = /^([A-G]#?)(\d)$/.exec(name); return m ? NOTE.indexOf(m[1]) + 12 * (Number(m[2]) + 1) : 0; };
export const NOTES = Array.from({ length: 37 }, (_, i) => noteName(48 + i)); // C3 to C6
const mid = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[s.length >> 1] ?? 0; };
/** Where her own tuning sits between two keys of a piano, from -50 to 50 cents, weighted by how long each note lasts. */
const tuning = (n: { midi: number; d: number }[]) => { let x = 0, y = 0; for (const k of n) { const a = (k.midi % 1) * 2 * Math.PI; x += Math.cos(a) * k.d; y += Math.sin(a) * k.d; } return (Math.atan2(y, x) / (2 * Math.PI)) * 100; };
const wrap50 = (c: number) => ((((c + 50) % 100) + 100) % 100) - 50;

export function judge(frames: { t: number; midi: number }[], hop: number, seconds: number): Check {
  // A held note: at least 0.16 s staying within about half a semitone of itself.
  const notes: { t: number; d: number; midi: number; wob: number }[] = [];
  let run: { t: number; midi: number }[] = [];
  const shut = () => { if (run.length * hop >= 0.16) { const m = mid(run.map((x) => x.midi)); notes.push({ t: run[0].t, d: run.length * hop, midi: m, wob: mid(run.map((x) => Math.abs(x.midi - m) * 100)) }); } run = []; };
  for (const f of frames) { if (run.length && (f.t - run.at(-1)!.t > hop * 2.5 || Math.abs(f.midi - mid(run.slice(-9).map((x) => x.midi))) > 0.55)) shut(); run.push(f); }
  shut();
  const held = notes.reduce((n, x) => n + x.d, 0), base = tuning(notes), offs = notes.map((x) => ({ ...x, off: wrap50(x.midi * 100 - base) })), weigh = (f: (x: (typeof offs)[number]) => number) => (held ? offs.reduce((n, x) => n + f(x) * x.d, 0) / held : 0);
  const part = (a: number, b: number) => notes.filter((x) => x.t >= seconds * a && x.t < seconds * b), first = part(0, 0.34), last = part(0.66, 1.01), enough = (v: typeof notes) => v.length >= 6;
  // Beat: the pulse that note starts line up with best. Only reported when they clearly do.
  const starts = notes.map((x) => x.t); let best = { r: 0, T: 0 };
  if (starts.length >= 16) for (let T = 0.3; T <= 0.75; T += 0.002) { let x = 0, y = 0; for (const s of starts) { x += Math.cos((2 * Math.PI * s) / T); y += Math.sin((2 * Math.PI * s) / T); } const r = Math.hypot(x, y) / starts.length; if (r > best.r) best = { r, T }; }
  const sorted = [...notes].sort((a, b) => a.midi - b.midi);
  return { seconds, held, inTune: weigh((x) => (Math.abs(x.off) <= 20 ? 1 : 0)), lean: weigh((x) => x.off), steady: weigh((x) => x.wob), drift: enough(first) && enough(last) ? wrap50(tuning(last) - tuning(first)) : null, beat: best.r > 0.6 ? { bpm: 60 / best.T, ms: ((Math.sqrt(-2 * Math.log(best.r)) * best.T) / (2 * Math.PI)) * 1000 } : null, low: sorted[Math.floor(sorted.length * 0.03)]?.midi ?? 0, high: sorted[Math.max(0, Math.ceil(sorted.length * 0.97) - 1)]?.midi ?? 0, notes: offs };
}
export interface Trace { frames: { t: number; midi: number }[]; hop: number; seconds: number }
const traced = new Map<string, Promise<Trace>>(), done = new Map<string, Promise<Check>>();
/** The pitch of a recording all the way through, worked out once and kept. */
export function trace(url: string, progress?: (n: number) => void): Promise<Trace> {
  const kept = traced.get(url); if (kept) return kept;
  const work = (async () => {
    const res = await fetch(url); if (!res.ok) throw new Error('That recording could not be opened.');
    const audio = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await res.arrayBuffer()).catch(() => { throw new Error('This browser can’t read the sound in that file. Try Chrome, or upload it as MP3 or M4A.'); });
    const sr = audio.sampleRate, mono = new Float32Array(audio.length); for (let c = 0; c < audio.numberOfChannels; c++) { const d = audio.getChannelData(c); for (let i = 0; i < d.length; i++) mono[i] += d[i] / audio.numberOfChannels; }
    const seconds = audio.duration, hop = Math.max(0.02, seconds / 9000), frames: { t: number; midi: number }[] = []; let beat = performance.now();
    for (let t = 0; (t + hop) * sr + 2048 < mono.length; t += hop) { const at = Math.floor(t * sr), hz = yin(mono.subarray(at, at + 2048), sr); if (hz) frames.push({ t, midi: midiOf(hz) }); if (performance.now() - beat > 40) { progress?.(t / seconds); await new Promise((r) => setTimeout(r)); beat = performance.now(); } }
    return { frames, hop, seconds };
  })();
  traced.set(url, work); work.catch(() => traced.delete(url)); return work;
}
export function analyse(url: string, progress?: (n: number) => void): Promise<Check> {
  const kept = done.get(url); if (kept) return kept;
  const work = trace(url, progress).then(({ frames, hop, seconds }) => { const got = judge(frames, hop, seconds); if (got.notes.length < 5) throw new Error('Not enough clear singing was heard. It works best on one voice without loud backing music.'); return got; });
  done.set(url, work); work.catch(() => done.delete(url)); return work;
}
const cents = (n: number) => `${Math.round(Math.abs(n))} cents`;
export function inWords(c: Check): { name: string; value: string; note: string }[] {
  return [
    { name: 'Held notes in tune', value: `${Math.round(c.inTune * 100)}%`, note: 'within a fifth of a semitone of your own tuning' },
    { name: 'Steadiness', value: c.steady < 9 ? 'Very steady' : c.steady < 17 ? 'Steady' : 'Moves a lot', note: `held notes move about ${cents(c.steady)}. Vibrato counts as movement` },
    { name: 'Tuning drift', value: c.drift === null ? 'Too short to tell' : Math.abs(c.drift) < 12 ? 'Holds' : c.drift < 0 ? 'Goes flat' : 'Goes sharp', note: c.drift === null ? 'needs more singing at the start and end' : `${cents(c.drift)} between the start and the end` },
    { name: 'Timing', value: c.beat ? (c.beat.ms < 35 ? 'Tight' : c.beat.ms < 65 ? 'Fairly even' : 'Loose') : 'No clear beat', note: c.beat ? `notes land about ${Math.round(c.beat.ms)} thousandths of a second off a steady pulse. A rough guide` : 'free singing has none, and that’s fine' },
    { name: 'Lowest to highest', value: `${noteName(c.low)} to ${noteName(c.high)}`, note: 'leaving out one-off notes' },
  ];
}
