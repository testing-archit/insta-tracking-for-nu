// All sound: the key notes, the tanpura and the live pitch reader.
import { yin } from './yin';
import { useSyncExternalStore } from 'react';
import { LONG } from '../shared/areas/singing';
import { holdSound, restSound } from './areas/everyday-media';
import { getItem, getPrefs, save, today } from './store';

export const PITCHES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
// Middle Sa for each scale sits between G3 and F#4, a comfortable range for most women's voices.
export const saHz = (p: string) => { const i = Math.max(0, PITCHES.indexOf(p)); return 440 * 2 ** ((i - (i >= 7 ? 21 : 9)) / 12); };

// Just intonation, so the notes agree with the tanpura.
export const SWARAS = [
  { name: 'Sa', ratio: 1, key: 0 }, { name: 'komal Re', ratio: 16 / 15, key: 0.5 },
  { name: 'Re', ratio: 9 / 8, key: 1 }, { name: 'komal Ga', ratio: 6 / 5, key: 1.5 },
  { name: 'Ga', ratio: 5 / 4, key: 2 }, { name: 'Ma', ratio: 4 / 3, key: 3 },
  { name: 'tivra Ma', ratio: 45 / 32, key: 3.5 }, { name: 'Pa', ratio: 3 / 2, key: 4 },
  { name: 'komal Dha', ratio: 8 / 5, key: 4.5 }, { name: 'Dha', ratio: 5 / 3, key: 5 },
  { name: 'komal Ni', ratio: 9 / 5, key: 5.5 }, { name: 'Ni', ratio: 15 / 8, key: 6 },
];
export const centsOf = (ratio: number) => 1200 * Math.log2(ratio);

let ctx: AudioContext | undefined;
/** The one place sound comes from. Call it from a tap, or the phone keeps it silent. */
export function audio() {
  ctx ??= new AudioContext();
  if (ctx.state !== 'running') void ctx.resume();
  return ctx;
}

interface Heard { hz: number; swara: number; off: number; cents: number }
interface Snap { playing: boolean; listening: boolean; sa: string; first: string; volume: number; heard: Heard | null; micError: string; long: number }
let snap: Snap = { playing: false, listening: false, sa: getPrefs().sa, first: 'Pa', volume: 0.7, heard: null, micError: '', long: 0 };
const subs = new Set<() => void>();
const update = (p: Partial<Snap>) => { snap = { ...snap, ...p }; subs.forEach((f) => f()); };
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useSound = () => useSyncExternalStore(sub, () => snap);
export const soundNow = () => snap;

