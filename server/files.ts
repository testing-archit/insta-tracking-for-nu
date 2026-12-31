// Private storage. Files sit under DATA/files/<id>/ and are only served to her, or through short-lived signed links.
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pipeline } from 'node:stream/promises';
import { DATA, MAX_FILE, MAX_STORAGE, Problem, PUBLIC_URL, signLink } from './config.ts';
import { all, newId, one, run } from './db.ts';
import { enqueue, handle, latest } from './jobs.ts';
import * as media from './media.ts';

export interface FileRow { id: string; name: string; mime: string; type: 'video' | 'audio' | 'image' | 'other'; size: number; received: number; status: string; error: string; info: media.Info; made_from: string; created: number }
const TYPES: Record<string, [string, FileRow['type']]> = {
  mp4: ['video/mp4', 'video'], mov: ['video/quicktime', 'video'], m4v: ['video/mp4', 'video'], webm: ['video/webm', 'video'], mkv: ['video/x-matroska', 'video'],
  mp3: ['audio/mpeg', 'audio'], m4a: ['audio/mp4', 'audio'], aac: ['audio/aac', 'audio'], wav: ['audio/wav', 'audio'], ogg: ['audio/ogg', 'audio'], opus: ['audio/ogg', 'audio'], flac: ['audio/flac', 'audio'], weba: ['audio/webm', 'audio'], aiff: ['audio/aiff', 'audio'], aif: ['audio/aiff', 'audio'],
  jpg: ['image/jpeg', 'image'], jpeg: ['image/jpeg', 'image'], png: ['image/png', 'image'], webp: ['image/webp', 'image'], gif: ['image/gif', 'image'], heic: ['image/heic', 'image'], heif: ['image/heif', 'image'],
  pdf: ['application/pdf', 'other'], doc: ['application/msword', 'other'], docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'other'], txt: ['text/plain', 'other'], srt: ['text/plain', 'other'],
};
const extOf = (name: string) => path.extname(name).slice(1).toLowerCase();
const read = (r: any): FileRow => ({ ...r, info: JSON.parse(r.info) });
export const getFile = (id: string) => { const r = one('SELECT * FROM files WHERE id = ?', id); return r && read(r); };
export const allFiles = () => all('SELECT * FROM files ORDER BY created DESC').map(read);
export const dirOf = (id: string) => path.join(DATA, 'files', id);
export const original = (f: FileRow) => path.join(dirOf(f.id), `original.${extOf(f.name)}`);
export const stored = () => one<{ n: number }>('SELECT COALESCE(SUM(size), 0) AS n FROM files')!.n;
export const need = (id: string) => { const f = getFile(id); if (!f) throw new Problem(404, 'That file no longer exists.'); return f; };

