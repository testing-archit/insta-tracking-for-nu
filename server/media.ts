// Everything ffmpeg does: reading files, previews, waveforms, pauses, and finished cuts.
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Stop } from './jobs.ts';
import type { Silence } from '../shared/edit.ts';

function exec(cmd: string, args: string[], opt: { out?: (b: Buffer) => void; minutes?: number; cwd?: string } = {}) {
  return new Promise<string>((ok, no) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], cwd: opt.cwd });
    let err = '';
    const timer = setTimeout(() => p.kill('SIGKILL'), (opt.minutes ?? 20) * 60_000);
    p.stdout.on('data', (b) => opt.out?.(b));
    p.stderr.on('data', (b) => { err = (err + b).slice(-200_000); });
    p.on('error', () => { clearTimeout(timer); no(new Stop('Video tools (ffmpeg) are not installed on the server.')); });
    p.on('close', (code) => { clearTimeout(timer); code === 0 ? ok(err) : no(new Error(err.trim().split('\n').slice(-3).join(' ').slice(0, 300) || `${cmd} stopped`)); });
  });
}
/** Her profile photo as an app icon: a round close-up for browser tabs, a wider square for home screens. */
const CLOSE: Record<string, [string, string]> = { '9b4f01415998': ['crop=196:196:268:112', 'crop=270:270:235:105'] }; // where the face is, by picture
export async function faceIcon(photo: string, size: number, out: string, chosen = false) {
  const small = size <= 64, key = crypto.createHash('sha256').update(fs.readFileSync(photo)).digest('hex').slice(0, 12), crop = CLOSE[key]?.[small ? 0 : 1] ?? (chosen && small ? 'crop=iw*0.64:ih*0.64' : 'crop=min(iw\\,ih):min(iw\\,ih)'); // a picture picked for the icon is square with the face in the middle; any other is used whole
  const round = small ? ",format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*clip(W/2-hypot(X-W/2+0.5,Y-H/2+0.5),0,1)'" : '', half = `${out}.${process.pid}-${Date.now()}.png`;
  await ff(['-loglevel', 'error', '-i', photo, '-vf', `${crop},scale=${size}:${size}:flags=lanczos${round}`, '-frames:v', '1', half]);
  fs.renameSync(half, out);
}
const ff = (args: string[], opt?: Parameters<typeof exec>[2]) => exec('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-threads', '2', ...args], opt);

