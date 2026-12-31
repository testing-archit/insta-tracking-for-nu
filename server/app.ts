import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ZipFile } from 'yazl';
import { hiddenKinds, type Me } from '../shared/access.ts';
import { retime, toCsv, toEdl, toSrt, toVtt } from '../shared/edit.ts';
import { setLimits, usage } from './ai/provider.ts';
import { tasks, voice } from './ai/tasks.ts';
import { DATA, MAX_STORAGE, plain, Problem, PUBLIC_URL, ROOT, SECURE } from './config.ts';
import { all, allItems, db, delSetting, getItem, keepVersion, one, run, sync, tx } from './db.ts';
import * as areas from './areas/index.ts';
import { changed, watch } from './areas/safety-log.ts';
import * as files from './files.ts';
import * as agents from './agents.ts';
import * as ig from './instagram.ts';
import * as social from './social.ts';
import * as more from './more.ts';
import { faceIcon } from './media.ts';
import { forSubject, getJob, latest, once } from './jobs.ts';
import * as people from './people.ts';
import * as pub from './publish.ts';
import { freshen, page, POLICY } from './pages.ts';
import type { Route } from './route.ts';
import { autoTranscribe, posts } from './work.ts';


const TUTORIAL = path.join(DATA, 'tutorial.mp4');
const letter = () => { const f = path.join(DATA, 'letter.txt'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : ''; };
const takeFor = (fileId: string) => getItem('take', `take-${fileId}`);
const review = (id: string) => {
  const p = getItem('project', id);
  if (!p) throw new Problem(404, 'Save the project first, then try again.');
  return { fingerprint: pub.fingerprint(p), problems: pub.problems(p), reminders: pub.reminders(p), attempt: pub.live(id) ?? null, canPublish: ig.status().can.publish, username: ig.account()?.username ?? '' };
};

const FACE = path.join(DATA, 'ig', 'profile.jpg');
/** Made once for each size, and again when the photo changes. Without a photo, the drawn icon. */
async function icon(size: number) {
  const drawn = path.join(ROOT, 'public', size === 64 ? 'favicon-32.png' : `icon-${size}.png`);
  // A picture picked for the icon wins over her Instagram one. It lives with the data, never in the repo.
  const picked = path.join(DATA, 'ig', 'icon-photo.jpg'), chosen = fs.existsSync(picked), photo = chosen ? picked : FACE;
  if (!fs.existsSync(photo)) return drawn;
  const out = path.join(DATA, 'ig', `${chosen ? 'picked' : 'icon'}-${size}.png`);
  if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(photo).mtimeMs) try { await faceIcon(photo, size, out, chosen); } catch (e) { console.error('Icon:', plain(e)); return drawn; }
  return out;
}
/** Her photos take turns, one a day in India: square files named face-1.jpg, face-2.jpg… that live with the data, never in the repo. */
const todaysFace = (ahead = 0) => {
  const dir = path.join(DATA, 'ig'), all = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^face-\d+\.jpg$/.test(f)).sort() : [];
  return ahead < Math.max(1, all.length) && all.length ? path.join(dir, all[(Math.floor((Date.now() + 5.5 * 3_600_000) / 86_400_000) + ahead) % all.length]) : null;
};
async function tabIcon() {
  const face = todaysFace(); if (!face) return icon(64);
  const out = face.replace(/\.jpg$/, '-tab.png');
  if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(face).mtimeMs) try { await faceIcon(face, 64, out, true); } catch (e) { console.error('Icon:', plain(e)); return icon(64); }
  return out;
}
const NOT_YOURS = 'You don’t have access to this. An admin can switch it on under Team.', MONEY_TASKS = ['contract', 'inquiry', 'dealreply'];
/** A contract's pages are as private as the contract, and so are permission proof, tax certificates and receipts. */
const lockedFile = (me: Me, id: string) => !people.allowed(me, 'money') && [...allItems('contract'), ...allItems('permission'), ...allItems('taxcert'), ...allItems('money')].some((c) => c.fileIds.includes(id)) || (!people.allowed(me, 'money') && getItem('kit', 'kit')?.pdfId === id);

