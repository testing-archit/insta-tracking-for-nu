// Sound for the practice tools: beats, tabla, guide notes, and recording over a track. All of it is made here, on the device.
import { useSyncExternalStore } from 'react';
import { CLICKS, findDelay, lineUp, ratioOf, shiftPitch, STROKES, TAALS } from '../../shared/areas/singing';
import { audio, practising, saHz, soundNow } from '../audio';

/** Plays things ahead of time so a busy screen never makes a beat late. */
export class Player {
  out: GainNode; private timer: ReturnType<typeof setInterval>; private at: number; private n = 0; private due: { at: number; n: number }[] = []; private step: (n: number, at: number, out: GainNode) => number | null; over = false;
  constructor(step: (n: number, at: number, out: GainNode) => number | null, volume = 0.8, delay = 0.12) {
    const c = audio(); this.step = step; this.out = c.createGain(); this.out.gain.value = volume; this.out.connect(c.destination); this.at = c.currentTime + delay; this.timer = setInterval(() => this.fill(), 60); this.fill();
  }
  private fill() {
    const c = audio(), ahead = document.hidden ? 2.4 : 0.25; if (c.state !== 'running') { this.at = Math.max(this.at, c.currentTime + 0.1); return; }
    while (!this.over && this.at < c.currentTime + ahead) { const gap = this.step(this.n, Math.max(this.at, c.currentTime), this.out); if (gap === null) { this.over = true; break; } this.due.push({ at: this.at, n: this.n++ }); this.at += gap; }
  }
  /** Which step is sounding now, or -1 before the first. */
  now() { const t = audio().currentTime; while (this.due.length > 1 && this.due[1].at <= t) this.due.shift(); return this.due.length && this.due[0].at <= t ? this.due[0].n : -1; }
  stop() { this.over = true; clearInterval(this.timer); const g = this.out; g.gain.setTargetAtTime(0, audio().currentTime, 0.04); setTimeout(() => g.disconnect(), 400); }
}
function ring(at: number, out: AudioNode, hz: number, peak: number, length: number, type: OscillatorType = 'sine', bend = 1) {
  const c = audio(), o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(hz, at); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(hz * bend, at + length * 0.7);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + length); o.connect(g).connect(out); o.start(at); o.stop(at + length + 0.02);
}
let hiss: AudioBuffer | undefined;
function slap(at: number, out: AudioNode, hz: number, peak: number, length: number) {
  const c = audio(); if (!hiss) { hiss = c.createBuffer(1, c.sampleRate / 4, c.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = hiss; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = 1.1; g.gain.setValueAtTime(peak, at); g.gain.exponentialRampToValueAtTime(0.0001, at + length); s.connect(f).connect(g).connect(out); s.start(at); s.stop(at + length + 0.02);
}
/** One tabla stroke. The small drum is tuned to her Sa, the way a player would tune it. */
export function stroke(bol: string, at: number, out: AudioNode, sa: number, loud = 1) {
  const s = STROKES[bol] ?? {}, hi = sa < 230 ? sa * 2 : sa;
  if (s.small === 'edge') { [1, 2, 3].forEach((n, i) => ring(at, out, hi * n, [0.1, 0.24, 0.12][i] * loud, [0.3, 0.42, 0.22][i])); slap(at, out, 3200, 0.22 * loud, 0.02); }
  if (s.small === 'open') { [1, 2, 3].forEach((n, i) => ring(at, out, hi * n, [0.3, 0.1, 0.04][i] * loud, [0.55, 0.3, 0.16][i])); slap(at, out, 1800, 0.08 * loud, 0.02); }
  if (s.small === 'full') { ring(at, out, hi * 0.89, 0.34 * loud, 0.6); ring(at, out, hi * 1.78, 0.07 * loud, 0.25); }
  if (s.small === 'dull') { slap(at, out, 900, 0.5 * loud, 0.05); ring(at, out, hi * 1.5, 0.05 * loud, 0.05); }
  if (s.big === 'open') { ring(at, out, 82, 0.62 * loud, 0.5, 'sine', 1.28); ring(at, out, 164, 0.14 * loud, 0.22, 'sine', 1.2); slap(at, out, 260, 0.2 * loud, 0.03); }
  if (s.big === 'shut') slap(at, out, 420, 0.75 * loud, 0.055);
}
const tick = (at: number, out: AudioNode, strong: boolean) => { ring(at, out, strong ? 1760 : 1170, strong ? 0.5 : 0.28, 0.05, 'triangle'); slap(at, out, 4200, strong ? 0.16 : 0.08, 0.012); };
/** A soft guide note, close to a hum so it's easy to match. Gliding notes slide to the next. */
export function note(at: number, out: AudioNode, hz: number, length: number, to = hz) {
  const c = audio(), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.min(3200, hz * 5); f.connect(g).connect(out);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.26, at + Math.min(0.05, length / 4)); g.gain.setValueAtTime(0.24, at + Math.max(0.05, length - 0.09)); g.gain.linearRampToValueAtTime(0.0001, at + length);
  for (const [type, level] of [['triangle', 1], ['sawtooth', 0.12]] as const) { const o = c.createOscillator(), l = c.createGain(); o.type = type; l.gain.value = level; o.frequency.setValueAtTime(hz, at); if (to !== hz) o.frequency.linearRampToValueAtTime(to, at + length); o.connect(l).connect(f); o.start(at); o.stop(at + length + 0.02); }
}
/** Semitones from her Sa, in the tanpura's tuning. */
export const hzOf = (semi: number, sa = soundNow().sa) => saHz(sa) * ratioOf(semi);

// The beat keeps going while she moves between tools, so it lives outside the screens.
export interface Rhythm { on: '' | 'metronome' | 'tabla'; bpm: number; beats: number; taal: string; volume: number }
let rhythm: Rhythm = { on: '', bpm: 80, beats: 4, taal: 'Teentaal', volume: 0.8 }, beat: Player | null = null;
const subs = new Set<() => void>(), tell = (p: Partial<Rhythm>) => { rhythm = { ...rhythm, ...p }; subs.forEach((f) => f()); };
export const useRhythm = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => rhythm);
export const beatNow = () => { const n = beat?.now() ?? -1, len = rhythm.on === 'tabla' ? TAALS.find((t) => t.name === rhythm.taal)!.bols.length : rhythm.beats; return n < 0 ? -1 : n % len; };
export function stopRhythm() { beat?.stop(); beat = null; tell({ on: '' }); practising('rhythm', false); }
export function setRhythm(p: Partial<Rhythm>) {
  const restart = 'on' in p || (!!rhythm.on && ('taal' in p || 'beats' in p)); tell(p);
  if (beat && p.volume !== undefined) beat.out.gain.setTargetAtTime(p.volume, audio().currentTime, 0.03);
  if (!restart) return;
  if (!rhythm.on) return stopRhythm();
  beat?.stop();
  beat = new Player((n, at, out) => {
    if (rhythm.on === 'tabla') { const t = TAALS.find((x) => x.name === rhythm.taal)!, i = n % t.bols.length; stroke(t.bols[i], at, out, saHz(soundNow().sa), i === 0 ? 1.15 : 0.9); } else tick(at, out, n % rhythm.beats === 0);
    return 60 / rhythm.bpm;
  }, rhythm.volume);
  practising('rhythm', true);
}

