// Every page has one home in the menu, and nothing in it leads nowhere.
import assert from 'node:assert/strict';
import test from 'node:test';
import { PLACES, placeOf, placesFor } from '../src/places.ts';

const all = PLACES.flatMap((p) => [...p.main, ...p.more.flatMap(([, xs]) => xs)].map((x) => [p.key, ...x] as const));
test('no page is listed twice, and each belongs to the place it is listed in', () => {
  assert.equal(new Set(all.map((x) => x[1])).size, all.length);
  for (const [place, at] of all) assert.equal(placeOf(at.split('/')).key, place, at);
});
test('five places in the bar, at most four pages up front', () => {
  assert.equal(PLACES.filter((p) => p.key !== 'you').length, 5); for (const p of PLACES) assert.ok(p.main.length <= 4, p.name);
});
test('a member without extra access sees no brands, inbox or admin pages', () => {
  const seen = placesFor({ id: 'm', name: 'M', email: '', role: 'member', access: [], owner: false }), pages = seen.flatMap((p) => [...p.main, ...p.more.flatMap(([, xs]) => xs)].map((x) => x[0]));
  assert.ok(!seen.some((p) => p.key === 'brands')); assert.ok(!pages.some((x) => /^(brands|agents|team)|kit|links|comments|messages|settings|safety|firsts/.test(x))); assert.ok(pages.includes('profile/account'));
});