const routes: Route[] = [
  ['GET', /^\/api\/me$/, ({ req, res }) => { const me = people.whoIs(req); if (me) people.extend(req, res); return { me, photo: fs.existsSync(FACE) }; }, 'open'],
  // The one picture shown before signing in: her Instagram profile photo, which is public there too.
  ['GET', /^\/api\/tutorial$/, () => ({ ready: fs.existsSync(TUTORIAL) }), 'admin'],
  ['GET', /^\/api\/tutorial\/video$/, ({ req, res }) => files.serve(req, res, TUTORIAL, 'video/mp4'), 'admin'],
  ['GET', /^\/api\/photo$/, ({ req, res }) => files.serve(req, res, FACE, 'image/jpeg'), 'open'],
  ['GET', /^\/api\/icon\/today\.png$/, async ({ req, res }) => files.serve(req, res, await tabIcon(), 'image/png'), 'open'],
  // Nothing at all, not an error, when no photos have been picked: the page shows initials instead.
  ['GET', /^\/api\/photo\/(?:today|next\/([1-9]))$/, ({ req, res, p }) => { const face = todaysFace(Number(p[0] ?? 0)); if (face) return files.serve(req, res, face, 'image/jpeg'); res.writeHead(204, { 'Cache-Control': 'no-store' }); res.end(); }],
  ['GET', /^\/api\/icon\/(64|180|192|512)\.png$/, async ({ req, res, p }) => files.serve(req, res, await icon(Number(p[0])), 'image/png'), 'open'],
  ['GET', /^\/api\/health$/, () => { one('SELECT 1'); return { ok: true, build: process.env.BUILD || 'local' }; }, 'open'],
  ['POST', /^\/api\/login$/, ({ req, res, body }) => people.login(req, res, body), 'open'],
  ['POST', /^\/api\/invite$/, ({ req, body }) => people.readLink(req, body), 'open'],
  ['POST', /^\/api\/join$/, ({ req, res, body }) => people.join(req, res, body), 'open'],
  ['GET', /^\/api\/kit$/, () => {
    const k = getItem('kit', 'kit');
    if (!k?.published) throw new Problem(404, 'Not published');
    const { name, handle, city, bio, about, email, photo, stats, statsDate, work, rates, showRates } = k;
    return { name, handle, city, bio, about, email, photo, stats, statsDate, work, rates: rates.map((r) => (showRates ? r : { what: r.what })) };
  }, 'open'],
  ['GET', /^\/api\/instagram\/callback$/, async ({ res, q }) => { const r = await ig.callback(q); res.writeHead(302, { Location: `/#/profile/settings/${r}` }); res.end(); }, 'open'],

  ['POST', /^\/api\/logout$/, ({ req, res }) => people.logout(req, res)],
  ['POST', /^\/api\/password$/, ({ req, res, me, body }) => people.changePassword(req, res, me, body)],
  ['GET', /^\/api\/team$/, () => people.team(), 'admin'],
  ['POST', /^\/api\/team$/, ({ body }) => people.invite(body), 'admin'],
  ['POST', /^\/api\/team\/([\w-]+)$/, ({ me, p, body }) => people.change(me, p[0], body), 'admin'],
  ['POST', /^\/api\/team\/([\w-]+)\/link$/, ({ p }) => people.relink(p[0]), 'admin'],
  ['DELETE', /^\/api\/team\/([\w-]+)$/, ({ me, p }) => people.removePerson(me, p[0]), 'admin'],
  ['POST', /^\/api\/sync$/, ({ me, body }) => { if (!Array.isArray(body.changes) || body.changes.length > 5000) throw new Problem(400, 'Bad request'); return { ...sync(body.since, body.changes, hiddenKinds(me), changed(me)), me, letter: me.role === 'admin' ? letter() : '' }; }],

  ['GET', /^\/api\/versions\/([\w-]+)$/, ({ p }) => all('SELECT id, at, note, data FROM versions WHERE project_id = ? ORDER BY id DESC', p[0]).map((v) => ({ ...v, data: JSON.parse(v.data) }))],
  ['POST', /^\/api\/versions\/([\w-]+)$/, ({ p, body }) => { keepVersion(p[0], String(body.note ?? '')); return { ok: true }; }],

  ['GET', /^\/api\/files$/, ({ me }) => ({ files: files.allFiles().filter((f) => !lockedFile(me, f.id)).map(files.view), used: files.stored(), max: MAX_STORAGE })],
  ['POST', /^\/api\/files$/, ({ me, body }) => files.begin(body.name, body.size, '', typeof body.print === 'string' ? body.print.slice(0, 100) : '', me.id)],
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

  ['POST', /^\/api\/ai\/(\w+)$/, ({ me, p, body }) => { if (!Object.hasOwn(tasks, p[0])) throw new Problem(404, 'Not found'); if (MONEY_TASKS.includes(p[0]) && !people.allowed(me, 'money')) throw new Problem(403, NOT_YOURS); if (p[0] === 'numbers' && lockedFile(me, String(body.id))) throw new Problem(403, NOT_YOURS); return tasks[p[0]]({ id: typeof body.id === 'string' ? body.id : undefined, text: typeof body.text === 'string' ? body.text.slice(0, 20_000) : undefined }); }],
  ['GET', /^\/api\/usage$/, () => ({ ...usage(), voice: voice().known, storage: { used: files.stored(), max: MAX_STORAGE } })],
  ['POST', /^\/api\/limits$/, ({ body }) => { setLimits(body); return usage(); }, 'admin'],

  ['GET', /^\/api\/agents$/, () => agents.list(), 'agents'],
  ['POST', /^\/api\/agents\/(\w+)$/, ({ p, body }) => { agents.setOn(p[0], !!body.on); return agents.list(); }, 'agents'],
  ['POST', /^\/api\/agents\/(\w+)\/run$/, ({ p }) => ({ job: agents.start(p[0]) }), 'agents'],
  ['POST', /^\/api\/chat$/, ({ body }) => agents.chat(body.messages), 'agents'],

  ['GET', /^\/api\/results$/, () => ({ posts: posts(), instagram: ig.status(), fresh: ig.library().filter((m) => m.isNew && !posts().some((p) => p.igMediaId === m.id && p.projectId)).map((m) => ({ id: m.id, type: m.type })), winners: more.doingWell() })],
  ['POST', /^\/api\/memo$/, () => ({ job: once('memo', 'memo') })],

  ['GET', /^\/api\/instagram$/, () => ({ ...ig.status(), job: latest('ig-import', 'instagram') ?? null })],
  ['POST', /^\/api\/instagram\/connect$/, () => ({ url: ig.connectUrl() }), 'admin'],
  ['POST', /^\/api\/instagram\/disconnect$/, () => { ig.disconnect(); return ig.status(); }, 'admin'],
  ['POST', /^\/api\/instagram\/import$/, () => { if (!ig.account()) throw new Problem(409, 'Connect Instagram first.'); return { job: once('ig-import', 'instagram') }; }],
  ['GET', /^\/api\/instagram\/thumb\/(\d+)$/, ({ req, res, p }) => files.serve(req, res, path.join(DATA, 'ig', `${p[0]}.jpg`), 'image/jpeg')],
  ['GET', /^\/api\/instagram\/picture$/, ({ req, res }) => files.serve(req, res, FACE, 'image/jpeg')],
  ['GET', /^\/api\/instagram\/overview$/, () => social.overview()],
  ['GET', /^\/api\/instagram\/posts$/, () => ig.library()],
  ['POST', /^\/api\/instagram\/refresh$/, () => social.refresh()],
  ['POST', /^\/api\/instagram\/posts\/(\d+)\/comments$/, async ({ p, body }) => { await ig.allowComments(p[0], body.on === true); return { ok: true }; }, 'inbox'],
  ['GET', /^\/api\/instagram\/mentions$/, () => social.mentions(), 'inbox'],
  ['POST', /^\/api\/instagram\/mentions\/([\w-]+)\/reply$/, async ({ p, body }) => { await social.replyToMention(p[0], body.message); return { ok: true }; }, 'inbox'],
  ['GET', /^\/api\/instagram\/messages$/, () => social.threads(), 'inbox'],
  ['POST', /^\/api\/instagram\/messages\/(\w+)$/, async ({ p, body }) => { await social.sendMessage(p[0], body.message); return { ok: true }; }, 'inbox'],
  ['GET', /^\/api\/instagram\/webhook$/, ({ res, q }) => { const say = social.verifyHook(q); res.writeHead(say === null ? 403 : 200, { 'Content-Type': 'text/plain' }); res.end(say ?? ''); }, 'open'],
  ['GET', /^\/api\/comments$/, () => ig.listComments(), 'inbox'],
  ['POST', /^\/api\/comments\/sort$/, () => more.sortComments(), 'inbox'],
  ['POST', /^\/api\/comments\/(\w+)\/private$/, async ({ p, body }) => { await more.answerPrivately(p[0], body.message); return { ok: true }; }, 'inbox'],
  ['POST', /^\/api\/instagram\/posts\/(\d+)\/write$/, async ({ p, body }) => { await more.commentOn(p[0], body.message); return { ok: true }; }, 'inbox'],
  ['GET', /^\/api\/instagram\/people$/, () => more.people(), 'inbox'],
  ['POST', /^\/api\/instagram\/openings$/, () => more.readOpenings()],
  ['GET', /^\/api\/reminders$/, () => more.devices(), 'admin'],
  ['POST', /^\/api\/reminders$/, ({ me, body }) => more.addDevice(body, me.id), 'admin'],
  ['POST', /^\/api\/reminders\/test$/, () => more.testPush(), 'admin'],
  ['DELETE', /^\/api\/reminders\/(\w+)$/, ({ p }) => more.dropDevice(p[0]), 'admin'],
  ['GET', /^\/api\/calendar$/, () => ({ url: `${PUBLIC_URL}/api/calendar/${more.calendarToken()}.ics`, online: SECURE }), 'admin'],
  ['POST', /^\/api\/calendar$/, () => ({ url: `${PUBLIC_URL}/api/calendar/${more.calendarToken(true)}.ics`, online: SECURE }), 'admin'],
  ['GET', /^\/api\/calendar\/([\w-]+)\.ics$/, ({ res, p }) => { if (!more.checkCalendarToken(p[0])) throw new Problem(404, 'Not found'); res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': 'inline; filename="avnis-studio.ics"' }); res.end(more.calendar()); }, 'open'],
  ['POST', /^\/api\/comments\/(\w+)\/hide$/, async ({ p, body }) => { await ig.hide(p[0], body.hidden === true); return { ok: true }; }, 'inbox'],
  ['DELETE', /^\/api\/comments\/(\w+)$/, async ({ p }) => { await ig.removeComment(p[0]); return { ok: true }; }, 'inbox'],
  ['POST', /^\/api\/comments\/refresh$/, () => ig.comments(), 'inbox'],
  ['POST', /^\/api\/comments\/(\w+)\/reply$/, async ({ p, body }) => { await ig.reply(p[0], String(body.message ?? '')); return { ok: true }; }, 'inbox'],

  ['GET', /^\/api\/publish$/, () => pub.attempts()],
  ['GET', /^\/api\/publish\/([\w-]+)$/, ({ p }) => review(p[0])],
  ['POST', /^\/api\/publish\/([\w-]+)$/, ({ me, p, body }) => pub.approve(p[0], body.fingerprint, body.when === 'now' ? 'now' : 'scheduled', me.name), 'post'],
  ['DELETE', /^\/api\/publish\/([\w-]+)$/, ({ p }) => { pub.withdraw(p[0]); return { ok: true }; }, 'post'],

  ['GET', /^\/api\/export$/, ({ res, q }) => {
    const zip = new ZipFile(), add = (name: string, data: unknown) => zip.addBuffer(Buffer.from(JSON.stringify(data, null, 2)), name);
    add('records.json', all('SELECT data FROM items').map((r) => JSON.parse(r.data)).filter((x) => !x.deleted));
    add('versions.json', all('SELECT project_id, at, note, data FROM versions').map((v) => ({ ...v, data: JSON.parse(v.data) })));
    add('transcripts.json', all("SELECT subject, result FROM jobs WHERE type = 'transcribe' AND status = 'done'").map((r) => ({ file: r.subject, ...JSON.parse(r.result) })));
    add('instagram.json', all('SELECT data, metrics, fetched FROM ig_media').map((r) => ({ ...JSON.parse(r.data), metrics: JSON.parse(r.metrics), fetched: r.fetched })));
    add('instagram-account.json', social.overview()); add('comments.json', ig.listComments()); add('mentions.json', social.mentions()); add('messages.json', social.threads());
    add('publishing-log.json', pub.attempts());
    for (const [name, data] of Object.entries(areas.copies())) add(name, data);
    if (q.has('files')) for (const f of files.allFiles()) if (f.status !== 'uploading' && fs.existsSync(files.original(f))) zip.addFile(files.original(f), `files/${f.id.slice(0, 8)} ${f.name}`, { compress: false });
    zip.end();
    res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="avni-${new Date().toISOString().slice(0, 10)}.zip"` });
    (zip.outputStream as NodeJS.ReadableStream).pipe(res);
  }, 'admin'],
  ['POST', /^\/api\/erase$/, ({ req, me, body }) => { // accounts stay, so people can still sign in
    people.confirm(req, me, body.password, 'That password is not right. Nothing was deleted.');
    for (const f of files.allFiles()) files.erase(f.id);
    ig.disconnect(); ig.forget(); for (const k of ['agents', 'ig_owner', 'ig_test', 'calendar', 'vapid', 'sort_auto']) delSetting(k); db.exec('DELETE FROM push_devices; DELETE FROM told');
    tx(() => { for (const t of ['items', 'versions', 'files', 'jobs', 'ai_usage', 'publish_attempts']) run(`DELETE FROM ${t}`); });
    areas.wipe();
    for (const d of ['ig', 'backups', 'letter.txt', 'tutorial.mp4']) fs.rmSync(path.join(DATA, d), { recursive: true, force: true });
    db.exec('VACUUM; PRAGMA wal_checkpoint(TRUNCATE)');
    return { ok: true };
  }, 'admin'],
  ...areas.routes,
];

/** Meta's notifications carry no cookie, only a signature over the exact bytes. */
async function notified(req: IncomingMessage, res: ServerResponse) {
  const parts: Buffer[] = []; let size = 0;
  for await (const b of req) { size += b.length; if (size > 3e6) throw new Problem(413, 'Too much'); parts.push(b); }
  const ok = social.hook(Buffer.concat(parts), String(req.headers['x-hub-signature-256'] ?? ''));
  res.writeHead(ok ? 200 : 403, { 'Content-Type': 'text/plain' }); res.end(ok ? 'ok' : '');
}
async function readJson(req: IncomingMessage) {
  // Only our own pages can send JSON or PUT here with someone's cookie.
  if (!/^application\/json/.test(req.headers['content-type'] ?? '')) throw new Problem(415, 'Bad request');
  const parts: Buffer[] = [];
  let size = 0;
  for await (const b of req) { size += b.length; if (size > 12e6) throw new Problem(413, 'That is too much to save at once.'); parts.push(b); }
  try { const v = JSON.parse(Buffer.concat(parts).toString('utf8')); if (v && typeof v === 'object') return v; } catch { /* below */ }
  throw new Problem(400, 'Bad request');
}
const send = (res: ServerResponse, code: number, body: unknown) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body ?? null)); };

export const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
  res.setHeader('Content-Security-Policy', POLICY);
  if (SECURE) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  try {
    const url = new URL(req.url ?? '/', 'http://x'), route = decodeURIComponent(url.pathname), method = req.method === 'HEAD' ? 'GET' : req.method ?? 'GET';
    const m = /^\/m\/([\w-]+)\/([\w.]+)\/(\d+)\/([\w-]+)\.\w+$/.exec(route);
    if (m && method === 'GET') return files.servePublic(req, res, m[1], m[2], m[3], m[4]);
    if (!route.startsWith('/api/')) return await page(req, res, route);
    if (route === '/api/instagram/webhook' && method === 'POST') return await notified(req, res);
    const hit = routes.find((r) => r[0] === method && r[1].test(route));
    if (!hit) throw new Problem(404, 'Not found');
    const me = hit[3] === 'open' ? null : people.whoIs(req), p = hit[1].exec(route)!.slice(1);
    if (hit[3] !== 'open') {
      if (!me) throw new Problem(401, 'Sign in again.');
      if (hit[3] && !people.allowed(me, hit[3])) throw new Problem(403, NOT_YOURS);
      if (route.startsWith('/api/files/') && lockedFile(me, p[0])) throw new Problem(403, NOT_YOURS);
    }
    if (method === 'DELETE' && req.headers['x-avni'] !== '1') throw new Problem(400, 'Bad request');
    const body = method === 'POST' ? await readJson(req) : null, done = watch(me, method, route, body);
    const out = await hit[2]({ req, res, q: url.searchParams, p, me: me!, body });
    done();
    if (method !== 'GET') await freshen(server).catch((e) => console.error('Public pages:', plain(e)));
    if (!res.headersSent) send(res, 200, out);
  } catch (e) {
    if (!(e instanceof Problem) && !(e instanceof URIError)) console.error(plain(e), e instanceof Error ? e.stack?.split('\n')[1] : '');
    if (res.headersSent) res.destroy();
    else send(res, e instanceof Problem ? e.status : e instanceof URIError ? 400 : 500, { error: e instanceof Problem ? e.message : 'Something broke on the server. Try again.' });
  }
});
server.requestTimeout = 30 * 60_000; // a slow phone sending a large piece
