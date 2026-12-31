// Six-digit sign-in codes, the kind every authenticator app makes (RFC 6238), and one-time recovery codes.
import crypto from 'node:crypto';
import { sha } from '../config.ts';

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => Array.from(crypto.randomBytes(32), (b) => ABC[b & 31]).join('');
const bytes = (s: string) => { let bits = ''; for (const c of s) bits += ABC.indexOf(c).toString(2).padStart(5, '0'); return Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2))); };
export function codeAt(secret: string, step: number) {
  const n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', bytes(secret)).update(n).digest(), at = h[19] & 15;
  return String((h.readUInt32BE(at) & 0x7fffffff) % 1e6).padStart(6, '0');
}
export const stepOf = (ms = Date.now()) => Math.floor(ms / 30_000);
/** The step the code belongs to, or 0. One step either side allows for a clock that is a little off; a used step can't be used again. */
export function check(secret: string, code: unknown, last = 0, now = stepOf()) {
  const c = typeof code === 'string' ? code.replace(/\s/g, '') : '';
  if (!/^\d{6}$/.test(c)) return 0;
  return [now, now - 1, now + 1].find((s) => s > last && crypto.timingSafeEqual(Buffer.from(codeAt(secret, s)), Buffer.from(c))) ?? 0;
}
export const clean = (code: unknown) => (typeof code === 'string' ? code.toUpperCase().replace(/[^A-Z2-7]/g, '') : '');
export function recovery() {
  const codes = Array.from({ length: 8 }, () => newSecret().slice(0, 10));
  return { shown: codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`), kept: codes.map(sha) };
}
