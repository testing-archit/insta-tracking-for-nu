import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesFromWords, cutsFromSilence, retime, snap, timecode, toCsv, toEdl, toSrt, toVtt } from '../shared/edit.ts';
import { bestTimes, pace, quiet, remakes, winners, workload } from '../shared/grow.ts';
import { eventsOf } from '../shared/plan.ts';
import { KEY_DATES, KNOWN_UNTIL } from '../shared/dates.ts';
import { judge, midiFrom, noteName, NOTES } from '../src/pitch.ts';
import { compare, facts, postFacts, median, readFigure, type Post } from '../shared/results.ts';

const cut = (start: number, end: number, keep = true, label = '') => ({ id: `${start}`, start, end, keep, label });
test('subtitles are ordered, timed and drop empty lines', () => {
  assert.equal(toSrt([{ start: 61.5, end: 63, text: 'Two' }, { start: 0, end: 1.25, text: ' One ' }, { start: 5, end: 6, text: ' ' }]), '1\n00:00:00,000 --> 00:00:01,250\nOne\n\n2\n00:01:01,500 --> 00:01:03,000\nTwo\n');
  assert.match(toVtt([{ start: 0, end: 1, text: 'a --> b' }]), /^WEBVTT\n\n00:00:00\.000 --> 00:00:01\.000\na → b/);
});
test('subtitles follow the cut', () => {
  const out = retime([{ start: 1, end: 3, text: 'a' }, { start: 6, end: 7, text: 'gone' }, { start: 9, end: 11, text: 'b' }], [cut(0, 5), cut(5, 8, false), cut(8, 10)]);
  assert.deepEqual(out, [{ start: 1, end: 3, text: 'a' }, { start: 6, end: 7, text: 'b' }]);
});
test('edit list has continuous record times that match the source lengths', () => {
  const edl = toEdl('Lag Ja Gale', 'clip.mov', [cut(1, 3), cut(3, 9, false), cut(10, 11.5, true, 'Second verse')], 25);
  assert.match(edl, /001 {2}AX {7}B {5}C {8}00:00:01:00 00:00:03:00 00:00:00:00 00:00:02:00/);
  assert.match(edl, /002 .* 00:00:10:00 00:00:11:13 00:00:02:00 00:00:03:13/);
  assert.equal(edl.match(/FROM CLIP NAME/g)?.length, 2);
  assert.equal(timecode(3600, 25), '01:00:00:00');
});
test('spreadsheet export cannot run formulas', () => assert.match(toCsv([], [{ id: '1', t: 1, text: '=HYPERLINK("x")' }]), /"'=HYPERLINK\(""x""\)"/));
test('model timings are pulled onto measured pauses', () => {
  const out = snap([{ start: 0, end: 2.2, text: 'a' }, { start: 2.9, end: 7, text: 'b' }], [{ start: 1.56, end: 3.29 }, { start: 7.34, end: 8.7 }]);
  assert.deepEqual(out.map((c) => [c.start, c.end]), [[0, 2.2], [3.29, 7.34]]);
});
test('words become short subtitles without fillers', () => {
  const w = ['Okay', 'um', 'so', 'this', 'works.', 'Next'].map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.3, ...(text === 'um' ? { filler: true } : {}) }));
  assert.deepEqual(cuesFromWords(w).map((c) => c.text), ['Okay so this works.', 'Next']);
});
test('a first edit covers the whole recording without gaps', () => {
  const c = cutsFromSilence([{ start: 0, end: 1 }, { start: 4, end: 6 }, { start: 8, end: 8.4 }], 10);
  assert.equal(c[0].start, 0); assert.equal(c.at(-1)!.end, 10);
  c.slice(1).forEach((x, i) => assert.equal(x.start, c[i].end));
  assert.deepEqual(c.filter((x) => !x.keep).map((x) => [x.start, x.end]), [[0, 0.85], [4.15, 5.85]]);
});

