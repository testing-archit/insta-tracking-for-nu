// Starting values, lists and sums for this area, used by both sides. No zod in here: it would end up in the browser.
import type { Access } from '../access.ts';

/** What a new record of each new kind starts with. */
export const blank = {
  voicelog: { date: '', feel: '', slept: null, water: null, note: '' },
  earscore: { date: '', game: 'Name the note', level: 'Easy', right: 0, of: 10 },
};
/** Starting values for the fields added to kinds that already existed. The same names as in singing.schema.ts. */
export const extra = {
  idea: {},
  project: {},
  song: { sung: [] as string[], marks: [] as LyricMark[], lineNotes: [] as LineNote[] },
  take: { loops: [] as Loop[], backingId: '', backingKey: 0, heard: null },
  deal: {},
  invoice: {},
  metric: {},
  posttag: {},
  experiment: {},
  todo: {},
  setlist: {},
  original: {},
  goal: {},
  money: {},
  contract: {},
  collab: {},
  shootday: {},
  riyaz: {},
  kit: {},
  prefs: {},
};
/** New kinds only some people may see. */
// How her voice feels is personal, so only admins get it: a member would need every switch on.
export const behind: Partial<Record<Access, string[]>> = { post: ['voicelog'], inbox: ['voicelog'], money: ['voicelog'], agents: ['voicelog'] };

export const FEELS = ['Fresh', 'Fine', 'Tired', 'Hoarse'] as const;
export const EAR_GAMES = ['Name the note', 'Higher or lower', 'Sing it back'] as const;
export const EAR_LEVELS = ['Easy', 'Medium', 'Hard'] as const;
export const MARKS = ['Breath', 'Lean on it', 'Hold', 'Softer'] as const;
export interface LyricMark { id: string; line: string; n: number; word: number; kind: (typeof MARKS)[number] }
export interface LineNote { id: string; line: string; n: number; text: string }
export interface Loop { id: string; start: number; end: number; label: string }

// Notes. Small letters are the lower form of a note, except ma, where Ma is the raised one.
export const SARGAM = ['Sa', 're', 'Re', 'ga', 'Ga', 'ma', 'Ma', 'Pa', 'dha', 'Dha', 'ni', 'Ni'] as const;
/** "'Ni" is in the octave below, "Sa'" in the octave above. Gives semitones from Sa. */
export function semitone(token: string): number {
  const m = /^('?)([A-Za-z]+)('?)$/.exec(token), i = m ? (SARGAM as readonly string[]).indexOf(m[2]) : -1;
  if (i < 0) throw new Error(`Not a note: ${token}`);
  return i - (m![1] ? 12 : 0) + (m![3] ? 12 : 0);
}
/** Just intonation from Sa, so notes agree with the tanpura. */
const PURE = [1, 16 / 15, 9 / 8, 6 / 5, 5 / 4, 4 / 3, 45 / 32, 3 / 2, 8 / 5, 5 / 3, 9 / 5, 15 / 8];
export const ratioOf = (semi: number) => PURE[((semi % 12) + 12) % 12] * 2 ** Math.floor(semi / 12);

