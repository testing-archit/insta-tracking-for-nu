// Asking our own server. On its own, so the public pages can use it without the studio.
export async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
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
