// Starts the real server in a temporary folder for one test file, with stand-ins for Instagram and AI.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

export interface Call { method: string; path: string; query: URLSearchParams; body: URLSearchParams }
export async function start(env: Record<string, string> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avni-area-')), calls: Call[] = [], links: string[] = [];
  /** Set `say['GET /77/tags'] = [body, status]` to answer as Instagram. */
  const say: Record<string, [object, number?]> = {
    'GET /me/assigned_instagram_accounts': [{ data: [{ id: '77', username: 'damnitavni' }] }], 'GET /77': [{ id: '77', username: 'damnitavni', name: 'Avni', followers_count: 1700, media_count: 1 }],
    'GET /debug_token': [{ data: { is_valid: true, expires_at: 0, scopes: ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights', 'instagram_manage_comments', 'instagram_manage_messages'] } }],
    'GET /oauth/access_token': [{ access_token: 'EAlonglonglonglonglonglonglong', token_type: 'bearer' }], 'POST /77/media': [{ id: 'c1' }], 'GET /c1': [{ status_code: 'FINISHED' }], 'POST /77/media_publish': [{ id: '901' }], 'GET /901': [{ permalink: 'https://www.instagram.com/reel/new/' }],
  };
  const stub = http.createServer(async (req, res) => {
    let raw = ''; for await (const b of req) raw += String(b);
    const u = new URL(req.url!, 'http://x'), route = u.pathname.replace('/v27.0', ''), [body, code] = say[`${req.method} ${route}`] ?? [{ error: { message: `unexpected ${route}`, code: 1 } }, 404];
    calls.push({ method: req.method!, path: route, query: u.searchParams, body: new URLSearchParams(raw) });
    res.writeHead(code ?? 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body));
  });
  await new Promise<void>((r) => stub.listen(0, '127.0.0.1', r));
  Object.assign(process.env, { NODE_ENV: 'test', ADMIN_EMAILS: 'singer@example.com', DATA_DIR: dir, PUBLIC_URL: 'https://studio.test', RETRY_MS: '20', META_APP_ID: '1', META_APP_SECRET: 'very-secret', META_CONFIG_ID: '2468', INSTAGRAM_GRAPH_URL: `http://127.0.0.1:${(stub.address() as any).port}`, INSTAGRAM_TEST_TOKEN: '', GEMINI_API_KEY: '', DEEPGRAM_API_KEY: '', AI_PROVIDER: 'fake', TRANSCRIBE_PROVIDER: 'fake', ...env });
  const ai: { answer: unknown; asked: any } = { answer: {}, asked: null }, provider = await import('../server/ai/provider.ts');
  provider.registerWriter('fake', { name: 'Fake', ready: () => true, estimate: () => 0.01, ask: async (a) => { ai.asked = a; return { json: ai.answer, tokensIn: 100, tokensOut: 50, usd: 0.01 }; } });
  provider.registerListener('fake', { name: 'Fake', ready: () => true, estimate: () => 0.01, hear: async () => ({ model: 'fake', usd: 0.01, words: [{ start: 0.2, end: 0.6, text: 'Hello' }] }) });
  const { server } = await import('../server/app.ts'), db = await import('../server/db.ts'), jobs = await import('../server/jobs.ts');
  jobs.start(); await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as any).port}`, PASS = 'test-pass-1'; let clock = Date.now(), cookie = '';
  const call = async (method: string, url: string, body?: unknown, extra: Record<string, string> = {}) => {
    const res = await fetch(base + url, { method, redirect: 'manual', headers: { ...(cookie ? { cookie } : {}), ...(body !== undefined && !(body instanceof Uint8Array) ? { 'Content-Type': 'application/json' } : {}), 'x-avni': '1', ...extra }, body: (body === undefined ? undefined : body instanceof Uint8Array ? body : JSON.stringify(body)) as any });
    const text = await res.text(); return { status: res.status, headers: res.headers, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
  };
  const join = async (invite: string, name: string) => (await call('POST', '/api/join', { invite, name, password: PASS }, { cookie: '' })).headers.get('set-cookie')!.split(';')[0];
  (await import('../server/people.ts')).addFirstAdmins();
  links.push(...fs.readFileSync(path.join(dir, 'invite.txt'), 'utf8').trim().split('\n').map((l) => l.split('invite=')[1]));
  cookie = await join(links[0], 'Singer');
  return {
    dir, calls, say, ai, db, jobs, call, PASS, base, cookie,
    /** Saves a record the way the app does. */
    put: (item: object) => call('POST', '/api/sync', { since: 0, changes: [{ updatedAt: (clock = Math.max(Date.now(), clock + 1)), ...item }] }),
    /** Adds a team member with this access and gives back their cookie: call(m, u, body, { cookie }). */
    member: async (access: string[] = [], email = `m${Math.random().toString(36).slice(2)}@example.com`) => { const r = await call('POST', '/api/team', { email, name: 'Member', role: 'member', access }); return join(r.json.link.split('invite=')[1], 'Member'); },
    connect: async () => { const { url } = (await call('POST', '/api/instagram/connect', {})).json; return call('GET', `/api/instagram/callback?code=abc&state=${new URL(url).searchParams.get('state')}`); },
    until: async <T>(f: () => Promise<T | false | undefined | null> | T | false | undefined | null, ms = 12_000): Promise<T> => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) throw new Error('Timed out waiting'); await new Promise((r) => setTimeout(r, 40)); } },
    stop: () => { jobs.stop(); server.close(); server.closeAllConnections(); stub.close(); stub.closeAllConnections(); fs.rmSync(dir, { recursive: true, force: true }); },
  };
}