// Tanpura: each string is built from harmonics that bloom one after another, which gives the buzz.
const strings = new Map<string, AudioBuffer>();
function pluck(c: AudioContext, f0: number) {
  const id = f0.toFixed(2);
  const hit = strings.get(id);
  if (hit) return hit;
  const sr = c.sampleRate, len = Math.floor(sr * 6), buf = c.createBuffer(1, len, sr), out = buf.getChannelData(0);
  const count = Math.min(32, Math.floor(6500 / f0));
  for (let n = 1; n <= count; n++) {
    const w = (2 * Math.PI * f0 * n) / sr, k = 2 * Math.cos(w);
    const amp = (n === 1 ? 0.6 : 1) / n ** 0.75, bloom = 0.02 + n * 0.022;
    const up = Math.exp(-1 / (sr * bloom)), down = Math.exp(-(0.5 + n * 0.055) / sr);
    let a = Math.sin(n * 1.7), b = Math.sin(n * 1.7 - w), rise = 1, fall = 1;
    for (let i = 0; i < len; i++) {
      const s = k * a - b; b = a; a = s;
      rise *= up; fall *= down;
      out[i] += s * amp * (1 - rise) * fall;
    }
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const tail = sr * 0.4;
  for (let i = 0; i < len; i++) out[i] *= (0.5 / peak) * Math.min(1, (len - i) / tail);
  if (strings.size > 12) strings.clear();
  strings.set(id, buf);
  return buf;
}
let master: GainNode | undefined, ticker: ReturnType<typeof setInterval> | undefined;
let nextAt = 0, step = 0;
function schedule() {
  const c = audio();
  const sa = saHz(snap.sa), first = { Pa: 0.75, Ma: 2 / 3, Ni: 15 / 16 }[snap.first] ?? 0.75;
  const freqs = [sa * first, sa, sa, sa / 2];
  while (nextAt < c.currentTime + 2.5) {
    const src = c.createBufferSource();
    src.buffer = pluck(c, freqs[step % 4]);
    src.connect(master!);
    src.start(Math.max(nextAt, c.currentTime));
    nextAt += step % 4 === 3 ? 1.35 : 1.0;
    step++;
  }
}
export function startTanpura(sa = snap.sa) {
  stopTanpura();
  const c = audio();
  master = c.createGain();
  master.gain.value = snap.volume * 0.6;
  master.connect(c.destination);
  update({ playing: true, sa });
  nextAt = c.currentTime + 0.1; step = 0;
  schedule();
  ticker = setInterval(schedule, 500);
  holdSound('Tanpura', `Sa is ${sa}`, () => startTanpura(), stopTanpura);
  clock();
}
export function stopTanpura() {
  restSound();
  clearInterval(ticker);
  if (master && ctx) {
    const m = master;
    m.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    setTimeout(() => m.disconnect(), 900);
    master = undefined;
  }
  if (snap.playing) update({ playing: false });
  clock();
}
export function setSound(p: Partial<Pick<Snap, 'sa' | 'first' | 'volume'>>) {
  update(p);
  if (p.volume !== undefined) { if (master && ctx) master.gain.setTargetAtTime(p.volume * 0.6, ctx.currentTime, 0.05); }
  else if (snap.playing) startTanpura();
}

// Pitch reader (YIN)
let stream: MediaStream | undefined, analyser: AnalyserNode | undefined, source: MediaStreamAudioSourceNode | undefined, raf = 0;
export const trail: (number | null)[] = [];
export function nearest(hz: number, sa: number): Heard {
  const cents = (((1200 * Math.log2(hz / sa)) % 1200) + 1200) % 1200;
  let best = 0, off = 9999;
  SWARAS.forEach((s, i) => {
    let d = cents - centsOf(s.ratio);
    if (d > 600) d -= 1200;
    if (Math.abs(d) < Math.abs(off)) { best = i; off = d; }
  });
  return { hz, swara: best, off, cents };
}
export async function listen() {
  update({ micError: '' });
  if (!navigator.mediaDevices?.getUserMedia) { update({ micError: 'This browser can’t use the microphone here. Open the app in Safari or Chrome.' }); return; }
  try {
    const c = audio();
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    source = c.createMediaStreamSource(stream);
    analyser = c.createAnalyser(); analyser.fftSize = 2048;
    source.connect(analyser);
  } catch {
    stopListening();
    update({ micError: 'The microphone is blocked. Allow it for this app in your browser settings, then try again.' });
    return;
  }
  update({ listening: true });
  clock();
  const buf = new Float32Array(2048);
  let quiet = 0, last = 0;
  const loop = (t: number) => {
    raf = requestAnimationFrame(loop);
    if (t - last < 32) return;
    last = t;
    analyser!.getFloatTimeDomainData(buf);
    const hz = yin(buf, ctx!.sampleRate);
    const h = hz ? nearest(hz, saHz(snap.sa)) : null;
    trail.push(h ? h.cents : null);
    if (trail.length > 240) trail.shift();
    if (h) { quiet = 0; update({ heard: h }); }
    else if (++quiet === 10 && snap.heard) update({ heard: null });
  };
  raf = requestAnimationFrame(loop);
}
export function stopListening() {
  cancelAnimationFrame(raf);
  stream?.getTracks().forEach((t) => t.stop());
  source?.disconnect();
  stream = undefined; trail.length = 0;
  update({ listening: false, heard: null });
  clock();
}

// Practice time counts while the tanpura or the pitch reader is on.
let since = 0, clockTimer: ReturnType<typeof setInterval> | undefined;
function bank() {
  const mins = Math.floor((Date.now() - since) / 60_000);
  if (!since || mins < 1) return;
  since += mins * 60_000;
  const date = today(), id = `riyaz-${date}`;
  save('riyaz', id, { date, minutes: (getItem('riyaz', id)?.minutes ?? 0) + mins });
}
const busy = new Set<string>();
let began = 0, ended = 0;
/** Other tools that count as practice while they run. */
export function practising(what: string, on: boolean) { if (on) busy.add(what); else busy.delete(what); clock(); }
function clock() {
  const on = snap.playing || snap.listening || busy.size > 0;
  if (on && !since) { since = Date.now(); if (since - ended > 5 * 60_000) began = since; clockTimer = setInterval(bank, 15_000); }
  if (!on && since) { bank(); since = 0; clearInterval(clockTimer); ended = Date.now(); const long = Math.round((ended - began) / 60_000); if (long >= LONG) update({ long }); }
}
export const rested = () => { began = Date.now(); update({ long: 0 }); };
