import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.join(import.meta.dirname, '..');
if (process.env.NODE_ENV !== 'test') try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* settings come from the environment */ }
const env = process.env;
export const BUILT = path.join(ROOT, '.next');
export const DATA = env.DATA_DIR || path.join(ROOT, 'data');
export const PORT = Number(env.PORT || 4170);
export const HOST = env.HOST || '127.0.0.1';
export const PUBLIC_URL = (env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
export const SECURE = PUBLIC_URL.startsWith('https:');
export const TZ = env.TIMEZONE || 'Asia/Kolkata';
export const MAX_FILE = Number(env.MAX_FILE_MB || 600) * 1e6;
export const MAX_STORAGE = Number(env.MAX_STORAGE_GB || 5) * 1e9;
export const GEMINI_KEY = env.GEMINI_API_KEY || '';
export const MODEL_WRITE = env.AI_MODEL_WRITE || 'gemini-3.8-flash';
export const MODEL_TRANSCRIBE = env.AI_MODEL_TRANSCRIBE || 'gemini-3.8-flash';
export const DEEPGRAM_KEY = env.DEEPGRAM_API_KEY || '';
export const DEEPGRAM_MODEL = env.DEEPGRAM_MODEL || 'nova-3';
export const DEFAULT_TRANSCRIBE_BUDGET = Number(env.TRANSCRIBE_MONTHLY_BUDGET_USD || 25);
export const DEFAULT_BUDGET = Number(env.AI_MONTHLY_BUDGET_USD || 3);
export const IG = {
  appId: env.META_APP_ID || '', secret: env.META_APP_SECRET || '', configId: env.META_CONFIG_ID || '', hook: env.META_WEBHOOK_TOKEN || '', testToken: (env.INSTAGRAM_TEST_TOKEN || '').trim(), version: env.INSTAGRAM_API_VERSION || 'v27.0',
  graph: env.INSTAGRAM_GRAPH_URL || (env.NODE_ENV === 'test' ? 'http://127.0.0.1:9' : 'https://graph.facebook.com') /* tests can never reach the real one */, authorize: 'https://www.facebook.com/dialog/oauth',
  redirect: `${PUBLIC_URL}/api/instagram/callback`,
};

fs.mkdirSync(path.join(DATA, 'files'), { recursive: true });
function secret() {
  if (env.APP_SECRET) return env.APP_SECRET;
  const file = path.join(DATA, 'secret.key');
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(file, 'utf8').trim();
}
const key = (use: string) => Buffer.from(crypto.hkdfSync('sha256', secret(), 'avni', use, 32));
const boxKey = key('tokens'), linkKey = key('links');
export function seal(text: string) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', boxKey, iv);
  return Buffer.concat([iv, c.update(text, 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
}
export function unseal(box: string) {
  const b = Buffer.from(box, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', boxKey, b.subarray(0, 12));
  d.setAuthTag(b.subarray(-16));
  return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8');
}
export const signLink = (what: string) => crypto.createHmac('sha256', linkKey).update(what).digest('base64url').slice(0, 32);
export const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
export const dayIn = (ms = Date.now()) => new Date(ms).toLocaleDateString('en-CA', { timeZone: TZ });

export class Problem extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
/** Error text that is safe to store and show: no tokens, no keys. */
export const plain = (e: unknown) => String(e instanceof Error ? e.message : e).replace(/(access_token|input_token|client_secret|key|code)=[^&\s"]+/gi, '$1=…').replace(/\b((?:IG|EA)[A-Za-z0-9]{20,}|AIza[\w-]{20,}|AQ\.[\w-]{20,})/g, '…').slice(0, 500);
