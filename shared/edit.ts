// Subtitle and edit-list formats. Pure functions, used by the server and tests.
import type { Cue, Cut, Mark } from './constants.ts';

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
export function clock(t: number, sep = ',') {
  const ms = Math.max(0, Math.round(t * 1000));
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}${sep}${pad(ms % 1000, 3)}`;
}
export const short = (t: number) => `${Math.floor(t / 60)}:${pad(Math.floor(t % 60))}.${Math.floor((t % 1) * 10)}`;
export function timecode(t: number, fps: number) {
  const base = Math.round(fps), f = Math.round(t * fps);
  return `${pad(Math.floor(f / (base * 3600)))}:${pad(Math.floor(f / (base * 60)) % 60)}:${pad(Math.floor(f / base) % 60)}:${pad(f % base)}`;
}
const clean = (cues: Cue[]) => cues.filter((c) => c.text.trim() && c.end > c.start).sort((a, b) => a.start - b.start);
export const toSrt = (cues: Cue[]) => clean(cues).map((c, i) => `${i + 1}\n${clock(c.start)} --> ${clock(c.end)}\n${c.text.trim().replace(/\n{2,}/g, '\n')}\n`).join('\n');
export const toVtt = (cues: Cue[]) => `WEBVTT\n\n${clean(cues).map((c) => `${clock(c.start, '.')} --> ${clock(c.end, '.')}\n${c.text.trim().replace(/\n{2,}/g, '\n').replace(/-->/g, '→')}\n`).join('\n')}`;
export const kept = (cuts: Cut[]) => cuts.filter((c) => c.keep && c.end - c.start > 0.04);

/** Moves subtitles onto the timeline that is left after cutting. */
export function retime(cues: Cue[], cuts: Cut[]): Cue[] {
  let at = 0;
  const out: Cue[] = [];
  for (const k of kept(cuts)) {
    for (const c of clean(cues)) {
      const start = Math.max(c.start, k.start), end = Math.min(c.end, k.end);
      if (end - start > 0.08) out.push({ start: at + start - k.start, end: at + end - k.start, text: c.text });
    }
    at += k.end - k.start;
  }
  return out;
}
/** One word on screen at a time. Word times are shared out by length inside each subtitle. */
export const oneWord = (cues: Cue[]): Cue[] => clean(cues).flatMap((c) => { const w = c.text.trim().split(/\s+/), all = w.reduce((n, x) => n + x.length + 2, 0); let at = c.start; return w.map((text) => { const start = at; at += ((c.end - c.start) * (text.length + 2)) / all; return { start, end: at, text }; }); });
/** CMX3600, which Resolve, Premiere and Final Cut (through a converter) can read. */
export function toEdl(title: string, file: string, cuts: Cut[], fps: number, audioOnly = false) {
  const ascii = (x: string) => x.replace(/[^\x20-\x7e]/g, '_');
  let at = 0;
  const lines = [`TITLE: ${ascii(title).slice(0, 60) || 'AVNI'}`, 'FCM: NON-DROP FRAME', ''];
  kept(cuts).forEach((c, i) => {
    const frames = Math.round(c.end * fps) - Math.round(c.start * fps), end = at + frames;
    lines.push(`${pad(i + 1, 3)}  AX       ${audioOnly ? 'A ' : 'B '}    C        ${timecode(c.start, fps)} ${timecode(c.end, fps)} ${timecode(at / fps, fps)} ${timecode(end / fps, fps)}`, `* FROM CLIP NAME: ${ascii(file)}`);
    if (c.label) lines.push(`* COMMENT: ${ascii(c.label)}`);
    lines.push('');
    at = end;
  });
  return lines.join('\r\n');
}
const cell = (x: string | number) => { const v = String(x); return `"${(/^[=+\-@\t]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`; };
export const csv = (rows: (string | number)[][]) => rows.map((r) => r.map(cell).join(',')).join('\r\n');
export const toCsv = (cuts: Cut[], marks: Mark[]) => csv([['Type', 'Start', 'End', 'Seconds', 'Note'],
  ...cuts.map((c) => [c.keep ? 'Keep' : 'Cut', clock(c.start, '.'), clock(c.end, '.'), (c.end - c.start).toFixed(2), c.label]),
  ...marks.map((m) => ['Note', clock(m.t, '.'), '', '', m.text])]);

export interface Silence { start: number; end: number }
/** Speech timings from a model can be half a second out. Pull edges onto the pauses we measured. */
export function snap(cues: Cue[], silences: Silence[], reach = 0.6): Cue[] {
  const near = (t: number, marks: number[]) => marks.reduce((best, m) => (Math.abs(m - t) < Math.abs(best - t) ? m : best), Infinity);
  const starts = silences.map((x) => x.end), ends = silences.map((x) => x.start);
  const out = clean(cues).map((c) => {
    const a = near(c.start, starts), b = near(c.end, ends);
    const start = Math.abs(a - c.start) <= reach ? a : c.start, end = Math.abs(b - c.end) <= reach ? b : c.end;
    return end - start > 0.15 ? { ...c, start, end } : c;
  });
  return out.map((c, i) => (out[i + 1] && c.end > out[i + 1].start && out[i + 1].start > c.start ? { ...c, end: out[i + 1].start } : c)).map((c) => ({ ...c, start: +c.start.toFixed(2), end: +c.end.toFixed(2) }));
}
/** A first edit: keep the parts with sound, leave a little air, mark long pauses to cut. */
export function cutsFromSilence(silences: Silence[], duration: number, air = 0.15): Omit<Cut, 'id'>[] {
  const out: Omit<Cut, 'id'>[] = [];
  let at = 0;
  for (const s of silences) {
    const a = s.start <= 0.05 ? 0 : s.start + air, b = s.end >= duration - 0.05 ? duration : s.end - air;
    if (b - a < 0.35) continue;
    if (a > at + 0.05) out.push({ start: at, end: a, label: '', keep: true });
    out.push({ start: a, end: b, label: 'Pause', keep: false });
    at = b;
  }
  if (duration - at > 0.05) out.push({ start: at, end: duration, label: '', keep: true });
  return out.map((c) => ({ ...c, start: +c.start.toFixed(2), end: +c.end.toFixed(2) }));
}

export interface Word { start: number; end: number; text: string; filler?: boolean }
/** Short, readable subtitles from word timings: breaks at pauses, sentence ends and length. */
export function cuesFromWords(words: Word[], maxChars = 34, maxSeconds = 3.2): Cue[] {
  const out: Cue[] = [];
  let cur: Cue | null = null;
  for (const w of words) {
    if (w.filler) continue;
    if (cur && (w.start - cur.end > 0.6 || `${cur.text} ${w.text}`.length > maxChars || w.end - cur.start > maxSeconds || /[.!?।]$/.test(cur.text))) { out.push(cur); cur = null; }
    if (cur) { cur.text += ` ${w.text}`; cur.end = w.end; } else cur = { start: w.start, end: w.end, text: w.text };
  }
  if (cur) out.push(cur);
  return out.map((c, i) => ({ text: c.text, start: +c.start.toFixed(2), end: +Math.min(out[i + 1]?.start ?? Infinity, c.end + 0.15).toFixed(2) }));
}