export interface Raag { name: string; when: string; aroh: string; avroh: string; pakad: string; first: 'Pa' | 'Ma' }
export const RAAGS: Raag[] = [
  { name: 'Bhoopali', when: 'Evening', aroh: "Sa Re Ga Pa Dha Sa'", avroh: "Sa' Dha Pa Ga Re Sa", pakad: "Ga Re Sa 'Dha, Sa Re Ga, Pa Ga, Dha Pa Ga Re Sa", first: 'Pa' },
  { name: 'Yaman', when: 'Early evening', aroh: "'Ni Re Ga Ma Dha Ni Sa'", avroh: "Sa' Ni Dha Pa Ma Ga Re Sa", pakad: "'Ni Re Ga Re, 'Ni Re Sa", first: 'Pa' },
  { name: 'Bhairav', when: 'Early morning', aroh: "Sa re Ga ma Pa dha Ni Sa'", avroh: "Sa' Ni dha Pa ma Ga re Sa", pakad: 'Ga ma dha dha Pa, Ga ma re re Sa', first: 'Pa' },
  { name: 'Bhairavi', when: 'Morning', aroh: "Sa re ga ma Pa dha ni Sa'", avroh: "Sa' ni dha Pa ma ga re Sa", pakad: "ma ga, Sa re Sa, 'dha 'ni Sa", first: 'Pa' },
  { name: 'Kafi', when: 'Night', aroh: "Sa Re ga ma Pa Dha ni Sa'", avroh: "Sa' ni Dha Pa ma ga Re Sa", pakad: 'Sa Sa Re Re ga ga ma ma Pa', first: 'Pa' },
  { name: 'Khamaj', when: 'Night', aroh: "Sa Ga ma Pa Dha Ni Sa'", avroh: "Sa' ni Dha Pa ma Ga Re Sa", pakad: 'ni Dha, ma Pa Dha, ma Ga', first: 'Pa' },
  { name: 'Des', when: 'Night', aroh: "Sa Re ma Pa Ni Sa'", avroh: "Sa' ni Dha Pa ma Ga Re Ga Sa", pakad: 'Re ma Pa, ni Dha Pa, Pa Dha Pa ma, Ga Re Ga Sa', first: 'Pa' },
  { name: 'Durga', when: 'Night', aroh: "Sa Re ma Pa Dha Sa'", avroh: "Sa' Dha Pa ma Re Sa", pakad: "ma Pa Dha, ma Re, 'Dha Sa", first: 'Pa' },
  { name: 'Malkauns', when: 'Late night', aroh: "Sa ga ma dha ni Sa'", avroh: "Sa' ni dha ma ga Sa", pakad: "'dha 'ni Sa ma, ga ma ga Sa", first: 'Ma' },
];
/** A phrase as notes, with null where there is a breath. */
export const phrase = (text: string): (string | null)[] => text.split(',').flatMap((p, i) => [...(i ? [null] : []), ...p.trim().split(/\s+/)]);
/** Which of the twelve notes a raag uses. */
export const notesOf = (r: Raag) => [...new Set([r.aroh, r.avroh, r.pakad].flatMap((x) => phrase(x)).filter((x): x is string => !!x).map((x) => (semitone(x) + 24) % 12))].sort((a, b) => a - b);

// Taals: the plain theka of each, in its own divisions.
export interface Taal { name: string; groups: number[]; bols: string[]; claps: string[] }
export const TAALS: Taal[] = [
  { name: 'Teentaal', groups: [4, 4, 4, 4], claps: ['Sam', 'Tali', 'Khali', 'Tali'], bols: 'Dha Dhin Dhin Dha Dha Dhin Dhin Dha Dha Tin Tin Ta Ta Dhin Dhin Dha'.split(' ') },
  { name: 'Keherwa', groups: [4, 4], claps: ['Sam', 'Khali'], bols: 'Dha Ge Na Ti Na Ka Dhi Na'.split(' ') },
  { name: 'Dadra', groups: [3, 3], claps: ['Sam', 'Khali'], bols: 'Dha Dhi Na Dha Tu Na'.split(' ') },
  { name: 'Rupak', groups: [3, 2, 2], claps: ['Sam, khali', 'Tali', 'Tali'], bols: 'Tin Tin Na Dhin Na Dhin Na'.split(' ') },
  { name: 'Jhaptaal', groups: [2, 3, 2, 3], claps: ['Sam', 'Tali', 'Khali', 'Tali'], bols: 'Dhi Na Dhi Dhi Na Ti Na Dhi Dhi Na'.split(' ') },
];
/** What each stroke is made of: the small drum, the big drum, or both. */
export const STROKES: Record<string, { small?: 'edge' | 'open' | 'dull' | 'full'; big?: 'open' | 'shut' }> = {
  Dha: { small: 'edge', big: 'open' }, Dhin: { small: 'open', big: 'open' }, Dhi: { small: 'open', big: 'open' }, Na: { small: 'edge' }, Ta: { small: 'edge' }, Tin: { small: 'open' }, Ti: { small: 'dull' }, Tu: { small: 'full' }, Ge: { big: 'open' }, Ka: { big: 'shut' },
};
/** Beats a minute from the times of her taps, or null until there are enough. */
export function tapTempo(taps: number[]): number | null {
  const last = taps.slice(-6), gaps = last.slice(1).map((t, i) => t - last[i]).filter((g) => g < 2000).sort((a, b) => a - b);
  return gaps.length < 2 ? null : Math.min(240, Math.max(30, Math.round(60_000 / gaps[gaps.length >> 1])));
}