const post = (p: Partial<Post>): Post => ({ key: Math.random() + '', title: 'x', date: '2026-12-01', time: '18:00', pillar: 'Music', series: '', format: 'Reel', hookType: '', lengthSec: 20, brand: false, metrics: {}, source: 'Entered by you', updatedAt: '', sample: false, projectId: '', igMediaId: '', url: '', ...p });
test('comparisons use the middle value and say when there is too little to go on', () => {
  assert.equal(median([1, 100, 3]), 3);
  const { groups, untagged } = compare([post({ metrics: { views: 10 } }), post({ metrics: { views: 30 } }), post({ metrics: { views: 20 } }), post({ pillar: 'Drama', metrics: { views: 900 } }), post({ pillar: '', metrics: { views: 5 } }), post({})], 'Pillar', 'views');
  assert.deepEqual(groups.map((g) => [g.name, g.median, g.enough]), [['Drama', 900, false], ['Music', 20, true]]);
  assert.equal(untagged, 1);
});
test('each post is compared with her own middle post, and new or sample posts wait', () => {
  const at = (views: number, p: Partial<Post> = {}) => post({ metrics: { views, saves: 2 }, ...p }), base = [100, 100, 200, 100, 40].map((v) => at(v));
  assert.deepEqual(postFacts(base.slice(1), '2026-12-20'), []);
  const f = postFacts([...base, at(9000, { sample: true }), at(9000, { date: '2026-12-19' })], '2026-12-20');
  assert.deepEqual(f.map((x) => x.lean), ['near', 'near', 'above', 'near', 'below']);
  assert.match(f[2].text, /200 views, 2 times the usual 100\. 1 saves per 100 views, usually 2/);
});
test('memo facts never use sample posts and never compare tiny groups', () => {
  assert.deepEqual(facts([post({ sample: true, metrics: { views: 5 } })], '2026-12-01', '2026-12-07'), []);
  const f = facts([post({ metrics: { views: 5 } }), post({ pillar: 'Drama', metrics: { views: 9 } })], '2026-12-01', '2026-12-07');
  assert.equal(f.some((x) => x.startsWith('By pillar')), false);
});