export function begin(name: unknown, size: unknown, from = '', print = '', by = '') {
  if (typeof name !== 'string' || !Number.isInteger(size) || (size as number) < 1) throw new Problem(400, 'That file could not be read.');
  // The same file from the same person carries on where it stopped.
  const half = print && one('SELECT * FROM files WHERE status = ? AND print = ? AND size = ? AND added_by = ?', 'uploading', print, size as number, by); if (half) return read(half);
  const n = size as number, safe = name.replace(/[\u0000-\u001f/\\]/g, '_').slice(-180), t = TYPES[extOf(safe)];
  if (!t) throw new Problem(415, 'That kind of file isn’t supported. Try a video, audio, photo or PDF.');
  if (n > MAX_FILE) throw new Problem(413, `Files can be up to ${Math.round(MAX_FILE / 1e6)} MB. Export a smaller version and try again.`);
  if (stored() + n > MAX_STORAGE) throw new Problem(507, `Storage is full (${Math.round(MAX_STORAGE / 1e9)} GB). Delete some recordings, then try again.`);
  const id = newId();
  fs.mkdirSync(dirOf(id), { recursive: true });
  run('INSERT INTO files (id, name, mime, type, size, made_from, created, print, added_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, safe, t[0], t[1], n, from, Date.now(), print, by);
  return need(id);
}
const writing = new Set<string>();
/** Uploads arrive in pieces, so a dropped connection only costs the last piece. */
export async function append(req: IncomingMessage, id: string, offset: number) {
  const f = need(id);
  if (f.status !== 'uploading') return f;
  if (offset !== f.received || writing.has(id)) throw new Problem(409, 'Upload out of step.');
  writing.add(id);
  const file = original(f);
  let got = 0;
  try {
    await pipeline(req, async function* (src) {
      for await (const b of src) { got += b.length; if (offset + got > f.size) throw new Problem(400, 'The upload is larger than expected.'); yield b; }
    }, fs.createWriteStream(file, { flags: offset ? 'r+' : 'w', start: offset }));
  } finally { writing.delete(id); }
  const received = offset + got, done = received === f.size;
  run('UPDATE files SET received = ?, status = ? WHERE id = ?', received, done ? (f.type === 'other' ? 'ready' : 'processing') : 'uploading', id);
  if (done && f.type !== 'other') enqueue('prepare', id);
  return need(id);
}
handle('prepare', async (job) => {
  const f = getFile(job.subject);
  if (!f) return;
  const src = original(f), dir = dirOf(f.id);
  try {
    const info = await media.probe(src);
    if (f.type === 'image') {
      await media.thumb(src, path.join(dir, 'thumb.jpg')); info.thumb = true;
      if (/hei[cf]/.test(f.mime)) { await media.forPhoto(src, info, path.join(dir, 'preview.jpg'), true); info.preview = true; }
    } else {
      if (info.vcodec) {
        await media.thumb(src, path.join(dir, 'thumb.jpg'), Math.min(1, info.duration / 3)); info.thumb = true;
        if (info.vcodec !== 'h264' || info.pix !== 'yuv420p' || extOf(f.name) === 'mkv') { await media.preview(src, path.join(dir, 'preview.mp4')); info.preview = true; }
      }
      if (info.acodec) { info.peaks = await media.peaks(src, info.duration); info.silences = await media.silences(src, info.duration); }
    }
    run("UPDATE files SET status = 'ready', error = '', info = ? WHERE id = ?", JSON.stringify(info), f.id);
  } catch (e) { run("UPDATE files SET status = 'broken', error = ? WHERE id = ?", (e as Error).message.slice(0, 300), f.id); throw e; }
}, 2);

/** Uploads this person started that nothing has arrived for in a while. */
export const unfinished = (by: string) => all("SELECT * FROM files WHERE status = 'uploading' AND added_by = ? ORDER BY created DESC", by).map(read).filter((f) => { const at = original(f); return Date.now() - (fs.existsSync(at) ? fs.statSync(at).mtimeMs : f.created) > (process.env.RETRY_MS ? -1000 : 60_000); }).map((f) => ({ id: f.id, name: f.name, size: f.size, received: f.received, print: (f as any).print as string, until: f.created + 3 * 864e5 }));
export function adopt(name: string, made: string, from: string) {
  const f = begin(name, fs.statSync(made).size, from);
  fs.renameSync(made, original(f));
  run("UPDATE files SET received = size, status = 'processing' WHERE id = ?", f.id);
  enqueue('prepare', f.id);
  return f.id;
}
export function erase(id: string) {
  fs.rmSync(dirOf(id), { recursive: true, force: true });
  run('DELETE FROM jobs WHERE subject = ? AND status <> ?', id, 'running');
  run('DELETE FROM files WHERE id = ?', id);
}
export const view = (f: FileRow) => ({ ...f, job: undefined, transcript: (() => { const j = latest('transcribe', f.id); return j && { status: j.status, error: j.error, result: j.result }; })() });

export function serve(req: IncomingMessage, res: ServerResponse, file: string, mime: string, name = '') {
  if (!fs.existsSync(file)) throw new Problem(404, 'Not found');
  const size = fs.statSync(file).size, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  let start = 0, end = size - 1;
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(end, +m[2]); } else start = Math.max(0, size - +m[2]);
    if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); res.end(); return; }
  }
  res.writeHead(m ? 206 : 200, {
    'Content-Type': mime, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600', 'Content-Security-Policy': "default-src 'none'; sandbox",
    ...(m ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}), ...(name ? { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } : {}),
  });
  if (req.method === 'HEAD') { res.end(); return; }
  fs.createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
}
export function serveFile(req: IncomingMessage, res: ServerResponse, id: string, part: string, download: boolean) {
  const f = need(id);
  if (part === 'thumb') return serve(req, res, path.join(dirOf(id), 'thumb.jpg'), 'image/jpeg');
  if (part === 'play' && f.info.preview) return serve(req, res, path.join(dirOf(id), f.type === 'image' ? 'preview.jpg' : 'preview.mp4'), f.type === 'image' ? 'image/jpeg' : 'video/mp4');
  serve(req, res, original(f), f.mime, download || f.type === 'other' ? f.name : '');
}

// Instagram fetches media itself, so it needs an address without a login. These links name one file and stop working after an hour.
export function publicLink(id: string, name: string) {
  const what = `${id}/${name}/${Date.now() + 3600_000}`;
  return `${PUBLIC_URL}/m/${what}/${signLink(what)}${path.extname(name)}`;
}
export function servePublic(req: IncomingMessage, res: ServerResponse, id: string, name: string, until: string, sig: string) {
  if (sig !== signLink(`${id}/${name}/${until}`) || Date.now() > +until) throw new Problem(404, 'Not found');
  serve(req, res, path.join(dirOf(id), name), name.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg');
}