// Warm-ups and cool-downs
export interface Step { name: string; how: string; seconds: number; notes?: number[]; beat?: number; glide?: boolean; rise?: number }
const S = {
  loosen: { name: 'Loosen up', how: 'Roll your shoulders, drop your jaw, yawn gently.' },
  breath: { name: 'Breathe low', how: 'In for four, out on a long “sss” for eight. Shoulders stay down.' },
  hum: { name: 'Hum', how: 'Lips closed, quiet. Feel it buzz around your nose.', notes: [0, 2, 4, 2, 0], beat: 0.7, rise: 4 },
  trill: { name: 'Lip trills', how: 'Slide up and back on a lip trill. If your lips won’t, roll an “rrr”.', notes: [0, 7, 0], beat: 1.2, glide: true, rise: 5 },
  five: { name: 'Five notes on “aa”', how: 'Easy volume, joined together.', notes: [0, 2, 4, 5, 7, 5, 4, 2, 0], beat: 0.45, rise: 6 },
  sargam: { name: 'Sargam, up and down', how: 'Sa Re Ga ma Pa Dha Ni Sa, then back. Say each name clearly.', notes: [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0], beat: 0.55, rise: 2 },
  jump: { name: 'Bigger steps', how: 'Sa Ga Pa Sa on “no”. Keep the top one light.', notes: [0, 4, 7, 12, 7, 4, 0], beat: 0.5, rise: 5 },
  quick: { name: 'Quick runs', how: 'Light and even. Slow down if notes smudge.', notes: [0, 2, 4, 2, 4, 5, 4, 5, 7, 5, 4, 2, 0], beat: 0.24, rise: 5 },
  sighs: { name: 'Sighing slides', how: 'Slide down from an easy note, like a sigh. Never push.', notes: [7, 0], beat: 1.4, glide: true, rise: 0 },
  low: { name: 'Quiet low hum', how: 'Small, soft hums around Sa.', notes: [4, 2, 0], beat: 0.9, rise: 0 },
  ready: { name: 'Sip and settle', how: 'Some water, one slow breath, then your first song.' },
  still: { name: 'Quiet minute', how: 'No talking, no whispering. Sip some water.' },
} satisfies Record<string, Omit<Step, 'seconds'>>;
const plan = (list: [keyof typeof S, number][]): Step[] => list.map(([k, seconds]) => ({ ...S[k], seconds }));
export const WARMUPS: Record<string, Step[]> = {
  5: plan([['breath', 45], ['hum', 75], ['trill', 75], ['five', 85], ['ready', 20]]),
  10: plan([['loosen', 40], ['breath', 60], ['hum', 100], ['trill', 100], ['five', 130], ['sargam', 140], ['ready', 30]]),
  15: plan([['loosen', 60], ['breath', 75], ['hum', 120], ['trill', 120], ['five', 135], ['sargam', 150], ['jump', 105], ['quick', 105], ['ready', 30]]),
};
export const COOLDOWN = plan([['trill', 70], ['sighs', 70], ['low', 100], ['still', 60]]);
/** Where a guided pattern starts on each round: up a semitone at a time, then back down, never above what she can reach easily. */
export function lift(round: number, step: Step, room = 12): number { const top = Math.max(0, Math.min(step.rise ?? 0, Math.floor(room - Math.max(0, ...(step.notes ?? []))))); if (!top) return 0; const x = round % (top * 2); return x <= top ? x : top * 2 - x; }

// Voice diary
export const HEAVY = 45, LONG = 30;
const DAY = 864e5, back = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) - n * DAY).toISOString().slice(0, 10);
interface Log { date: string; feel: string }
/** How many days in a row, up to today or yesterday, were long or left her voice tired. */
export function heavyRun(minutes: Map<string, number>, logs: Log[], today: string) {
  const feel = new Map(logs.map((l) => [l.date, l.feel])), heavy = (d: string) => (minutes.get(d) ?? 0) >= HEAVY || ['Tired', 'Hoarse'].includes(feel.get(d) ?? '');
  let n = 0; for (let d = heavy(today) ? today : back(today, 1); heavy(d); d = back(d, 1)) n++;
  return n;
}
/** Days from the first to the last of an unbroken run of hoarse entries. A gap of four days or a better day ends it. */
export function hoarseDays(logs: Log[], today: string) {
  const list = logs.filter((l) => l.feel && l.date <= today).sort((a, b) => b.date.localeCompare(a.date)); let end = '', start = '';
  for (const l of list) { if (l.feel !== 'Hoarse' || (Date.parse(start || today) - Date.parse(l.date)) / DAY > 4) break; end ||= l.date; start = l.date; }
  return end ? (Date.parse(end) - Date.parse(start)) / DAY + 1 : 0;
}
export function voiceNudge(minutes: Map<string, number>, logs: Log[], today: string): { tone: 'rest' | 'doctor'; text: string } | null {
  const hoarse = hoarseDays(logs, today), run = heavyRun(minutes, logs, today);
  if (hoarse > 14) return { tone: 'doctor', text: `You’ve noted a hoarse voice for ${hoarse} days. Past two weeks, it’s worth having a doctor look.` };
  if (logs.some((l) => l.date === today && l.feel === 'Hoarse')) return { tone: 'rest', text: 'You’re hoarse today. A quiet day might help more than practice.' };
  return run >= 3 ? { tone: 'rest', text: `${run} heavy days in a row for your voice. Could today or tomorrow be a light one?` } : null;
}

