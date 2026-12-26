import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ZipFile } from 'yazl';
import { retime, toCsv, toEdl, toSrt, toVtt } from '../shared/edit.ts';
import { setLimits, usage } from './ai/provider.ts';
import { tasks, voice } from './ai/tasks.ts';
import { DATA, DIST, MAX_STORAGE, plain, Problem, PUBLIC_URL, SECURE, sha } from './config.ts';
import { all, db, delSetting, getItem, getSetting, keepVersion, one, run, setSetting, sync, tx } from './db.ts';
import * as files from './files.ts';
import * as agents from './agents.ts';
import * as ig from './instagram.ts';
import * as social from './social.ts';
import * as more from './more.ts';
import { enqueue, forSubject, getJob, latest, once } from './jobs.ts';
import * as pub from './publish.ts';
import { autoTranscribe, posts } from './work.ts';

const YEAR = 365 * 24 * 3600;
type Ctx = { req: IncomingMessage; res: ServerResponse; q: URLSearchParams; p: string[]; body: any };
type Route = [method: string, path: RegExp, run: (c: Ctx) => unknown, open?: 'open'];

// Signing in
export function newInvite() {
  const code = crypto.randomBytes(16).toString('base64url');
  setSetting('invite', sha(code));
  const link = `${PUBLIC_URL}/#invite=${code}`;
  fs.writeFileSync(path.join(DATA, 'invite.txt'), `${link}\n`, { mode: 0o600 });
  return link;
}
const hashPass = (pass: string, salt = crypto.randomBytes(16)) => `${salt.toString('hex')}:${crypto.scryptSync(pass, salt, 32).toString('hex')}`;
function passOk(pass: unknown) {
  const stored = getSetting('passcode');
  if (!stored || typeof pass !== 'string' || pass.length > 200) return false;
  const [salt, hash] = stored.split(':');
  return crypto.timingSafeEqual(crypto.scryptSync(pass, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
}
const tries = new Map<string, { n: number; at: number }>();
const addr = (req: IncomingMessage) => String(req.headers['x-forwarded-for'] ?? '').split(',').pop()!.trim() || req.socket.remoteAddress || '';
function guard(req: IncomingMessage, ok: () => boolean, message: string) {
  const ip = addr(req), t = tries.get(ip);
  if (t && Date.now() - t.at > 15 * 60_000) tries.delete(ip);
  if ((tries.get(ip)?.n ?? 0) >= 8) throw new Problem(429, 'Too many tries. Wait 15 minutes, then try again.');
  if (ok()) { tries.delete(ip); return; }
  const c = tries.get(ip) ?? { n: 0, at: Date.now() };
  c.n++; tries.set(ip, c);
  if (tries.size > 5000) tries.delete(tries.keys().next().value!);
  throw new Problem(403, message);
}
const cookieOf = (req: IncomingMessage) => /(?:^|;\s*)avni=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
const signedIn = (req: IncomingMessage) => { const c = cookieOf(req); return !!c && !!one('SELECT 1 FROM sessions WHERE hash = ? AND expires > ?', sha(c), Date.now()); };
const cookie = (v: string, age: number) => `avni=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${SECURE ? '; Secure' : ''}`;
function startSession(res: ServerResponse) {
  const token = crypto.randomBytes(32).toString('base64url');
  run('DELETE FROM sessions WHERE expires < ?', Date.now());
  run('INSERT INTO sessions VALUES (?, ?)', sha(token), Date.now() + YEAR * 1000);
  res.setHeader('Set-Cookie', cookie(token, YEAR));
}
const newPass = (p: unknown) => { if (typeof p !== 'string' || p.length < 6 || p.length > 200) throw new Problem(400, 'Use at least 6 characters.'); return hashPass(p); };

const letter = () => { const f = path.join(DATA, 'letter.txt'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : ''; };
const takeFor = (fileId: string) => getItem('take', `take-${fileId}`);
const review = (id: string) => {
  const p = getItem('project', id);
  if (!p) throw new Problem(404, 'Save the project first, then try again.');
  return { fingerprint: pub.fingerprint(p), problems: pub.problems(p), reminders: pub.reminders(p), attempt: pub.live(id) ?? null, canPublish: ig.status().can.publish, username: ig.account()?.username ?? '' };
};

const routes: Route[] = [
  ['GET', /^\/api\/me$/, ({ req }) => ({ signedIn: signedIn(req), ready: !!getSetting('passcode') }), 'open'],
  ['GET', /^\/api\/health$/, () => { one('SELECT 1'); return { ok: true, build: process.env.BUILD || 'local' }; }, 'open'],
  ['POST', /^\/api\/setup$/, ({ req, res, body }) => {
    const next = newPass(body.passcode), want = getSetting('invite');
    guard(req, () => !!want && typeof body.invite === 'string' && sha(body.invite) === want, 'This link has already been used. Sign in with your passcode.');
    setSetting('passcode', next); delSetting('invite'); fs.rmSync(path.join(DATA, 'invite.txt'), { force: true }); run('DELETE FROM sessions');
    startSession(res); return { ok: true };
  }, 'open'],
  ['POST', /^\/api\/login$/, ({ req, res, body }) => { guard(req, () => passOk(body.passcode), 'That passcode is not right. Try again.'); startSession(res); return { ok: true }; }, 'open'],
  ['GET', /^\/api\/kit$/, () => {
    const k = getItem('kit', 'kit');
    if (!k?.published) throw new Problem(404, 'Not published');
    const { name, handle, city, bio, about, email, photo, stats, statsDate, work, rates, showRates } = k;
    return { name, handle, city, bio, about, email, photo, stats, statsDate, work, rates: rates.map((r) => (showRates ? r : { what: r.what })) };
  }, 'open'],
  ['GET', /^\/api\/instagram\/callback$/, async ({ res, q }) => { const r = await ig.callback(q); res.writeHead(302, { Location: `/#/profile/settings/${r}` }); res.end(); }, 'open'],

  ['POST', /^\/api\/logout$/, ({ req, res }) => { run('DELETE FROM sessions WHERE hash = ?', sha(cookieOf(req)!)); res.setHeader('Set-Cookie', cookie('', 0)); return { ok: true }; }],
  ['POST', /^\/api\/passcode$/, ({ req, res, body }) => { const next = newPass(body.next); guard(req, () => passOk(body.current), 'Your current passcode is not right.'); setSetting('passcode', next); run('DELETE FROM sessions'); startSession(res); return { ok: true }; }],
  ['POST', /^\/api\/sync$/, ({ body }) => { if (!Array.isArray(body.changes) || body.changes.length > 5000) throw new Problem(400, 'Bad request'); return { ...sync(body.since, body.changes), letter: letter() }; }],

  ['GET', /^\/api\/versions\/([\w-]+)$/, ({ p }) => all('SELECT id, at, note, data FROM versions WHERE project_id = ? ORDER BY id DESC', p[0]).map((v) => ({ ...v, data: JSON.parse(v.data) }))],
  ['POST', /^\/api\/versions\/([\w-]+)$/, ({ p, body }) => { keepVersion(p[0], String(body.note ?? '')); return { ok: true }; }],

  ['GET', /^\/api\/files$/, () => ({ files: files.allFiles().map(files.view), used: files.stored(), max: MAX_STORAGE })],
  ['POST', /^\/api\/files$/, ({ body }) => files.begin(body.name, body.size)],
  ['GET', /^\/api\/files\/([\w-]+)$/, ({ p }) => files.view(files.need(p[0]))],
  ['PUT', /^\/api\/files\/([\w-]+)$/, async ({ req, p, q }) => { const f = await files.append(req, p[0], Number(q.get('offset'))); if (f.status === 'processing' && f.type !== 'image') autoTranscribe(f.id); return files.view(f); }],
  ['DELETE', /^\/api\/files\/([\w-]+)$/, ({ p }) => { files.erase(p[0]); return { ok: true }; }],
  ['GET', /^\/api\/files\/([\w-]+)\/(thumb|play|original)$/, ({ req, res, p, q }) => files.serveFile(req, res, p[0], p[1], q.has('download'))],
  ['POST', /^\/api\/files\/([\w-]+)\/transcribe$/, ({ p }) => { files.need(p[0]); return { job: once('transcribe', p[0]) }; }],
  ['POST', /^\/api\/files\/([\w-]+)\/render$/, ({ p, body }) => { files.need(p[0]); return { job: once('render', p[0], { takeId: `take-${p[0]}`, shape: body.shape === 'vertical' ? 'vertical' : 'as shot', subtitles: !!body.subtitles, look: String(body.look ?? 'Plain'), place: String(body.place ?? 'Bottom') }) }; }],
  ['GET', /^\/api\/files\/([\w-]+)\/jobs$/, ({ p }) => forSubject(p[0])],
  ['GET', /^\/api\/files\/([\w-]+)\/export\/(srt|vtt|edl|csv|cut\.srt)$/, ({ res, p }) => {
    const f = files.need(p[0]), t = takeFor(p[0]);
    if (!t) throw new Problem(404, 'Open this recording once, then export.');
    const fps = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60].find((x) => Math.abs(x - f.info.fps) < 0.02) ?? (f.info.fps || 25);
    const text = { srt: () => toSrt(t.cues), vtt: () => toVtt(t.cues), 'cut.srt': () => toSrt(retime(t.cues, t.cuts)), edl: () => toEdl(t.title || f.name, f.name, t.cuts, fps, !f.info.vcodec), csv: () => `\ufeff${toCsv(t.cuts, t.marks)}` }[p[1]]!();
    if (!text.trim()) throw new Problem(400, 'There’s nothing to export yet.');
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${path.parse(f.name).name}.${p[1]}`)}` });
    res.end(text);
  }],
  ['GET', /^\/api\/transcripts$/, ({ q }) => {
    const want = (q.get('q') ?? '').trim().toLowerCase();
    if (want.length < 2) return [];
    return all("SELECT subject, result FROM jobs WHERE type = 'transcribe' AND status = 'done'").flatMap((r) => { const f = files.getFile(r.subject); return !f ? [] : (JSON.parse(r.result)?.cues ?? []).filter((c: any) => c.text.toLowerCase().includes(want)).slice(0, 5).map((c: any) => ({ fileId: f.id, name: takeFor(f.id)?.title || f.name, start: c.start, text: c.text })); }).slice(0, 40);
  }],
  ['GET', /^\/api\/jobs\/([\w-]+)$/, ({ p }) => getJob(p[0]) ?? { status: 'failed', error: 'That job is gone.' }],

  ['POST', /^\/api\/ai\/(\w+)$/, ({ p, body }) => { if (!Object.hasOwn(tasks, p[0])) throw new Problem(404, 'Not found'); return tasks[p[0]]({ id: typeof body.id === 'string' ? body.id : undefined, text: typeof body.text === 'string' ? body.text.slice(0, 20_000) : undefined }); }],
  ['GET', /^\/api\/usage$/, () => ({ ...usage(), voice: voice().known, storage: { used: files.stored(), max: MAX_STORAGE } })],
  ['POST', /^\/api\/limits$/, ({ body }) => { setLimits(body); return usage(); }],

  ['GET', /^\/api\/agents$/, () => agents.list()],
  ['POST', /^\/api\/agents\/(\w+)$/, ({ p, body }) => { agents.setOn(p[0], !!body.on); return agents.list(); }],
  ['POST', /^\/api\/agents\/(\w+)\/run$/, ({ p }) => ({ job: agents.start(p[0]) })],
  ['POST', /^\/api\/chat$/, ({ body }) => agents.chat(body.messages)],

  ['GET', /^\/api\/results$/, () => ({ posts: posts(), instagram: ig.status(), fresh: ig.library().filter((m) => m.isNew && !posts().some((p) => p.igMediaId === m.id && p.projectId)).map((m) => ({ id: m.id, type: m.type })), winners: more.doingWell() })],
  ['POST', /^\/api\/memo$/, () => ({ job: once('memo', 'memo') })],

  ['GET', /^\/api\/instagram$/, () => ({ ...ig.status(), job: latest('ig-import', 'instagram') ?? null })],
  ['POST', /^\/api\/instagram\/connect$/, () => ({ url: ig.connectUrl() })],
  ['POST', /^\/api\/instagram\/disconnect$/, () => { ig.disconnect(); return ig.status(); }],
  ['POST', /^\/api\/instagram\/import$/, () => { if (!ig.account()) throw new Problem(409, 'Connect Instagram first.'); return { job: once('ig-import', 'instagram') }; }],
  ['GET', /^\/api\/instagram\/thumb\/(\d+)$/, ({ req, res, p }) => files.serve(req, res, path.join(DATA, 'ig', `${p[0]}.jpg`), 'image/jpeg')],
  ['GET', /^\/api\/instagram\/picture$/, ({ req, res }) => files.serve(req, res, path.join(DATA, 'ig', 'profile.jpg'), 'image/jpeg')],
  ['GET', /^\/api\/instagram\/overview$/, () => social.overview()],
  ['GET', /^\/api\/instagram\/posts$/, () => ig.library()],
  ['POST', /^\/api\/instagram\/refresh$/, () => social.refresh()],
  ['POST', /^\/api\/instagram\/posts\/(\d+)\/comments$/, async ({ p, body }) => { await ig.allowComments(p[0], body.on === true); return { ok: true }; }],
  ['GET', /^\/api\/instagram\/mentions$/, () => social.mentions()],
  ['POST', /^\/api\/instagram\/mentions\/([\w-]+)\/reply$/, async ({ p, body }) => { await social.replyToMention(p[0], body.message); return { ok: true }; }],
  ['GET', /^\/api\/instagram\/messages$/, () => social.threads()],
  ['POST', /^\/api\/instagram\/messages\/(\w+)$/, async ({ p, body }) => { await social.sendMessage(p[0], body.message); return { ok: true }; }],
  ['GET', /^\/api\/instagram\/webhook$/, ({ res, q }) => { const say = social.verifyHook(q); res.writeHead(say === null ? 403 : 200, { 'Content-Type': 'text/plain' }); res.end(say ?? ''); }, 'open'],
  ['GET', /^\/api\/comments$/, () => ig.listComments()],
  ['POST', /^\/api\/comments\/sort$/, () => more.sortComments()],
  ['POST', /^\/api\/comments\/(\w+)\/private$/, async ({ p, body }) => { await more.answerPrivately(p[0], body.message); return { ok: true }; }],
  ['POST', /^\/api\/instagram\/posts\/(\d+)\/write$/, async ({ p, body }) => { await more.commentOn(p[0], body.message); return { ok: true }; }],
  ['GET', /^\/api\/instagram\/people$/, () => more.people()],
  ['POST', /^\/api\/instagram\/openings$/, () => more.readOpenings()],
  ['GET', /^\/api\/reminders$/, () => more.devices()],
  ['POST', /^\/api\/reminders$/, ({ body }) => more.addDevice(body)],
  ['POST', /^\/api\/reminders\/test$/, () => more.testPush()],
  ['DELETE', /^\/api\/reminders\/(\w+)$/, ({ p }) => more.dropDevice(p[0])],
  ['GET', /^\/api\/calendar$/, () => ({ url: `${PUBLIC_URL}/api/calendar/${more.calendarToken()}.ics`, online: SECURE })],
  ['POST', /^\/api\/calendar$/, () => ({ url: `${PUBLIC_URL}/api/calendar/${more.calendarToken(true)}.ics`, online: SECURE })],
  ['GET', /^\/api\/calendar\/([\w-]+)\.ics$/, ({ res, p }) => { if (!more.checkCalendarToken(p[0])) throw new Problem(404, 'Not found'); res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': 'inline; filename="avnis-studio.ics"' }); res.end(more.calendar()); }, 'open'],
  ['POST', /^\/api\/comments\/(\w+)\/hide$/, async ({ p, body }) => { await ig.hide(p[0], body.hidden === true); return { ok: true }; }],
  ['DELETE', /^\/api\/comments\/(\w+)$/, async ({ p }) => { await ig.removeComment(p[0]); return { ok: true }; }],
  ['POST', /^\/api\/comments\/refresh$/, () => ig.comments()],
  ['POST', /^\/api\/comments\/(\w+)\/reply$/, async ({ p, body }) => { await ig.reply(p[0], String(body.message ?? '')); return { ok: true }; }],

  ['GET', /^\/api\/publish$/, () => pub.attempts()],
  ['GET', /^\/api\/publish\/([\w-]+)$/, ({ p }) => review(p[0])],
  ['POST', /^\/api\/publish\/([\w-]+)$/, ({ p, body }) => pub.approve(p[0], body.fingerprint, body.when === 'now' ? 'now' : 'scheduled')],
  ['DELETE', /^\/api\/publish\/([\w-]+)$/, ({ p }) => { pub.withdraw(p[0]); return { ok: true }; }],

  ['GET', /^\/api\/export$/, ({ res, q }) => {
    const zip = new ZipFile(), add = (name: string, data: unknown) => zip.addBuffer(Buffer.from(JSON.stringify(data, null, 2)), name);
    add('records.json', all('SELECT data FROM items').map((r) => JSON.parse(r.data)).filter((x) => !x.deleted));
    add('versions.json', all('SELECT project_id, at, note, data FROM versions').map((v) => ({ ...v, data: JSON.parse(v.data) })));
    add('transcripts.json', all("SELECT subject, result FROM jobs WHERE type = 'transcribe' AND status = 'done'").map((r) => ({ file: r.subject, ...JSON.parse(r.result) })));
    add('instagram.json', all('SELECT data, metrics, fetched FROM ig_media').map((r) => ({ ...JSON.parse(r.data), metrics: JSON.parse(r.metrics), fetched: r.fetched })));
    add('instagram-account.json', social.overview()); add('comments.json', ig.listComments()); add('mentions.json', social.mentions()); add('messages.json', social.threads());
    add('publishing-log.json', pub.attempts());
    if (q.has('files')) for (const f of files.allFiles()) if (f.status !== 'uploading' && fs.existsSync(files.original(f))) zip.addFile(files.original(f), `files/${f.id.slice(0, 8)} ${f.name}`, { compress: false });
    zip.end();
    res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="avni-${new Date().toISOString().slice(0, 10)}.zip"` });
    (zip.outputStream as NodeJS.ReadableStream).pipe(res);
  }],
  ['POST', /^\/api\/erase$/, ({ req, body }) => {
    guard(req, () => passOk(body.passcode), 'That passcode is not right. Nothing was deleted.');
    for (const f of files.allFiles()) files.erase(f.id);
    ig.disconnect(); ig.forget(); for (const k of ['agents', 'ig_owner', 'ig_test', 'calendar', 'vapid', 'sort_auto']) delSetting(k); db.exec('DELETE FROM push_devices; DELETE FROM told');
    tx(() => { for (const t of ['items', 'versions', 'files', 'jobs', 'ai_usage', 'publish_attempts']) run(`DELETE FROM ${t}`); });
    for (const d of ['ig', 'backups', 'letter.txt']) fs.rmSync(path.join(DATA, d), { recursive: true, force: true });
    db.exec('VACUUM; PRAGMA wal_checkpoint(TRUNCATE)');
    return { ok: true };
  }],
];

/** Meta's notifications carry no cookie, only a signature over the exact bytes. */
async function notified(req: IncomingMessage, res: ServerResponse) {
  const parts: Buffer[] = []; let size = 0;
  for await (const b of req) { size += b.length; if (size > 3e6) throw new Problem(413, 'Too much'); parts.push(b); }
  const ok = social.hook(Buffer.concat(parts), String(req.headers['x-hub-signature-256'] ?? ''));
  res.writeHead(ok ? 200 : 403, { 'Content-Type': 'text/plain' }); res.end(ok ? 'ok' : '');
}
async function readJson(req: IncomingMessage) {
  // Only our own pages can send JSON or PUT here with her cookie.
  if (!/^application\/json/.test(req.headers['content-type'] ?? '')) throw new Problem(415, 'Bad request');
  const parts: Buffer[] = [];
  let size = 0;
  for await (const b of req) { size += b.length; if (size > 12e6) throw new Problem(413, 'That is too much to save at once.'); parts.push(b); }
  try { const v = JSON.parse(Buffer.concat(parts).toString('utf8')); if (v && typeof v === 'object') return v; } catch { /* below */ }
  throw new Problem(400, 'Bad request');
}
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json' };
function page(res: ServerResponse, route: string) {
  let file = path.join(DIST, path.normalize(route));
  if (!file.startsWith(DIST + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    if (path.extname(route)) throw new Problem(404, 'Not found');
    file = path.join(DIST, 'index.html');
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': route.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
  fs.createReadStream(file).pipe(res);
}
const send = (res: ServerResponse, code: number, body: unknown) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body ?? null)); };

export const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  if (SECURE) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  try {
    const url = new URL(req.url ?? '/', 'http://x'), route = decodeURIComponent(url.pathname), method = req.method === 'HEAD' ? 'GET' : req.method ?? 'GET';
    const m = /^\/m\/([\w-]+)\/([\w.]+)\/(\d+)\/([\w-]+)\.\w+$/.exec(route);
    if (m && method === 'GET') return files.servePublic(req, res, m[1], m[2], m[3], m[4]);
    if (!route.startsWith('/api/')) return page(res, route);
    if (route === '/api/instagram/webhook' && method === 'POST') return await notified(req, res);
    const hit = routes.find((r) => r[0] === method && r[1].test(route));
    if (!hit) throw new Problem(404, 'Not found');
    if (hit[3] !== 'open' && !signedIn(req)) throw new Problem(401, 'Sign in again.');
    if (method === 'DELETE' && req.headers['x-avni'] !== '1') throw new Problem(400, 'Bad request');
    const out = await hit[2]({ req, res, q: url.searchParams, p: hit[1].exec(route)!.slice(1), body: method === 'POST' ? await readJson(req) : null });
    if (!res.headersSent) send(res, 200, out);
  } catch (e) {
    if (!(e instanceof Problem) && !(e instanceof URIError)) console.error(plain(e), e instanceof Error ? e.stack?.split('\n')[1] : '');
    if (res.headersSent) res.destroy();
    else send(res, e instanceof Problem ? e.status : e instanceof URIError ? 400 : 500, { error: e instanceof Problem ? e.message : 'Something broke on the server. Try again.' });
  }
});
server.requestTimeout = 30 * 60_000; // a slow phone sending a large piece
