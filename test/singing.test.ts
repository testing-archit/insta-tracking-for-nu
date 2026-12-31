import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { start } from './harness.ts';
import * as s from '../shared/areas/singing.ts';
import { yin } from '../src/yin.ts';

const SR = 44100, tone = (hz: number, sec: number) => Float32Array.from({ length: SR * sec }, (_, i) => 0.3 * Math.sin((2 * Math.PI * hz * i) / SR) + 0.12 * Math.sin((4 * Math.PI * hz * i) / SR) + 0.06 * Math.sin((6 * Math.PI * hz * i) / SR));
const pitch = (x: Float32Array, sec: number) => yin(x.subarray(Math.floor(sec * SR), Math.floor(sec * SR) + 2048), SR);
const cents = (a: number, b: number) => 1200 * Math.log2(a / b);

test('sargam names turn into the right distance from Sa', () => {
  assert.deepEqual(["'dha", "'Ni", 'Sa', 're', 'ma', 'Ma', 'Pa', "Sa'"].map(s.semitone), [-4, -1, 0, 1, 5, 6, 7, 12]);
  assert.throws(() => s.semitone('Do'));
  assert.equal(s.ratioOf(7), 1.5); assert.equal(s.ratioOf(-5), 0.75); assert.equal(s.ratioOf(12), 2);
});
test('every raag climbs, comes down, and uses its own notes', () => {
  const names = (n: string) => s.notesOf(s.RAAGS.find((r) => r.name === n)!).map((i) => s.SARGAM[i]).join(' ');
  assert.equal(names('Bhoopali'), 'Sa Re Ga Pa Dha'); assert.equal(names('Yaman'), 'Sa Re Ga Ma Pa Dha Ni'); assert.equal(names('Malkauns'), 'Sa ga ma dha ni'); assert.equal(names('Durga'), 'Sa Re ma Pa Dha');
  assert.equal(names('Bhairav'), 'Sa re Ga ma Pa dha Ni'); assert.equal(names('Bhairavi'), 'Sa re ga ma Pa dha ni'); assert.equal(names('Khamaj'), 'Sa Re Ga ma Pa Dha ni Ni'); assert.equal(names('Des'), 'Sa Re Ga ma Pa Dha ni Ni');
  for (const r of s.RAAGS) { const up = s.phrase(r.aroh).map((x) => s.semitone(x!)), down = s.phrase(r.avroh).map((x) => s.semitone(x!)); assert.ok(up.every((x, i) => !i || x > up[i - 1]), r.name); assert.equal(up.at(-1), 12); assert.equal(down[0], 12); assert.equal(down.at(-1), 0); }
});
test('taals have the right beats and every stroke can be played', () => {
  assert.deepEqual(s.TAALS.map((t) => [t.name, t.bols.length, t.groups.join('+')]), [['Teentaal', 16, '4+4+4+4'], ['Keherwa', 8, '4+4'], ['Dadra', 6, '3+3'], ['Rupak', 7, '3+2+2'], ['Jhaptaal', 10, '2+3+2+3']]);
  for (const t of s.TAALS) { assert.equal(t.groups.reduce((a, b) => a + b), t.bols.length); assert.equal(t.claps.length, t.groups.length); for (const b of t.bols) assert.ok(s.STROKES[b], b); }
});
test('tapping gives a tempo', () => { assert.equal(s.tapTempo([0, 500]), null); assert.equal(s.tapTempo([0, 500, 1001, 1499, 2000]), 120); });
test('warm-ups last as long as they say and never climb past her range', () => {
  for (const [m, steps] of Object.entries(s.WARMUPS)) assert.equal(steps.reduce((n, x) => n + x.seconds, 0), Number(m) * 60);
  assert.equal(s.COOLDOWN.reduce((n, x) => n + x.seconds, 0), 300);
  for (const st of Object.values(s.WARMUPS).flat()) for (let i = 0; i < 40; i++) if (st.notes) { const up = s.lift(i, st, 13); assert.ok(up >= 0 && (up === 0 || up + Math.max(...st.notes) <= 13)); }
});
test('rest nudges wait for three heavy days, and long hoarseness points to a doctor', () => {
  const m = new Map([['2027-01-03', 50], ['2027-01-04', 60]]), log = (date: string, feel: string) => ({ date, feel });
  assert.equal(s.voiceNudge(m, [], '2027-01-05'), null);
  assert.match(s.voiceNudge(m, [log('2027-01-02', 'Tired')], '2027-01-05')!.text, /^3 heavy days/);
  const hoarse = Array.from({ length: 15 }, (_, i) => log(`2027-01-${String(i + 1).padStart(2, '0')}`, 'Hoarse'));
  assert.equal(s.hoarseDays(hoarse.slice(0, 14), '2027-01-14'), 14); assert.equal(s.voiceNudge(new Map(), hoarse.slice(0, 14), '2027-01-14')!.tone, 'rest');
  assert.equal(s.voiceNudge(new Map(), hoarse, '2027-01-15')!.tone, 'doctor');
  assert.equal(s.hoarseDays([...hoarse, log('2027-01-16', 'Fine')], '2027-01-16'), 0); assert.equal(s.hoarseDays(hoarse, '2027-02-20'), 0, 'old entries are not today’s news');
});
test('the song left longest comes first', () => {
  const song = (id: string, stage: string, ...sung: string[]) => ({ id, title: id, stage, sung }), got = s.dueSongs([song('a', 'Ready to sing', '2027-01-01'), song('b', 'Learning', '2027-01-03'), song('c', 'Ready to sing', '2027-01-09'), song('d', 'Want to learn')], '2027-01-10');
  assert.deepEqual(got.map((x) => x.song.id), ['b', 'a', 'c']); assert.equal(got[1].why, 'Not sung for 9 days');
});
test('lyric marks stay with their line when others change', () => {
  const marks = [{ id: '1', line: 'Look up', n: 1, word: 1, kind: 'Breath' as const }, { id: '2', line: 'Look up', n: 0, word: 0, kind: 'Lean on it' as const }];
  assert.equal(s.markedText('Look up\nLook up', marks), 'LOOK up\nLook up ∨');
  assert.equal(s.markedText('New line\nLook up\nLook up', marks), 'New line\nLOOK up\nLook up ∨');
});
test('singing the same tune an octave away and a little late still matches', () => {
  const ref = Array.from({ length: 200 }, (_, i) => ({ t: i * 0.04, midi: 60 + (Math.floor(i / 25) % 4) * 2 })), late = ref.map((f) => ({ t: f.t + 0.2, midi: f.midi - 12 + 0.1 }));
  const m = s.matchScore(ref, late)!; assert.ok(m.hit > 0.97, String(m.hit)); assert.ok(Math.abs(m.lag - 0.2) < 0.05); assert.ok(Math.abs(m.lean - 10) < 1);
  assert.ok(s.matchScore(ref, ref.map((f) => ({ t: f.t, midi: f.midi + 1.0 })))!.hit < 0.1); assert.equal(s.matchScore(ref, late.slice(0, 5)), null);
});
test('changing key moves the pitch by exactly that much and keeps the length and timing', async () => {
  for (const [hz, by] of [[220, 3], [220, -4], [330, 5], [146.8, -2], [440, 1]]) {
    const x = tone(hz, 2), [y] = await s.shiftPitch([x], SR, by); assert.equal(y.length, x.length);
    for (const at of [0.4, 1, 1.6]) assert.ok(Math.abs(cents(pitch(y, at), hz * 2 ** (by / 12))) < 6, `${hz} by ${by} at ${at}: ${pitch(y, at)}`);
    const rms = (v: Float32Array) => Math.sqrt(v.reduce((n, a) => n + a * a, 0) / v.length); assert.ok(Math.abs(rms(y) / rms(x) - 1) < 0.12, 'about as loud');
  }
  const gap = tone(220, 2); gap.fill(0, 0, SR); const [z] = await s.shiftPitch([gap], SR, 4), on = z.findIndex((v) => Math.abs(v) > 0.05) / SR; assert.ok(Math.abs(on - 1) < 0.045, `starts at ${on}`);
});
test('delay is measured from the clicks, or not at all', () => {
  const room = (delay: number | null) => { const x = Float32Array.from({ length: SR * 5 }, (_, i) => 0.002 * Math.sin(i * 7.3) * Math.cos(i * 1.7)); if (delay !== null) for (const c of s.CLICKS) for (let i = 0; i < SR * 0.02; i++) x[Math.round((c + delay) * SR) + i] += 0.2 * Math.exp(-i / 200) * Math.sin(i * 0.28); return x; };
  for (const d of [0.012, 0.143, 0.31]) assert.ok(Math.abs(s.findDelay(room(d), SR)! - d) < 0.003); assert.equal(s.findDelay(room(null), SR), null);
  const x = new Float32Array(1000); x[600] = 1; assert.equal(s.lineUp(x, 1000, 9.9, 10, 0.4)[100], 1); assert.equal(s.lineUp(x, 1000, 10, 10, -0.1)[700], 1);
});
test('a saved WAV reads back', () => { const b = new DataView(s.wav([new Float32Array([0, 1, -1])], 48000)); assert.equal(b.byteLength, 50); assert.equal(b.getUint32(24, true), 48000); assert.equal(b.getInt16(46, true), 32767); });