export interface Info { duration: number; width: number; height: number; fps: number; vcodec: string; acodec: string; pix: string; rotated: boolean; peaks?: number[]; silences?: Silence[]; preview?: boolean; thumb?: boolean }
export async function probe(file: string): Promise<Info> {
  let out = '';
  await exec('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], { out: (b) => { out += b; }, minutes: 1 }).catch((e) => { throw e instanceof Stop ? e : new Stop('This file could not be read. It may be damaged or a format we can’t open.'); });
  const j = JSON.parse(out), v = j.streams.find((s: any) => s.codec_type === 'video' && !s.disposition?.attached_pic), a = j.streams.find((s: any) => s.codec_type === 'audio');
  const turn = Math.abs(Number(v?.side_data_list?.find((d: any) => d.rotation !== undefined)?.rotation ?? 0)) % 180 === 90;
  const [n, d] = String(v?.avg_frame_rate ?? '0/1').split('/').map(Number);
  return { duration: Number(j.format.duration) || 0, width: (turn ? v?.height : v?.width) ?? 0, height: (turn ? v?.width : v?.height) ?? 0, fps: d ? n / d : 0, vcodec: v?.codec_name ?? '', acodec: a?.codec_name ?? '', pix: v?.pix_fmt ?? '', rotated: turn };
}
export const thumb = (file: string, out: string, at = 0) => ff([...(at ? ['-ss', String(at)] : []), '-i', file, '-frames:v', '1', '-vf', "scale='min(640,iw)':-2", '-q:v', '4', out], { minutes: 2 });
export const preview = (file: string, out: string) => ff(['-i', file, '-map', '0:v:0', '-map', '0:a:0?', '-vf', "scale='min(720,iw)':-2,fps=30", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', out]);
export const speech = (file: string, out: string, seconds = 0) => ff([...(seconds ? ['-t', String(seconds)] : []), '-i', file, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '32k', out]);
/** 600 loudness steps for drawing. */
export async function peaks(file: string, duration: number): Promise<number[]> {
  const total = 600, per = Math.max(1, Math.floor((duration * 4000) / total)), out = new Array<number>(total).fill(0);
  let i = 0, rest = Buffer.alloc(0);
  await ff(['-i', file, '-vn', '-ac', '1', '-ar', '4000', '-f', 's16le', 'pipe:1'], { out: (b) => {
    const buf = Buffer.concat([rest, b]), n = buf.length >> 1;
    for (let k = 0; k < n; k++, i++) { const at = Math.min(total - 1, Math.floor(i / per)), v = Math.abs(buf.readInt16LE(k * 2)); if (v > out[at]) out[at] = v; }
    rest = buf.subarray(n * 2);
  } });
  const top = Math.max(1, ...out);
  return out.map((v) => Math.round((v / top) * 100));
}
export async function silences(file: string, duration: number): Promise<Silence[]> {
  const log = await ff(['-i', file, '-vn', '-af', 'silencedetect=noise=-36dB:d=0.45', '-f', 'null', '-']);
  const out: Silence[] = [];
  for (const m of log.matchAll(/silence_(start|end): (-?[\d.]+)/g)) {
    if (m[1] === 'start') out.push({ start: Math.max(0, +m[2]), end: duration }); else if (out.length) out[out.length - 1].end = +m[2];
  }
  return out;
}

export interface Render { segments: { start: number; end: number }[]; shape: 'as shot' | 'vertical'; srt?: string; look?: string; place?: string }
/** Subtitle looks, as libass styles. Colours are &HAABBGGRR. Alignment uses the old SSA numbers: 2 is bottom centre, 10 is the middle. */
export const SUBTITLE_LOOKS: Record<string, string> = {
  Plain: 'Outline=1.4,Shadow=0,Bold=1', Boxed: 'BorderStyle=3,Outline=2.6,Shadow=0,Bold=1,OutlineColour=&H40111111', Yellow: 'PrimaryColour=&H0033D6FF,Outline=1.8,Shadow=0,Bold=1', 'Dark on light': 'PrimaryColour=&H00161616,BorderStyle=3,Outline=2.6,Shadow=0,Bold=1,OutlineColour=&H10FFFFFF', 'One word at a time': 'Outline=2,Shadow=0,Bold=1',
};
/** Joins the kept parts, with optional burned-in subtitles. */
export async function render(file: string, info: Info, r: Render, out: string, progress: (n: number) => void) {
  if (!r.segments.length || r.segments.length > 60) throw new Stop('Keep between 1 and 60 parts, then try again.');
  const video = !!info.vcodec, audio = !!info.acodec, total = r.segments.reduce((n, s) => n + s.end - s.start, 0), dir = path.dirname(out);
  const args: string[] = [], chains: string[] = [], join: string[] = [];
  const even = (n: number) => 2 * Math.round(n / 2);
  const scale = Math.min(1, 1080 / Math.min(info.width || 1080, info.height || 1080));
  const [w, h] = r.shape === 'vertical' ? [1080, 1920] : [even(info.width * scale), even(info.height * scale)];
  r.segments.forEach((s, i) => {
    args.push('-ss', s.start.toFixed(3), '-t', (s.end - s.start).toFixed(3), '-i', file);
    if (video) { chains.push(`[${i}:v:0]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},fps=30,setsar=1,format=yuv420p[v${i}]`); join.push(`[v${i}]`); }
    if (audio) { chains.push(`[${i}:a:0]aresample=48000,aformat=channel_layouts=stereo[a${i}]`); join.push(`[a${i}]`); }
  });
  chains.push(`${join.join('')}concat=n=${r.segments.length}:v=${video ? 1 : 0}:a=${audio ? 1 : 0}${video ? '[v]' : ''}${audio ? '[a]' : ''}`);
  if (video && r.srt) {
    fs.writeFileSync(path.join(dir, 'burn.srt'), r.srt);
    chains.push(`[v]subtitles=burn.srt:force_style='Fontsize=${(w < h ? 11 : 18) * (r.look === 'One word at a time' ? 1.7 : 1)},${SUBTITLE_LOOKS[r.look ?? 'Plain'] ?? SUBTITLE_LOOKS.Plain},Alignment=${r.place === 'Middle' ? 10 : 2},MarginV=${r.place === 'Middle' ? 0 : w < h ? 52 : 24}'[vs]`);
  }
  await ff([...args, '-filter_complex', chains.join(';'), ...(video ? ['-map', r.srt ? '[vs]' : '[v]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21'] : []), ...(audio ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '128k'] : []), '-movflags', '+faststart', '-progress', 'pipe:1', path.basename(out)], {
    cwd: dir, minutes: 45, out: (b) => { const m = /out_time_us=(\d+)/.exec(String(b)); if (m) progress(Math.min(0.99, Number(m[1]) / 1e6 / total)); },
  });
  fs.rmSync(path.join(dir, 'burn.srt'), { force: true });
}

/** What Instagram's published specs would refuse. Empty means fine. */
export function reelProblems(i: Info, size: number, story = false): string[] {
  const out: string[] = [], max = story ? 60 : 900;
  if (!i.vcodec) out.push('It has no video.');
  if (i.duration < 3 || i.duration > max) out.push(`It must be between 3 seconds and ${story ? '60 seconds' : '15 minutes'}.`);
  if (size > (story ? 100e6 : 300e6)) out.push(`It must be under ${story ? 100 : 300} MB.`);
  return out;
}
const ready = (i: Info) => ['h264', 'hevc'].includes(i.vcodec) && ['', 'aac'].includes(i.acodec) && i.pix === 'yuv420p' && i.fps >= 23 && i.fps <= 60 && i.width <= 1920;
export const forReel = (file: string, i: Info, out: string) => ff(ready(i) ? ['-i', file, '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', '-movflags', '+faststart', out]
  : ['-i', file, '-map', '0:v:0', '-map', '0:a:0?', '-vf', "scale='min(1080,iw)':-2,fps=30", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-maxrate', '20M', '-bufsize', '40M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-movflags', '+faststart', out]);
/** Feed photos must be JPEG, sRGB, 320 to 1440 wide and between 4:5 and 1.91:1. Pads instead of cropping her picture. */
export function forPhoto(file: string, i: Info, out: string, story = false) {
  const r = i.width / i.height, pad = story ? '' : r < 0.8 ? ",pad='ceil(ih*0.8/2)*2':ih:(ow-iw)/2:0:white" : r > 1.91 ? ",pad=iw:'ceil(iw/1.91/2)*2':0:(oh-ih)/2:white" : '';
  return ff(['-i', file, '-frames:v', '1', '-vf', `scale='max(320,min(1440,iw))':-2${pad},scale='min(1440,iw)':-2`, '-pix_fmt', 'yuvj420p', '-q:v', '2', out], { minutes: 2 });
}
