// Locks a backup with a passphrase, opens it again, and sends it to a place she controls.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import { Problem } from '../config.ts';

// "AVNIBAK1", 16 bytes of salt, 12 of nonce, then the gzipped file under AES-256-GCM, then its 16-byte tag.
const MARK = Buffer.from('AVNIBAK1'), HEAD = MARK.length + 28;
const keyOf = (secret: string, salt: Buffer) => crypto.scryptSync(secret.normalize('NFKC'), salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
export async function lock(from: string, to: string, secret: string) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', keyOf(secret, salt), iv);
  fs.writeFileSync(to, Buffer.concat([MARK, salt, iv]), { mode: 0o600 });
  await pipeline(fs.createReadStream(from), createGzip(), c, fs.createWriteStream(to, { flags: 'a' }));
  fs.appendFileSync(to, c.getAuthTag());
}
export async function unlock(from: string, to: string, secret: string) {
  const size = fs.statSync(from).size, fd = fs.openSync(from, 'r'), head = Buffer.alloc(HEAD), tag = Buffer.alloc(16);
  try { fs.readSync(fd, head, 0, HEAD, 0); if (size > HEAD + 16) fs.readSync(fd, tag, 0, 16, size - 16); } finally { fs.closeSync(fd); }
  if (size <= HEAD + 16 || !head.subarray(0, 8).equals(MARK)) throw new Problem(400, 'That isn’t a backup from this app.');
  const d = crypto.createDecipheriv('aes-256-gcm', keyOf(secret, head.subarray(8, 24)), head.subarray(24, 36)); d.setAuthTag(tag);
  try { await pipeline(fs.createReadStream(from, { start: HEAD, end: size - 17 }), d, createGunzip(), fs.createWriteStream(to, { fd: fs.openSync(to, 'w', 0o600) })); } // opened first, so a failure can't leave a file made after the clean-up
  catch { fs.rmSync(to, { force: true }); throw new Problem(400, 'That passphrase doesn’t open this backup, or the file is damaged.'); }
}

// Off-server copies. Set in .env and off when it isn't set.
const env = process.env;
interface S3 { endpoint: string; bucket: string; region: string; id: string; secret: string }
const s3 = (): S3 | null => (env.BACKUP_S3_BUCKET && env.BACKUP_S3_KEY_ID && env.BACKUP_S3_SECRET ? { endpoint: (env.BACKUP_S3_ENDPOINT || `https://s3.${env.BACKUP_S3_REGION || 'us-east-1'}.amazonaws.com`).replace(/\/$/, ''), bucket: env.BACKUP_S3_BUCKET, region: env.BACKUP_S3_REGION || 'us-east-1', id: env.BACKUP_S3_KEY_ID, secret: env.BACKUP_S3_SECRET } : null);
const secret = () => env.BACKUP_PASSPHRASE ?? '';
export function offsite(): { on: boolean; where: string; problem: string; files: boolean } {
  const at = s3()?.endpoint ?? env.BACKUP_URL ?? '';
  let where = '', problem = '';
  if (at) try { const u = new URL(at); where = u.host; if (u.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(u.hostname)) problem = 'The address has to start with https://.'; } catch { problem = 'The backup address in the server’s settings isn’t a web address.'; }
  if (at && !problem && secret().length < 16) problem = 'BACKUP_PASSPHRASE has to be at least 16 characters.';
  return { on: !!at && !problem, where, problem, files: env.BACKUP_FILES === 'yes' };
}
const hmac = (k: crypto.BinaryLike, s: string) => crypto.createHmac('sha256', k).update(s).digest(), hex = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
/** AWS Signature Version 4, which every S3-compatible store understands. */
export function sign(method: string, url: URL, headers: Record<string, string>, who: Pick<S3, 'id' | 'secret' | 'region'>, stamp: string, body: string) {
  const all: Record<string, string> = { ...headers, host: url.host, 'x-amz-content-sha256': body, 'x-amz-date': stamp }, names = Object.keys(all).map((k) => k.toLowerCase()).sort(), lower = Object.fromEntries(Object.entries(all).map(([k, v]) => [k.toLowerCase(), v.trim()]));
  const canon = [method, url.pathname, [...url.searchParams].map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).sort().join('&'), ...names.map((n) => `${n}:${lower[n]}`), '', names.join(';'), body].join('\n');
  const day = stamp.slice(0, 8), scope = `${day}/${who.region}/s3/aws4_request`, key = hmac(hmac(hmac(hmac(`AWS4${who.secret}`, day), who.region), 's3'), 'aws4_request');
  const { host: _, ...send } = all;
  return { ...send, Authorization: `AWS4-HMAC-SHA256 Credential=${who.id}/${scope},SignedHeaders=${names.join(';')},Signature=${hmac(key, ['AWS4-HMAC-SHA256', stamp, scope, hex(canon)].join('\n')).toString('hex')}` };
}
/** Locks the file, sends it, and removes the locked copy. */
export async function send(file: string, name: string, tmp: string) {
  const state = offsite(); if (!state.on) throw new Problem(409, state.problem || 'No off-server place is set up.');
  const boxed = `${tmp}.locked`;
  try {
    await lock(file, boxed, secret());
    const store = s3(), safe = name.split('/').map((x) => encodeURIComponent(x).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)).join('/');
    let url: URL, headers: Record<string, string> = { 'Content-Type': 'application/octet-stream' };
    if (store) { url = new URL(`${store.endpoint}/${store.bucket}/${safe}`); headers = sign('PUT', url, headers, store, new Date().toISOString().replace(/[-:]|\.\d+/g, ''), 'UNSIGNED-PAYLOAD'); }
    else { url = new URL(env.BACKUP_URL!); url.pathname = `${url.pathname.replace(/\/$/, '')}/${safe}`; for (const h of (env.BACKUP_HEADERS ?? '').split('|')) { const at = h.indexOf(':'); if (at > 0) headers[h.slice(0, at).trim()] = h.slice(at + 1).trim(); } }
    const res = await fetch(url, { method: 'PUT', headers, body: await fs.openAsBlob(boxed), redirect: 'error', signal: AbortSignal.timeout(30 * 60_000) });
    await res.body?.cancel();
    if (!res.ok) throw new Error(`${state.where} answered ${res.status}`);
    return fs.statSync(boxed).size;
  } finally { fs.rmSync(boxed, { force: true }); }
}