let t: Awaited<ReturnType<typeof start>>;
before(async () => { t = await start(); }, { timeout: 30_000 });
after(() => t.stop());
test('the voice diary stays with admins', async () => {
  const r = await t.put({ id: 'voice-2027-01-01', kind: 'voicelog', date: '2027-01-01', feel: 'Hoarse', slept: 6.5, water: 8, note: 'Long day' }); assert.deepEqual(r.json.refused, []);
  const cookie = await t.member(['post', 'money']), theirs = await t.call('POST', '/api/sync', { since: 0, changes: [] }, { cookie });
  assert.ok(!theirs.json.items.some((x: any) => x.kind === 'voicelog')); assert.ok((await t.call('POST', '/api/sync', { since: 0, changes: [] })).json.items.some((x: any) => x.kind === 'voicelog'));
});
test('marks, loops and a take’s track are saved', async () => {
  const a = await t.put({ id: 'song1', kind: 'song', title: 'Look up', sung: ['2027-01-01'], marks: [{ id: 'm', line: 'Look up', n: 0, word: 1, kind: 'Breath' }], lineNotes: [{ id: 'n', line: 'Look up', n: 0, text: 'softly' }] });
  const b = await t.put({ id: 'take-x', kind: 'take', fileId: 'x', loops: [{ id: 'l', start: 1, end: 3, label: 'Hard line' }], backingId: 'y', backingKey: -3, heard: { inTune: 0.8, steady: 12, drift: -5, low: 57, high: 72, on: '2027-01-01' } });
  assert.deepEqual([...a.json.refused, ...b.json.refused], []); assert.equal((t.db.getItem('take', 'take-x') as any).backingKey, -3); assert.equal((t.db.getItem('song', 'song1') as any).marks.length, 1);
});
