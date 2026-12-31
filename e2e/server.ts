// The real server with a stand-in writer and listener, so browser tests cost nothing and give the same answers each time.
import { registerListener, registerWriter } from '../server/ai/provider.ts';
Object.assign(process.env, { AI_PROVIDER: 'fake', TRANSCRIBE_PROVIDER: 'fake' });
let n = 0, turn = 0, spot = 0, proof = 0;
function example(s: any, key = ''): unknown {
  if (key === 'action') return s.enum[turn++ % s.enum.length];
  if (key === 'section') return s.enum[spot++ % s.enum.length];
  if (s.enum) return s.enum[0];
  if (s.const !== undefined) return s.const;
  if (s.type === 'array') return Array.from({ length: Math.max(s.minItems ?? 0, Math.min(3, s.maxItems ?? 3)) }, () => example(s.items, key));
  if (s.type === 'object') return Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, example(v, k)]));
  if (s.type === 'number' || s.type === 'integer') return s.minimum && s.minimum > 0 ? s.minimum : 1;
  if (['views', 'reach', 'likes', 'comments', 'shares', 'saves', 'follows', 'avgWatch'].includes(key)) return { views: '12.3K', likes: '1,204', avgWatch: '0:07' }[key] ?? '';
  if (key === 'because') return ['F1', 'F2', 'H1'][proof++ % 3];
  if (key === 'quote') return 'Look up.';
  if (key === 'ref') return 'P1';
  if (key === 'date' || key === 'shootDate') return new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
  if (key === 'due') return '2027-01-10';
  return `Suggested ${key || 'text'} ${++n}`;
}
const sorted = (p: string) => ({ comments: [...p.matchAll(/^(\d+): (.*)$/gm)].map(([, n, t]) => ({ n: Number(n), sort: /sing/i.test(t) ? 'Song request' : /\?/.test(t) ? 'Question' : 'Praise', song: /Kesariya/.test(t) ? 'Kesariya' : '', needs: /mic/.test(t) ? 'What mic she uses' : /\?/.test(t) ? 'Which song it is' : '' })) });
registerWriter('fake', { name: 'Stand-in', ready: () => true, estimate: () => 0.001, ask: async (a) => ({ json: a.prompt.startsWith('Sort these') ? sorted(a.prompt) : example(a.schema), tokensIn: 10, tokensOut: 10, usd: 0.001 }) });
registerListener('fake', { name: 'Stand-in', ready: () => true, estimate: () => 0.001, hear: async () => ({ model: 'stand-in', usd: 0.001, words: [{ start: 0.3, end: 0.8, text: 'Hello' }, { start: 0.9, end: 1.6, text: 'terrace.' }, { start: 4, end: 4.5, text: 'Second' }, { start: 4.6, end: 5.2, text: 'line.' }] }) });
const { patchItem, setSetting } = await import('../server/db.ts');
// Her details come from the private seed.json, which other machines don't have. These stand in for it everywhere.
patchItem('kit', 'kit', { id: 'kit', kind: 'kit', updatedAt: 1, published: false, showRates: false, name: 'Avni', handle: 'damnitavni', city: 'Test city', bio: 'Songs and stories', about: '', email: 'singer@example.com', photo: '', stats: [{ label: 'Followers', value: '1,632' }], statsDate: '2026-12-26', work: [], rates: [{ what: 'One Reel', price: '' }, { what: 'Reel and three Stories', price: '' }] });
setSetting('rates', JSON.stringify({ at: Date.now(), date: '2026-12-26', source: 'a stand-in', inr: { USD: 90, EUR: 100, GBP: 120, AED: 24.5, SGD: 70, AUD: 60, CAD: 65 } }));
await import('../server/index.ts');