// Tracks
const tracks = new Map<string, Promise<AudioBuffer>>();
const keep = (key: string, make: () => Promise<AudioBuffer>) => { const hit = tracks.get(key); if (hit) return hit; if (tracks.size > 3) tracks.delete(tracks.keys().next().value!); const p = make(); tracks.set(key, p); p.catch(() => tracks.delete(key)); return p; };
export const loadTrack = (id: string, whole = false) => keep(`${id}${whole ? '!' : ''}`, async () => {
  const res = await fetch(`/api/files/${id}/${whole ? 'original' : 'play'}`); if (!res.ok) throw new Error('That recording could not be opened.');
  return audio().decodeAudioData(await res.arrayBuffer()).catch(() => { throw new Error('This browser can’t read the sound in that file. Try MP3 or M4A.'); });
});
export const inKey = (id: string, semis: number, progress?: (n: number) => void) => !semis ? loadTrack(id) : keep(`${id}@${semis}`, async () => {
  const b = await loadTrack(id), got = await shiftPitch(Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i)), b.sampleRate, semis, async (n) => { progress?.(n); await new Promise((r) => setTimeout(r)); });
  const out = audio().createBuffer(got.length, got[0].length, b.sampleRate); got.forEach((x, i) => out.copyToChannel(x, i)); return out;
});
/** Two sounds from the same moment, each with its own volume. */
export function playTogether(parts: { buffer: AudioBuffer; volume: number; offset?: number }[], onEnd: () => void) {
  const c = audio(), start = c.currentTime + 0.12, made = parts.map(({ buffer, volume, offset = 0 }) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buffer; g.gain.value = volume; s.connect(g).connect(c.destination); s.start(start + Math.max(0, offset), Math.max(0, -offset)); return { s, g }; });
  let over = false; const stop = () => { if (over) return; over = true; clearTimeout(end); for (const { s, g } of made) { try { s.stop(); } catch { /* already finished */ } g.disconnect(); } onEnd(); };
  const end = setTimeout(stop, (Math.max(...parts.map((p) => p.buffer.duration + (p.offset ?? 0))) + 0.4) * 1000);
  return { start, stop, volume: (i: number, v: number) => made[i].g.gain.setTargetAtTime(v, c.currentTime, 0.03) };
}

