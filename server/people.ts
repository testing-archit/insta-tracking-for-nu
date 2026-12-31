// Accounts, sessions and invitations. The app sends no email: an admin copies each link and sends it.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { can, isAccess, type Access, type Me, type Role } from '../shared/access.ts';
import { DATA, Problem, PUBLIC_URL, ROOT, seal, SECURE, sha, unseal } from './config.ts';
import { check, clean, newSecret, recovery } from './areas/safety-codes.ts';
import { log } from './areas/safety-log.ts';
import { all, getSetting, newId, one, run, setSetting, tx } from './db.ts';

const DAY = 864e5, SESSION = 180 * DAY, LINK = 7 * DAY;
interface Row { id: string; email: string; name: string; role: Role; access: string; owner: number; pass: string | null; link: string | null; link_until: number | null; created: number; joined: number | null; seen: number | null; totp: string | null; totp_new: string | null; totp_last: number; recovery: string }
const toMe = (u: Row): Me => ({ id: u.id, name: u.name, email: u.email, role: u.role, access: (JSON.parse(u.access) as unknown[]).filter(isAccess), owner: !!u.owner });
const byId = (id: string) => { const u = one<Row>('SELECT * FROM users WHERE id = ?', id); if (!u) throw new Problem(404, 'That person is no longer on the team.'); return u; };
const cleanEmail = (x: unknown) => { const e = typeof x === 'string' ? x.trim().toLowerCase() : ''; if (e.length > 200 || !/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(e)) throw new Problem(400, 'That doesn’t look like an email address.'); return e; };
const cleanName = (x: unknown) => { const n = typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, 80) : ''; if (!n) throw new Problem(400, 'Add a name.'); return n; };
const cleanRole = (x: unknown): Role => (x === 'admin' ? 'admin' : 'member');
const cleanAccess = (x: unknown) => JSON.stringify([...new Set(Array.isArray(x) ? x.filter(isAccess) : [])]);

