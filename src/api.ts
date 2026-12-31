import { useCallback, useEffect, useRef, useState } from 'react';
import type { Cue } from '../shared/constants';
import type { Silence } from '../shared/edit';
import { begin, track } from './areas/safety-uploads';
import { flush } from './store';

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  let res: Response;
  try { res = await fetch(url, { method, headers: { 'x-avni': '1', ...(body instanceof Blob ? { 'Content-Type': 'application/octet-stream' } : { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body) }); }
  catch { throw new Error('No connection. Check your internet and try again.'); }
  const got = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(got.error || 'Something broke on the server. Try again.'), { status: res.status });
  return got;
}
export const get = <T = any>(url: string) => call<T>('GET', url);
export const post = <T = any>(url: string, body: unknown = {}) => call<T>('POST', url, body);
export const del = <T = any>(url: string) => call<T>('DELETE', url);
/** Sends what she typed first, so the AI and the server see the latest version. */
export const askAi = async <T = any>(task: string, body: { id?: string; text?: string }) => { await flush(); return post<T>(`/api/ai/${task}`, body); };

/** Loads something from the server, keeps the last copy, and can keep checking while work is running. */
export function useGet<T>(url: string | null, every?: (d: T) => number | false) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState('');
  const again = useRef(every); again.current = every;
  const live = useRef(url); live.current = url;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const load = useCallback(async () => {
    if (!url) return;
    clearTimeout(timer.current);
    try {
      const d = await get<T>(url);
      if (live.current !== url) return;
      setData(d); setError('');
      const ms = again.current?.(d);
      if (ms) timer.current = setTimeout(load, ms);
    } catch (e) { if (live.current === url) setError((e as Error).message); }
  }, [url]);
  useEffect(() => { setData(null); void load(); return () => clearTimeout(timer.current); }, [load]);
  return { data, error, reload: load, setData };
}
export interface FileInfo { duration: number; width: number; height: number; fps: number; vcodec: string; acodec: string; peaks?: number[]; silences?: Silence[]; preview?: boolean; thumb?: boolean }
export interface FileRow { id: string; name: string; mime: string; type: 'video' | 'audio' | 'image' | 'other'; size: number; received: number; status: 'uploading' | 'processing' | 'ready' | 'broken'; error: string; info: FileInfo; made_from: string; created: number; transcript?: { status: string; error: string; result: { by: string; text: string; cues: Cue[]; fillers: Silence[] } | null } }
export const useFiles = () => useGet<{ files: FileRow[]; used: number; max: number }>('/api/files', (d) => d.files.some((f) => f.status === 'processing' || ['queued', 'running'].includes(f.transcript?.status ?? '')) && 2000);

const PIECE = 4 * 1024 * 1024;
/** Sends a file in pieces and carries on from the last piece if the connection drops. */
export async function upload(file: File | Blob, name: string, onProgress: (n: number) => void): Promise<FileRow> {
  const f = await begin(file, name);
  return f.status === 'uploading' ? track(f.id, file, () => sendRest(f.id, file, f.received, onProgress)) : f;
}
export async function sendRest(id: string, file: File | Blob, at: number, onProgress: (n: number) => void): Promise<FileRow> {
  let f!: FileRow, misses = 0; onProgress(at / file.size);
  while (at < file.size) {
    try { f = await call<FileRow>('PUT', `/api/files/${id}?offset=${at}`, file.slice(at, at + PIECE)); at = f.received; misses = 0; onProgress(at / file.size); }
    catch (e) {
      const s = (e as any).status;
      // No connection is worth waiting out for a good while; a refusal from the server isn’t.
      if (++misses > (s ? 6 : 40) || (s && s !== 409 && s < 500)) throw e;
      await new Promise<void>((r) => { const go = () => { removeEventListener('online', go); clearTimeout(t); r(); }, t = setTimeout(go, Math.min(30_000, 1000 * 2 ** misses)); addEventListener('online', go); });
      try { at = (await get<FileRow>(`/api/files/${id}`)).received; } catch { /* still offline: try again */ }
    }
  }
  return f;
}
export const mb = (n: number) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(0.1, n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`);