// What to sing today
interface SongLike { id: string; title: string; stage: string; sung: string[] }
/** Songs she knows or is learning, the longest unsung first. Songs being learnt come round a little sooner. */
export function dueSongs<T extends SongLike>(songs: T[], today: string): { song: T; why: string }[] {
  const known = songs.filter((s) => s.stage !== 'Want to learn');
  return (known.length ? known : songs).map((song) => { const last = [...(song.sung ?? [])].sort().at(-1), gap = last ? Math.round((Date.parse(today) - Date.parse(last)) / DAY) : null; return { song, gap, score: (gap ?? 45) * (song.stage === 'Learning' ? 1.5 : 1) }; })
    .sort((a, b) => b.score - a.score || a.song.title.localeCompare(b.song.title)).map(({ song, gap }) => ({ song, why: gap === null ? 'No practice noted yet' : gap === 0 ? 'Sung today' : gap === 1 ? 'Last sung yesterday' : `Not sung for ${gap} days` }));
}

// Lyrics with marks. A line is known by its words and which repeat of it this is, so editing one line leaves the others alone.
export function lyricLines(text: string) { const seen = new Map<string, number>(); return text.split('\n').map((raw) => { const line = raw.trim().slice(0, 1000), n = seen.get(line) ?? 0; seen.set(line, n + 1); return { line, n, words: line ? line.split(/\s+/) : [] }; }); }
/** For the prompter: a breath is ∨, leaning on a word is CAPITALS, a held word trails off, a softer one sits in brackets. */
export function markedText(text: string, marks: LyricMark[], notes: LineNote[] = []) {
  return lyricLines(text).map(({ line, n, words }) => {
    const has = (word: number, kind: string) => marks.some((m) => m.line === line && m.n === n && m.word === word && m.kind === kind), note = line && notes.find((x) => x.line === line && x.n === n)?.text;
    return words.map((w, i) => { let x = w; if (has(i, 'Lean on it')) x = x.toUpperCase(); if (has(i, 'Hold')) x += '…'; if (has(i, 'Softer')) x = `(${x})`; if (has(i, 'Breath')) x += ' ∨'; return x; }).join(' ') + (note ? `\n[${note}]` : '');
  }).join('\n');
}

// Matching a reference
export interface Frame { t: number; midi: number }
/** Distance in cents between two notes, whichever octave each is in. */
export const apart = (a: number, b: number) => ((((a - b) * 100 + 600) % 1200) + 1200) % 1200 - 600;
/** How much of her singing sat within half a semitone of the reference, allowing for a steady delay. Null if there was too little to compare. */
export function matchScore(reference: Frame[], mine: Frame[]): { hit: number; lean: number; lag: number; n: number } | null {
  const at = new Map<number, number>(); for (const f of reference) at.set(Math.round(f.t * 25), f.midi);
  let best: { hit: number; lean: number; lag: number; n: number } | null = null;
  for (let lag = 0; lag <= 0.41; lag += 0.04) {
    let n = 0, hit = 0; const off: number[] = [];
    for (const f of mine) { const k = Math.round((f.t - lag) * 25), r = at.get(k) ?? at.get(k - 1) ?? at.get(k + 1); if (r === undefined) continue; n++; const d = apart(f.midi, r); if (Math.abs(d) <= 50) { hit++; off.push(d); } }
    if (n >= 20 && (!best || hit / n > best.hit)) best = { hit: hit / n, lean: off.sort((a, b) => a - b)[off.length >> 1] ?? 0, lag, n };
  }
  return best;
}

