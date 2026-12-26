// Google Gemini, Interactions API. Docs: https://aistudio.google.com/docs/structured-output and /pricing (read 26 December 2026).
import { GEMINI_KEY } from '../config.ts';
import { ModelError, type Writer } from './provider.ts';

/** USD per million tokens. gemini-3.8-flash doubles on 1 January 2027. */
function price(model: string): [number, number] {
  if (/flash-lite/.test(model)) return [0.3, 2.5];
  if (/pro/.test(model)) return [2, 12];
  return Date.now() < Date.UTC(2027, 0, 1) ? [0.75, 3.75] : [1.5, 7.5];
}
const cost = (model: string, i: number, o: number) => { const [a, b] = price(model); return (i * a + o * b) / 1e6; };
export const gemini: Writer = {
  name: 'Google Gemini',
  ready: () => !!GEMINI_KEY,
  // Most answers use a small part of the maximum, so a third of it is a fair hold.
  estimate: (m, chars, max) => cost(m, chars / 3, max / 3),
  async ask(a) {
    const input: object[] = [{ type: 'text', text: a.prompt }];
    if (a.audio) input.push({ type: 'audio', data: a.audio.data.toString('base64'), mime_type: a.audio.mime });
    if (a.file) input.push({ type: a.file.mime.startsWith('image/') ? 'image' : 'document', data: a.file.data.toString('base64'), mime_type: a.file.mime });
    let res: Response;
    try {
      res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST', signal: AbortSignal.timeout(a.audio || a.file ? 240_000 : 75_000),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY, 'Api-Revision': '2026-05-20' },
        body: JSON.stringify({ model: a.model, store: false, system_instruction: a.system, input, response_format: { type: 'text', mime_type: 'application/json', schema: a.schema }, generation_config: { max_output_tokens: a.maxOutput, thinking_level: 'low' } }),
      });
    } catch (e) { const slow = (e as Error).name === 'TimeoutError'; throw new ModelError(slow ? 'Gemini did not answer in time.' : 'The connection to Gemini dropped.', !slow); }
    if (!res.ok) throw new ModelError(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status === 429 || res.status >= 500);
    const j: any = await res.json(), u = j.usage ?? {}, tokensIn = u.total_input_tokens ?? 0, tokensOut = (u.total_output_tokens ?? 0) + (u.total_thought_tokens ?? 0);
    const text = (j.steps ?? []).filter((s: any) => s.type === 'model_output').flatMap((s: any) => s.content ?? []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('');
    let json: unknown = null;
    try { json = JSON.parse(text); } catch { /* the caller checks the shape */ }
    return { json, tokensIn, tokensOut, usd: cost(a.model, tokensIn, tokensOut) };
  },
};