test('best times need enough posts and never crown a slot from one lucky reel', () => {
  const day = (n: number) => new Date(Date.parse('2026-12-20') - n * 864e5).toISOString().slice(0, 10), some = Array.from({ length: 12 }, (_, i) => post({ key: `${i}`, date: day(4 + i * 7), time: i % 2 ? '19:00' : '10:00', metrics: { views: i % 2 ? 900 : 300 } }));
  const t = bestTimes([...some, post({ date: day(6), time: '02:00', metrics: { views: 90000 } }), post({ sample: true, metrics: { views: 1e6 } }), post({ date: day(1), metrics: { views: 1e6 } })], '2026-12-20');
  assert.equal(t.posts, 13); assert.deepEqual(t.parts.map((x) => [x.k, x.n, x.views]), [[3, 6, 900], [1, 6, 300]]);
  assert.equal(t.slots.find((s) => s.part === 0)!.n, 1);
});
test('a post is a winner only against enough of her own, and remakes are old ones', () => {
  const day = (n: number) => new Date(Date.parse('2026-12-20') - n * 864e5).toISOString().slice(0, 10), base = Array.from({ length: 9 }, (_, i) => post({ key: `b${i}`, date: day(20 + i), metrics: { views: 100, saves: 2 } })), hot = post({ key: 'hot', date: day(1), metrics: { views: 160 } });
  assert.deepEqual(winners([...base, hot, post({ key: 'meh', date: day(1), metrics: { views: 140 } })], '2026-12-20').map((w) => [w.post.key, w.times]), [['hot', 1.6]]);
  assert.deepEqual(winners([...base.slice(3), hot], '2026-12-20'), []);
  assert.deepEqual(remakes([...base, post({ key: 'old', date: day(200), metrics: { views: 500, saves: 1 } }), post({ key: 'ad', brand: true, date: day(200), metrics: { views: 900 } }), post({ key: 'recent', date: day(30), metrics: { views: 900 } })], '2026-12-20').map((x) => x.post.key), ['old']);
});
test('follower pace waits for a week of counting', () => {
  assert.equal(pace([{ day: '2026-12-01', followers: 100 }, { day: '2026-12-04', followers: 200 }]), null);
  assert.equal(pace([{ day: '2026-12-01', followers: 100 }, { day: '2026-12-15', followers: 140 }])!.perWeek, 20);
});
test('workload notices busy days and no days off', () => {
  const e = (date: string, type: any = 'post', i = 0) => ({ key: date + i, id: '', date, time: '', type, title: 'x', note: '', open: ['page', ''], drag: '', sample: false }) as any;
  assert.deepEqual(workload([e('2026-12-22', 'post'), e('2026-12-23', 'money')], '2026-12-20'), []);
  assert.match(workload([e('2026-12-22', 'shoot'), e('2026-12-22', 'shoot', 1)], '2026-12-20')[0], /2 shoots on Tuesday/);
  assert.match(workload(Array.from({ length: 7 }, (_, i) => e(`2026-12-2${i + 1}`)), '2026-12-20')[0], /seven days in a row/);
});
test('filming days, stories and gigs join the calendar', () => {
  const ev = eventsOf([{ id: 'p', stage: 'Planning', shootDate: '2027-01-02', date: '', title: 'x' } as any], [], { shootdays: [{ id: 'a', date: '2027-01-02', start: '10:00', place: 'Terrace', items: [{ id: 'i', projectId: 'p' }] } as any], stories: [{ id: 'b', date: '2027-01-03', title: 'Q and A', frames: [{ id: 'f', done: false }] } as any], collabs: [{ id: 'd', date: '2027-01-02', stage: 'Agreed', projectId: 'p' } as any], setlists: [{ id: 'c', date: '2027-01-04', title: 'Open mic', place: '', items: [] } as any] });
  assert.deepEqual(ev.map((x) => x.date).sort(), ['2027-01-02', '2027-01-03', '2027-01-04']); assert.ok(ev.every((x) => x.open[0] === 'page'));
});
test('key dates are real days, in the range they claim', () => { for (const d of KEY_DATES) { assert.equal(new Date(`${d.date}T12:00:00Z`).toISOString().slice(0, 10), d.date); assert.ok(d.date <= KNOWN_UNTIL, d.name); } });
test('note names go both ways', () => { for (const n of NOTES) assert.equal(noteName(midiFrom(n)), n); assert.equal(noteName(69), 'A4'); assert.equal(midiFrom(''), 0); });
test('a take is judged against her own tuning, not a piano', () => {
  const hop = 0.02, sing = (notes: number[], len = 0.4, gap = 0.1, wob = 0) => { const out: { t: number; midi: number }[] = []; notes.forEach((n, i) => { for (let t = 0; t < len - 1e-9; t += hop) out.push({ t: i * (len + gap) + t, midi: n + wob * Math.sin(t * 35) }); }); return { f: out, s: notes.length * (len + gap) }; };
  const tune = Array.from({ length: 24 }, (_, i) => [60, 62, 64, 67][i % 4]);
  const good = sing(tune.map((n) => n + 0.3)), a = judge(good.f, hop, good.s); assert.ok(a.inTune > 0.99, `${a.inTune}`); assert.ok(Math.abs(a.drift!) < 1); assert.equal(a.beat && Math.round(a.beat.bpm), 120); assert.ok(a.beat!.ms < 15); assert.deepEqual([noteName(a.low), noteName(a.high)], ['C4', 'G4']);
  const off = sing(tune.map((n, i) => n + (i % 3 === 0 ? 0.4 : 0))), b = judge(off.f, hop, off.s); assert.ok(b.inTune < 0.8, `${b.inTune}`);
  const flat = sing(tune.map((n, i) => n - (i / 24) * 0.4)), c = judge(flat.f, hop, flat.s); assert.ok(c.drift! < -20 && c.drift! > -35, `${c.drift}`);
});

test('figures are read the way Instagram writes them', () => {
  assert.deepEqual(['12.3K', '1,204', '1.2 lakh', '3M', '987', '45%', 'lots', ''].map((x) => readFigure(x)), ['12300', '1204', '120000', '3000000', '987', '', '', '']);
  assert.deepEqual(['0:07', '7.4s', '1m 5s', '12 sec', '1:02:03', 'x'].map((x) => readFigure(x, true)), ['7', '7.4', '65', '12', '3723', '']);
});
test('only brands still being talked to count as quiet, longest first', () => {
  const now = Date.now(), d = (brand: string, stage: string, days: number, sample = false) => ({ brand, stage, sample, updatedAt: now - days * 864e5 });
  assert.deepEqual(quiet([d('A', 'Talking', 6), d('B', 'Inquiry', 9), d('C', 'Agreed', 30), d('D', 'Talking', 4), d('E', 'Talking', 20, true)], now).map((x) => [x.deal.brand, x.days]), [['B', 9], ['A', 6]]);
});