// Sound maths
/** Moves the pitch and keeps the length: stretches time by lining up overlapping pieces, then plays that back faster or slower. */
export async function shiftPitch(channels: Float32Array[], sr: number, semitones: number, tick?: (done: number) => Promise<void> | void): Promise<Float32Array<ArrayBuffer>[]> {
  if (!semitones) return channels.map((c) => new Float32Array(c));
  const r = 2 ** (semitones / 12), n = channels[0].length, half = Math.round(sr * 0.04), size = half * 2, seek = Math.round(sr * 0.013), skip = Math.max(1, Math.round(sr / 11000)), total = Math.ceil(n * r) + size;
  const mono = new Float32Array(n); for (const c of channels) for (let i = 0; i < n; i++) mono[i] += c[i] / channels.length;
  const win = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)), long = channels.map(() => new Float32Array(total));
  let prev = 0;
  for (let k = 0; k * half < total - size; k++) {
    const want = Math.round((k * half) / r); let at = want;
    if (k) {
      // Carry on from the last piece as naturally as possible.
      const next = prev + half; let top = -Infinity;
      const score = (p: number, by: number) => { let dot = 0, e = 1e-9; for (let i = 0; i < half; i += by) { const a = mono[next + i] ?? 0, b = mono[p + i] ?? 0; dot += a * b; e += b * b; } return dot / Math.sqrt(e); };
      for (let p = Math.max(0, want - seek); p <= want + seek; p += skip) { const v = score(p, skip); if (v > top) { top = v; at = p; } }
      const near = at; top = -Infinity; for (let p = Math.max(0, near - skip); p <= near + skip; p++) { const v = score(p, skip); if (v > top) { top = v; at = p; } }
    }
    for (let c = 0; c < channels.length; c++) { const from = channels[c], to = long[c], o = k * half; for (let i = 0; i < size; i++) to[o + i] += (from[at + i] ?? 0) * (k || i >= half ? win[i] : 1); }
    prev = at;
    if (tick && k % 50 === 0) await tick((k * half) / total);
  }
  return long.map((x) => { const out = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i * r, j = Math.floor(p), f = p - j, a = x[j - 1] ?? 0, b = x[j] ?? 0, c = x[j + 1] ?? 0, d = x[j + 2] ?? 0; out[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); } return out; });
}
/** Uneven gaps, so one click can't be mistaken for the next. */
export const CLICKS = [0, 0.61, 1.33, 1.92, 2.77, 3.4];
/** Finds how late the clicks came back, in seconds, or null if they weren't clearly heard. The recording starts with the first click. */
export function findDelay(rec: Float32Array, sr: number, clicks = CLICKS): number | null {
  const ms = sr / 1000, env = Float32Array.from({ length: Math.floor(rec.length / ms) }, (_, k) => { const from = Math.floor(k * ms), to = Math.floor((k + 1) * ms); let e = 0; for (let i = from; i < to; i++) e += rec[i] * rec[i]; return Math.sqrt(e / (to - from)); });
  const quiet = [...env].sort((a, b) => a - b)[env.length >> 1] ?? 0, floor = Math.max(quiet * 4, 0.004), found: number[] = [];
  for (const c of clicks) {
    const from = Math.round(c * 1000), part = env.subarray(from, from + 500); let peak = 0; for (const v of part) peak = Math.max(peak, v);
    if (peak < floor) continue;
    found.push(part.findIndex((v) => v >= peak * 0.4));
  }
  if (found.length < clicks.length - 1) return null;
  const mid = [...found].sort((a, b) => a - b)[found.length >> 1], agree = found.filter((x) => Math.abs(x - mid) <= 8);
  return agree.length >= clicks.length - 1 ? mid / 1000 : null;
}
/** The voice cut so its first sample is the track's first sample. Capture began at `from`, the track at `start`, both in seconds. */
export function lineUp(voice: Float32Array, sr: number, from: number, start: number, delay: number): Float32Array<ArrayBuffer> {
  const at = Math.round((start + delay - from) * sr), out = new Float32Array(Math.max(0, voice.length - at));
  if (at >= 0) out.set(voice.subarray(at)); else out.set(voice, -at);
  return out;
}
export function wav(channels: Float32Array[], sr: number): ArrayBuffer {
  const n = channels[0].length, ch = channels.length, buf = new ArrayBuffer(44 + n * ch * 2), v = new DataView(buf), text = (at: number, x: string) => [...x].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * ch * 2, true);
  for (let i = 0, at = 44; i < n; i++) for (let c = 0; c < ch; c++, at += 2) v.setInt16(at, Math.max(-1, Math.min(1, channels[c][i])) * 32767, true);
  return buf;
}