// Passwords
export const hashPass = (pass: string, salt = crypto.randomBytes(16)) => `${salt.toString('hex')}:${crypto.scryptSync(pass, salt, 32).toString('hex')}`;
const newPass = (p: unknown) => { if (typeof p !== 'string' || p.length < 8 || p.length > 200) throw new Problem(400, 'Use at least 8 characters for the password.'); return hashPass(p); };
const NOBODY = hashPass(crypto.randomUUID()); // checked when there is no such account, so both answers take equally long
function matches(pass: unknown, stored: string | null | undefined) {
  if (typeof pass !== 'string' || pass.length > 200) return false;
  const [salt, hash] = (stored || NOBODY).split(':'), same = crypto.timingSafeEqual(crypto.scryptSync(pass, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
  return same && !!stored;
}
const tries = new Map<string, { n: number; at: number }>();
const addr = (req: IncomingMessage) => String(req.headers['x-forwarded-for'] ?? '').split(',').pop()!.trim() || req.socket.remoteAddress || '';
/** Eight wrong tries from one place, or thirty against one account, and it closes for 15 minutes. */
function guard(req: IncomingMessage, who: string, ok: () => boolean, message: string, only?: [string, number][]) {
  const keys: [string, number][] = only ?? [[addr(req), 8], ...(who ? [[`for ${who.slice(0, 200)}`, 30] as [string, number]] : [])];
  for (const [k, max] of keys) { const t = tries.get(k); if (t && Date.now() - t.at > 15 * 60_000) tries.delete(k); else if (t && t.n >= max) throw new Problem(429, 'Too many tries. Wait 15 minutes, then try again.'); }
  if (ok()) { for (const [k] of keys) tries.delete(k); return; }
  for (const [k] of keys) { const c = tries.get(k) ?? { n: 0, at: Date.now() }; c.n++; tries.set(k, c); }
  while (tries.size > 5000) tries.delete(tries.keys().next().value!);
  throw new Problem(403, message);
}
/** Asks for the password again before something that can’t be undone. */
export const confirm = (req: IncomingMessage, me: Me, pass: unknown, message: string) => guard(req, me.email, () => matches(pass, byId(me.id).pass), message);

// Sessions
const cookieOf = (req: IncomingMessage) => /(?:^|;\s*)avni=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
const setCookie = (res: ServerResponse, v: string, ms: number) => res.setHeader('Set-Cookie', `avni=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ms / 1000}${SECURE ? '; Secure' : ''}`);
const deviceOf = (req: IncomingMessage) => { const u = String(req.headers['user-agent'] ?? ''), at = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac OS/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : '', by = /Edg\//.test(u) ? 'Edge' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : ''; return [by, at].filter(Boolean).join(' on ') || 'Unknown device'; };
function start(req: IncomingMessage, res: ServerResponse, userId: string) {
  const token = crypto.randomBytes(32).toString('base64url');
  run('DELETE FROM sessions WHERE expires < ?', Date.now());
  run('INSERT INTO sessions (hash, user_id, expires, device, started, seen) VALUES (?, ?, ?, ?, ?, ?)', sha(token), userId, Date.now() + SESSION, deviceOf(req), Date.now(), Date.now());
  setCookie(res, token, SESSION);
}
/** Who is asking. Role and access are read fresh each time, so a change counts from the next tap. */
export function whoIs(req: IncomingMessage): Me | null {
  const c = cookieOf(req), u = c ? one<Row>('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires > ?', sha(c), Date.now()) : undefined;
  if (!u) return null;
  if (Date.now() - (u.seen ?? 0) > 60_000) { run('UPDATE users SET seen = ? WHERE id = ?', Date.now(), u.id); run('UPDATE sessions SET seen = ? WHERE hash = ?', Date.now(), sha(c!)); }
  return toMe(u);
}
/** Someone who keeps coming back stays signed in. */
export function extend(req: IncomingMessage, res: ServerResponse) {
  const c = cookieOf(req), s = c && one<{ expires: number }>('SELECT expires FROM sessions WHERE hash = ?', sha(c));
  if (c && s && s.expires < Date.now() + SESSION / 2) { run('UPDATE sessions SET expires = ? WHERE hash = ?', Date.now() + SESSION, sha(c)); setCookie(res, c, SESSION); }
}
export function login(req: IncomingMessage, res: ServerResponse, body: any) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 200) : '', u = one<Row>('SELECT * FROM users WHERE email = ?', email);
  try { guard(req, email, () => matches(body.password, u?.pass), 'That email and password don’t match. Check both and try again.'); } catch (e) { if (u?.pass) log(null, 'Wrong password for an account', u.name, `wrong-${u.id}`); throw e; }
  if (u!.totp) { if (!body.code) return { needs: 'code' }; checkCode(u!, body.code); }
  start(req, res, u!.id); log(toMe(u!), 'Signed in', deviceOf(req));
  return { me: toMe(u!) };
}
export function logout(req: IncomingMessage, res: ServerResponse) { run('DELETE FROM sessions WHERE hash = ?', sha(cookieOf(req)!)); setCookie(res, '', 0); return { ok: true }; }
export function changePassword(req: IncomingMessage, res: ServerResponse, me: Me, body: any) {
  const next = newPass(body.next);
  confirm(req, me, body.current, 'Your current password is not right.');
  tx(() => { run('UPDATE users SET pass = ?, link = NULL, link_until = NULL WHERE id = ?', next, me.id); run('DELETE FROM sessions WHERE user_id = ?', me.id); });
  start(req, res, me.id); log(me, 'Changed their password');
  return { ok: true };
}

// Two-step sign-in: a code from her authenticator app after the password. A password link turns it off, so nobody is locked out for good.
const useStep = (id: string, step: number) => run('UPDATE users SET totp_last = ? WHERE id = ?', step, id);
/** Takes a code from the app, or one of the recovery codes, which then stops working. */
function checkCode(u: Row, code: unknown) {
  guard(null as never, '', () => {
    const step = check(unseal(u.totp!), code, u.totp_last); if (step) { useStep(u.id, step); return true; }
    const left: string[] = JSON.parse(u.recovery), used = sha(clean(code)); if (clean(code).length !== 10 || !left.includes(used)) return false;
    run('UPDATE users SET recovery = ? WHERE id = ?', JSON.stringify(left.filter((x) => x !== used)), u.id); log(toMe(u), 'Used a recovery code', `${left.length - 1} left`); return true;
  }, 'That code isn’t right, or it has run out. Try the newest one.', [[`code ${u.id}`, 10]]);
}
export const twoStep = (me: Me) => { const u = byId(me.id); return { on: !!u.totp, left: (JSON.parse(u.recovery) as string[]).length }; };
export function startTwoStep(req: IncomingMessage, me: Me, body: any) {
  confirm(req, me, body.password, 'That password is not right.');
  if (byId(me.id).totp) throw new Problem(409, 'Two-step sign-in is already on.');
  const secret = newSecret(); run('UPDATE users SET totp_new = ? WHERE id = ?', seal(secret), me.id);
  return { secret, link: `otpauth://totp/${encodeURIComponent(`Avni’s Studio:${me.email}`)}?secret=${secret}&issuer=${encodeURIComponent('Avni’s Studio')}` };
}
export function finishTwoStep(me: Me, body: any) {
  const u = byId(me.id); if (!u.totp_new) throw new Problem(409, 'Start again, so there is a key to check against.');
  let step = 0; guard(null as never, '', () => !!(step = check(unseal(u.totp_new!), body.code)), 'That code isn’t right. Check that the key was copied whole and use the newest code.', [[`new code ${u.id}`, 10]]);
  const r = recovery(); run('UPDATE users SET totp = totp_new, totp_new = NULL, totp_last = ?, recovery = ? WHERE id = ?', step, JSON.stringify(r.kept), me.id); log(me, 'Turned on two-step sign-in');
  return { codes: r.shown, ...twoStep(me) };
}
export function stopTwoStep(req: IncomingMessage, me: Me, body: any) {
  confirm(req, me, body.password, 'That password is not right.'); const u = byId(me.id); if (u.totp) checkCode(u, body.code);
  run("UPDATE users SET totp = NULL, totp_new = NULL, recovery = '[]' WHERE id = ?", me.id); log(me, 'Turned off two-step sign-in'); return twoStep(me);
}
// Signed-in devices. A session's hash never leaves the server, only the start of it.
export const sessions = (req: IncomingMessage, me: Me) => { const mine = sha(cookieOf(req)!); return all<{ hash: string; device: string; started: number | null; seen: number | null }>('SELECT hash, device, started, seen FROM sessions WHERE user_id = ? AND expires > ? ORDER BY seen DESC', me.id, Date.now()).map((s) => ({ id: s.hash.slice(0, 16), device: s.device || 'Signed in before this list existed', started: s.started, seen: s.seen, here: s.hash === mine })); };
export function endSession(req: IncomingMessage, me: Me, id: string) { run('DELETE FROM sessions WHERE user_id = ? AND substr(hash, 1, 16) = ? AND hash <> ?', me.id, id, sha(cookieOf(req)!)); log(me, 'Signed out another device'); return sessions(req, me); }
export function endOthers(req: IncomingMessage, me: Me) { run('DELETE FROM sessions WHERE user_id = ? AND hash <> ?', me.id, sha(cookieOf(req)!)); log(me, 'Signed out all other devices'); return sessions(req, me); }
export function signOutPerson(me: Me, id: string) { if (byId(id).id === me.id) throw new Problem(400, 'To sign out your own devices, use Your account.'); run('DELETE FROM sessions WHERE user_id = ?', id); return team(); }

// Links: one for each new person, or for a forgotten password. Only a hash is kept, so a lost link is replaced, not looked up.
const GONE = 'This link has been used or has run out. Ask an admin for a new one.';
function newLink(id: string, lasts = LINK) {
  const code = crypto.randomBytes(24).toString('base64url');
  run('UPDATE users SET link = ?, link_until = ? WHERE id = ?', sha(code), Date.now() + lasts, id);
  return `${PUBLIC_URL}/#invite=${code}`;
}
const byLink = (code: unknown) => (typeof code === 'string' && code.length < 100 ? one<Row>('SELECT * FROM users WHERE link = ? AND link_until > ?', sha(code), Date.now()) : undefined);
export function readLink(req: IncomingMessage, body: any) {
  const u = byLink(body.invite);
  guard(req, '', () => !!u, GONE);
  return { email: u!.email, name: u!.name, role: u!.role, back: !!u!.pass };
}
export function join(req: IncomingMessage, res: ServerResponse, body: any) {
  const u = byLink(body.invite);
  guard(req, '', () => !!u, GONE);
  const name = cleanName(body.name), pass = newPass(body.password), id = u!.id;
  tx(() => { run('UPDATE users SET name = ?, pass = ?, link = NULL, link_until = NULL, totp = NULL, totp_new = NULL, recovery = ?, joined = COALESCE(joined, ?) WHERE id = ?', name, pass, '[]', Date.now(), id); run('DELETE FROM sessions WHERE user_id = ?', id); });
  start(req, res, id); log(toMe(byId(id)), u!.pass ? 'Chose a new password with a link' : 'Joined the studio', u!.totp ? 'This turned off their two-step sign-in' : '');
  return { me: toMe(byId(id)) };
}

// The team, for admins
export const team = () => ({ online: SECURE, people: all<Row>('SELECT * FROM users ORDER BY owner DESC, role, created').map((u) => ({ ...toMe(u), twoStep: !!u.totp, joined: !!u.pass, seen: u.seen, linkUntil: u.link && u.link_until! > Date.now() ? u.link_until : null })) });
export function invite(body: any) {
  const email = cleanEmail(body.email), name = cleanName(body.name), id = newId();
  if (one('SELECT 1 FROM users WHERE email = ?', email)) throw new Problem(409, 'Someone with that email is already on the team.');
  if (one<{ n: number }>('SELECT COUNT(*) AS n FROM users')!.n >= 50) throw new Problem(409, 'The team is full. Remove someone first.');
  run('INSERT INTO users (id, email, name, role, access, created) VALUES (?, ?, ?, ?, ?, ?)', id, email, name, cleanRole(body.role), cleanAccess(body.access), Date.now());
  return { id, link: newLink(id), ...team() };
}
export function change(me: Me, id: string, body: any) {
  const u = byId(id), role = cleanRole(body.role ?? u.role), access = body.access === undefined ? u.access : cleanAccess(body.access);
  if (role !== u.role && u.owner) throw new Problem(403, 'This is their studio, so they stay an admin.');
  if (role !== u.role && u.id === me.id) throw new Problem(403, 'You can’t change your own role. Ask another admin.');
  run('UPDATE users SET role = ?, access = ? WHERE id = ?', role, access, id);
  if (role !== 'admin') run('DELETE FROM push_devices WHERE user_id = ?', id); // reminders are for admins
  return team();
}
export const relink = (id: string) => ({ link: newLink(byId(id).id), ...team() });
export function removePerson(me: Me, id: string) {
  const u = byId(id);
  if (u.owner) throw new Problem(403, 'This is their studio, so they can’t be removed.');
  if (u.id === me.id) throw new Problem(403, 'You can’t remove yourself. Ask another admin.');
  run('DELETE FROM users WHERE id = ?', id); // their sessions go with them
  return team();
}
export const allowed = (me: Me, need: Access | 'admin') => can(me, need);

// The first admins come from seed.admins.json or ADMIN_EMAILS, never from the code, and each is added once.
function firstAdmins(): { email: string; name: string; owner?: boolean; pass?: string }[] {
  if (process.env.ADMIN_EMAILS) return process.env.ADMIN_EMAILS.split(',').map((x) => x.trim()).filter(Boolean).map((email, i) => ({ email, name: email.split('@')[0], owner: i === 0 }));
  const file = path.join(ROOT, 'seed.admins.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
}
const LINKS = path.join(DATA, 'invite.txt');
export function addFirstAdmins() {
  const done: string[] = JSON.parse(getSetting('first_admins') ?? '[]'), links: string[] = [];
  for (const a of firstAdmins()) {
    const email = cleanEmail(a.email);
    if (done.includes(email) || one('SELECT 1 FROM users WHERE email = ?', email)) continue;
    const id = newId(), pass = /^[\da-f]{32}:[\da-f]{64}$/.test(a.pass ?? '') ? a.pass! : null;
    run('INSERT INTO users (id, email, name, role, owner, pass, created, joined) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, email, cleanName(a.name), 'admin', a.owner ? 1 : 0, pass, Date.now(), pass ? Date.now() : null);
    if (!pass) links.push(newLink(id, 30 * DAY));
    done.push(email); setSetting('first_admins', JSON.stringify(done));
  }
  if (links.length) { fs.writeFileSync(LINKS, `${links.join('\n')}\n`, { mode: 0o600 }); console.log(`Sign-up links written to ${LINKS}`); } else if (!one("SELECT 1 FROM users WHERE role = 'admin' AND pass IS NULL")) fs.rmSync(LINKS, { force: true }); // kept until every admin has joined
  if (!one('SELECT 1 FROM users')) console.log('Nobody can sign in yet. Set ADMIN_EMAILS or add seed.admins.json, then restart. See README.md.');
}
/** The way back in from the server itself, when no admin can sign in. */
export function linkFor(email: string) {
  const u = one<Row>('SELECT * FROM users WHERE email = ?', cleanEmail(email));
  if (!u) throw new Problem(404, 'Nobody on the team has that email.');
  return newLink(u.id);
}
