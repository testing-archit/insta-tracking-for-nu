// Deepgram Nova-3, pre-recorded. Docs: https://developers.deepgram.com/reference/speech-to-text/listen-pre-recorded (read 26 December 2026).
import { DEEPGRAM_KEY, DEEPGRAM_MODEL } from '../config.ts';
import { ModelError, type Listener } from './provider.ts';

const PER_MINUTE = 0.0052 + 0.0013; // multilingual, plus names it should listen for
const FILLER = /^(um+|uh+|uhm+|hmm+|mm+|er+|erm)[.,]?$/i;
export const deepgram: Listener = {
  name: 'Deepgram',
  ready: () => !!DEEPGRAM_KEY,
  estimate: (s) => (s / 60) * PER_MINUTE,
  async hear(audio, mime, seconds, names) {
    // "multi" follows her when she moves between Hindi and English. Opting out keeps recordings out of model training.
    const q = new URLSearchParams({ model: DEEPGRAM_MODEL, language: 'multi', smart_format: 'true', filler_words: 'true', mip_opt_out: 'true' });
    for (const h of ['en', 'hi']) q.append('language_hint', h);
    for (const n of names.slice(0, 40)) q.append('keyterm', n);
    let res: Response;
    try {
      res = await fetch(`https://api.deepgram.com/v1/listen?${q}`, { method: 'POST', signal: AbortSignal.timeout(300_000), headers: { Authorization: `Token ${DEEPGRAM_KEY}`, 'Content-Type': mime }, body: new Uint8Array(audio) });
    } catch { throw new ModelError('Deepgram did not answer in time.', true); }
    if (!res.ok) throw new ModelError(`Deepgram ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status === 429 || res.status >= 500);
    const j: any = await res.json(), words = j.results?.channels?.[0]?.alternatives?.[0]?.words ?? [];
    return { model: DEEPGRAM_MODEL, usd: (seconds / 60) * PER_MINUTE, words: words.map((w: any) => ({ start: w.start, end: w.end, text: w.punctuated_word ?? w.word, ...(FILLER.test(w.word) ? { filler: true } : {}) })) };
  },
};