// Recording against a clock
const MAX = 10 * 60;
async function capture() {
  const c = audio();
  if (!navigator.mediaDevices?.getUserMedia || !c.audioWorklet) throw new Error('This browser can’t record here. Open the app in Safari or Chrome.');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).catch(() => { throw new Error('The microphone is blocked. Allow it for this app in your browser settings, then try again.'); });
  try {
    await c.audioWorklet.addModule('/voice-capture.js');
    const source = c.createMediaStreamSource(stream), node = new AudioWorkletNode(c, 'voice-capture', { numberOfOutputs: 0 }), parts: Float32Array[] = []; let first = -1, n = 0, peak = 0;
    node.port.onmessage = (e) => { const { at, x } = e.data as { at: number; x: Float32Array }; if (first < 0) first = at; if (n < MAX * c.sampleRate) { parts.push(x); n += x.length; for (const v of x) peak = Math.max(peak, Math.abs(v)); } };
    source.connect(node);
    return { peak: () => { const p = peak; peak = 0; return p; }, stop: () => { node.port.postMessage('stop'); source.disconnect(); stream.getTracks().forEach((t) => t.stop()); const x = new Float32Array(n); let o = 0; for (const p of parts) { x.set(p, o); o += p.length; } return { x, from: Math.max(0, first) / c.sampleRate, sr: c.sampleRate }; } };
  } catch (e) { stream.getTracks().forEach((t) => t.stop()); throw e; }
}
const DELAY = 'avni-delay';
/** Seconds between a sound leaving this device and her voice coming back in. Measured once for each device, estimated until then. */
export function delay(): { seconds: number; measured: boolean } {
  const kept = Number(localStorage.getItem(DELAY)); if (localStorage.getItem(DELAY) !== null && Number.isFinite(kept)) return { seconds: kept, measured: true };
  const c = audio(); return { seconds: (c.outputLatency || 0.02) + (c.baseLatency || 0.01) + 0.01, measured: false };
}
export async function measureDelay(): Promise<number> {
  const c = audio(), rec = await capture(), start = c.currentTime + 0.5, out = c.createGain(); out.gain.value = 1.4; out.connect(c.destination);
  for (const t of CLICKS) tick(start + t, out, true);
  await new Promise((r) => setTimeout(r, (0.5 + CLICKS.at(-1)! + 0.8) * 1000));
  const got = rec.stop(); out.disconnect();
  const found = findDelay(lineUp(got.x, got.sr, got.from, start, 0), got.sr);
  if (found === null) throw new Error('The clicks weren’t heard clearly. Take your earphones off, turn the sound up, and try somewhere quiet.');
  localStorage.setItem(DELAY, String(found)); return found;
}
/** Three beeps, then the track, with her voice recorded beside it. The two never touch. */
export async function recordOver(track: AudioBuffer, volume: number, onEnd: () => void) {
  const c = audio(), rec = await capture(), lead = 3, zero = c.currentTime + 0.2, beeps = c.createGain(); beeps.connect(c.destination);
  for (let i = 0; i < lead; i++) tick(zero + i * 0.8, beeps, i === 0);
  const start = zero + lead * 0.8, s = c.createBufferSource(), g = c.createGain(); s.buffer = track; g.gain.value = volume; s.connect(g).connect(c.destination); s.start(start); s.onended = onEnd; practising('over', true);
  return { start, peak: rec.peak, stop: () => { s.onended = null; try { s.stop(); } catch { /* not started */ } g.disconnect(); beeps.disconnect(); practising('over', false); const got = rec.stop(); return { ...got, x: lineUp(got.x, got.sr, got.from, start, delay().seconds) }; } };
}
