// Everything that isn't data: the studio, the two public pages, and the files they need. Next.js draws them inside this server.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import next from 'next';
import { view } from './areas/deals.ts';
import { publicLinks } from './areas/stage.ts';
import { BUILT, dayIn, Problem, ROOT } from './config.ts';

const DEV = process.argv[2] === 'dev', key = crypto.randomUUID();
const orNull = <T>(f: () => T) => { try { return f(); } catch (e) { if (e instanceof Problem) return null; throw e; } };
const kit = () => orNull(() => view('', '')), links = () => orNull(() => ({ page: publicLinks(), day: dayIn() }));
Object.assign(globalThis, { avniPublic: { kit, links, key } });

const app = next({ dev: DEV, dir: ROOT, quiet: true }), handle = app.getRequestHandler();
let ready: Promise<void> | undefined;
export const prepare = () => (ready ??= app.prepare());
/** Live reload while developing. */
export function upgrade(server: Server) { if (DEV) server.on('upgrade', (req, socket, head) => void app.getUpgradeHandler()(req, socket, head)); }

let shown = '';
/** Makes the public pages again if what they show has changed. Until it has run once they say they aren't public. */
export async function freshen(server: Server) {
  const now = crypto.createHash('sha256').update(JSON.stringify([kit(), links()])).digest('hex'), at = server.address();
  if (now === shown || !at || typeof at === 'string') return;
  const res = await fetch(`http://127.0.0.1:${at.port}/remake`, { method: 'POST', headers: { 'x-remake': key } });
  if (!res.ok) throw new Error(`The public pages could not be made again (${res.status})`);
  shown = now;
}

const files = (dir: string, at = ''): string[] => fs.readdirSync(path.join(dir, at), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(dir, path.join(at, f.name)) : [path.join(at, f.name)]));
/** The worker that keeps the studio opening offline. It names this build and all its files, so an update is fetched whole. */
function worker(res: ServerResponse) {
  const build = DEV ? 'dev' : fs.readFileSync(path.join(BUILT, 'BUILD_ID'), 'utf8').trim(), list = DEV ? [] : files(path.join(BUILT, 'static')).filter((f) => /\.(js|css|woff2)$/.test(f)).map((f) => `${process.env.ASSET_URL ?? ''}/_next/static/${f}`);
  const text = fs.readFileSync(path.join(ROOT, 'server', 'worker.js'), 'utf8').replace("'BUILD'", JSON.stringify(build)).replace("['FILES']", JSON.stringify(list));
  res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-cache' }); res.end(text);
}

const CDN = process.env.ASSET_URL ? ` ${new URL(process.env.ASSET_URL).origin}` : '';
const policy = (scripts = '') => `default-src 'self'; script-src 'self'${CDN}${scripts}; connect-src 'self'${CDN}; font-src 'self'${CDN}; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'${CDN}; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`;
export const POLICY = policy();
/** Next.js puts a few small scripts in each page. They are allowed one by one by their fingerprint, so nothing else can run. */
function strict(res: ServerResponse) {
  const parts: Buffer[] = [], { write, end } = res, keep = (b: unknown, enc?: unknown) => { if (b && typeof b !== 'function') parts.push(typeof b === 'string' ? Buffer.from(b, typeof enc === 'string' ? (enc as BufferEncoding) : 'utf8') : Buffer.from(b as Uint8Array)); };
  let head: unknown[] | undefined; const writeHead = res.writeHead;
  res.writeHead = ((...a: unknown[]) => { head = a; res.statusCode = a[0] as number; return res; }) as typeof res.writeHead;
  res.flushHeaders = () => {};
  res.write = ((b: unknown, enc?: unknown, done?: unknown) => { keep(b, enc); const f = typeof enc === 'function' ? enc : done; if (typeof f === 'function') f(); return true; }) as typeof res.write;
  res.end = ((b?: unknown, enc?: unknown, done?: unknown) => {
    keep(b, enc); const body = Buffer.concat(parts), html = String(res.getHeader('content-type')).startsWith('text/html');
    Object.assign(res, { write, end, writeHead });
    if (String(res.getHeader('cache-control')).includes('s-maxage') || html) res.setHeader('Cache-Control', 'no-cache'); // unpublishing has to work at once, so no browser or CDN may keep a page
    if (html) {
      const marks = [...body.toString('utf8').matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => ` 'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`);
      res.setHeader('Content-Security-Policy', policy([...new Set(marks)].join('')));
    }
    if (head) res.writeHead(...(head as Parameters<typeof res.writeHead>));
    res.removeHeader('transfer-encoding'); if (!res.headersSent) res.setHeader('Content-Length', body.length);
    const f = [b, enc, done].find((x) => typeof x === 'function') as (() => void) | undefined;
    return res.end(body, f);
  }) as typeof res.end;
}

export async function page(req: IncomingMessage, res: ServerResponse, route: string) {
  await prepare();
  if (route === '/sw.js') return worker(res);
  if (DEV) res.removeHeader('Content-Security-Policy'); // live reload needs more than the policy allows
  else if (!route.startsWith('/_next/')) strict(res);
  await handle(req, res);
}
