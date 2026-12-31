import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clock, firstName, midnight, roundNumber, season, wins, type Facts } from '../shared/areas/celebrate.ts';

const at = (s: string) => Date.parse(`${s}+05:30`);
test('the season follows India time, in any year', () => {
  assert.equal(midnight(2027), at('2027-01-01T00:00:00'));
  assert.equal(season(at('2026-12-31T17:59:59')), null);
  assert.deepEqual(season(at('2026-12-31T18:00:00')), { phase: 'countdown', year: 2027, left: 6 * 36e5 });
  assert.deepEqual(season(at('2026-12-31T23:59:59')), { phase: 'countdown', year: 2027, left: 1000 });
  assert.deepEqual(season(at('2027-01-01T00:00:00')), { phase: 'new', year: 2027 });
  assert.deepEqual(season(at('2027-01-07T23:59:59')), { phase: 'new', year: 2027 });
  assert.equal(season(at('2027-01-08T00:00:00')), null);
  assert.equal(season(at('2027-06-01T12:00:00')), null);
  assert.deepEqual(season(at('2031-01-02T09:00:00')), { phase: 'new', year: 2031 });
});
test('the clock shows whole seconds', () => { assert.deepEqual(clock(6 * 36e5), ['06', '00', '00']); assert.deepEqual(clock(61_200), ['00', '01', '02']); assert.deepEqual(clock(-5), ['00', '00', '00']); });
test('names and round numbers', () => {
  assert.equal(firstName('  Avni Shah '), 'Avni'); assert.equal(firstName(''), '');
  assert.deepEqual([99, 1632, 1999, 2000, 10_400, 27_000, 130_000].map(roundNumber), [0, 1000, 1000, 2000, 10_000, 20_000, 100_000]);
});
test('each win is marked once, and old ones stay quiet', () => {
  const now = at('2027-01-10T12:00:00'), f = (x: Partial<Facts>): Facts => ({ posts: [], paid: [], goals: [], followers: null, ...x });
  const post = { id: 'p1', title: 'Rain song', day: '2027-01-10' }, first = wins(null, f({ posts: [post], followers: 1900 }), now);
  assert.deepEqual(first.wins, [], 'the first look only takes note');
  const next = wins(first.seen, f({ posts: [post, { id: 'p2', title: 'Terrace', day: '2027-01-10' }, { id: 'p3', title: 'Old', day: '2026-11-01' }], followers: 1900 }), now);
  assert.deepEqual(next.wins, [{ kind: 'post', text: 'Posted: Terrace' }]);
  assert.deepEqual(wins(next.seen, f({ posts: [post], paid: [{ id: 'd', title: 'Leaf Tea', day: '2027-01-09' }], followers: 2003 }), now).wins.map((w) => w.kind), ['paid', 'followers']);
  const goal = wins(next.seen, f({ goals: [{ id: 'g', target: 2000, from: 1700 }], followers: 2003 }), now);
  assert.deepEqual(goal.wins, [{ kind: 'goal', text: 'Goal reached: 2,000 followers' }], 'the goal and its number are one win');
  assert.deepEqual(wins(goal.seen, f({ goals: [{ id: 'g', target: 2000, from: 1700 }], followers: 1990 }), now).wins, []);
  assert.deepEqual(wins(wins(goal.seen, f({ followers: 1990 }), now).seen, f({ followers: 2005 }), now).wins, [], 'dipping under and back is not a second win');
  const offline = wins(null, f({}), now); assert.deepEqual(wins(offline.seen, f({ followers: 1700 }), now).wins, [], 'connecting Instagram is not a milestone');
});
