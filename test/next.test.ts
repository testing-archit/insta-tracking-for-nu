import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blank } from '../shared/constants.ts';
import { oneThing } from '../shared/next.ts';
import { stepOf } from '../shared/plan.ts';
import { bestDay, learnt, overTime, whoWatches } from '../shared/say.ts';

const project = (x: object) => ({ ...blank.project, id: 'p', kind: 'project', updatedAt: 1, title: 'Terrace song', ...x }) as any, shots = (...done: boolean[]) => done.map((d, i) => ({ id: String(i), text: 'x', done: d }));
const idea = (x: object) => ({ ...blank.idea, id: 'i', kind: 'idea', updatedAt: 1, ...x }) as any;
test('a project moves from idea to post as the work gets done', () => {
  const at = (x: object) => { const s = stepOf(project(x)); return `${s.phase}: ${s.todo}`; }, written = { hook: 'a', script: 'b' };
  assert.equal(at({}), 'Idea: Write the opening');
  assert.equal(at({ hook: 'a' }), 'Idea: Write the script');
  assert.equal(at(written), 'Film: List the shots');
  assert.equal(at({ ...written, shots: shots(false, false) }), 'Film: Pick a shoot day');
  assert.equal(at({ ...written, shots: shots(true, false), shootDate: '2027-01-02' }), 'Film: Film 1 more shot');
  assert.equal(at({ stage: 'Ready to shoot' }), 'Film: Add your footage');
  assert.equal(at({ fileIds: ['f'] }), 'Edit: Finish the edit');
  assert.equal(at({ fileIds: ['f'], ideaId: 'i' }), 'Idea: Write the opening', 'a voice note from the idea is not footage');
  assert.equal(at({ fileIds: ['f'], finalIds: ['f'] }), 'Post: Write the caption');
  assert.equal(at({ finalIds: ['f'], caption: 'c' }), 'Post: Review and approve');
  assert.equal(at({ finalIds: ['f'], caption: 'c', stage: 'Scheduled' }), 'Post: Ready to go');
});
test('Home names one thing, and made-up samples never count', () => {
  const ask = (projects: any[], ideas: any[] = [], events: any[] = []) => oneThing({ projects, ideas, events, now: '2027-01-01' });
  assert.equal(ask([]).button, 'New idea');
  assert.equal(ask([project({ sample: true })], [idea({ sample: true })]).button, 'New idea');
  assert.equal(ask([], [idea({}), idea({ id: 'j' })]).about, 'You have 2 saved.');
  assert.equal(ask([project({ id: 'a' }), project({ id: 'b', date: '2027-01-03', stage: 'Editing', fileIds: ['f'] })]).projectId, 'b');
  assert.deepEqual(ask([project({ stage: 'Ready for review', finalIds: ['f'] })]).open, ['page', 'content/review/p']);
  assert.equal(ask([project({ stage: 'Published' }), project({ stage: 'Scheduled' })]).button, 'New idea');
  const shoot = { key: 'k', date: '2027-01-01', time: '', type: 'shoot', title: 'Terrace song', note: 'Shoot day', open: ['project', 'p'], drag: '', sample: false };
  assert.equal(ask([project({ shootDate: '2027-01-01' })], [], [shoot]).title, 'Film Terrace song today');
});
const post = (pillar: string, shares: number, i: number, sample = false) => ({ key: `${pillar}${i}`, title: 't', date: '', time: '', pillar, series: '', format: 'Reel', hookType: '', lengthSec: null, brand: false, metrics: { shares }, source: 'Instagram', updatedAt: '', sample, projectId: '', igMediaId: '', url: '' }) as any;
const set = (a: number, b: number, n = 5, sample = false) => [...Array(n).keys()].flatMap((i) => [post('Music', a, i, sample), post('Drama', b, i, sample)]);
test('a pattern is only claimed when it is clear', () => {
  assert.equal(learnt(set(20, 10))?.text, 'Music posts get shared about 2 times as much as your others.');
  assert.deepEqual(learnt(set(20, 10))?.start, { pillar: 'Music' });
  assert.equal(learnt(set(12, 10)), null, 'too close'); assert.equal(learnt(set(20, 10, 4)), null, 'too few'); assert.equal(learnt(set(20, 10, 5, true)), null, 'made up'); assert.equal(learnt(set(20, 0)), null, 'nothing to divide by');
});
test('charts say what they show', () => {
  assert.equal(overTime('Views', 124, 100, 'Terrace song'), 'Views are up 24% on the four weeks before. “Terrace song” brought the most.');
  assert.equal(overTime('Views', 101, 100), 'Views are about the same as the four weeks before.'); assert.equal(overTime('Views', 10, 0), '');
  assert.match(whoWatches([{ name: 'NON_FOLLOWER', value: 80 }, { name: 'FOLLOWER', value: 20 }]), /don’t follow you yet/); assert.equal(whoWatches([]), '');
  assert.equal(bestDay([{ name: 'Sat', value: 300, n: 4 }, { name: 'Mon', value: 100, n: 3 }, { name: 'Tue', value: 9000, n: 1 }]), 'Saturday posts have done best so far.');
});
