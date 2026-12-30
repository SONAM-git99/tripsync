const test = require('node:test');
const assert = require('node:assert');
const { split, toPaise, overlaps } = require('./money');
const { suggest, km, venues, mins } = require('./concierge');

test('even and weighted splits add up exactly', () => {
  const even = split(toPaise(100), ['a', 'b', 'c'].map((user) => ({ user, weight: 1 })));
  assert.deepStrictEqual(even.map((s) => s.amount), [3334, 3333, 3333]);
  const w = split(1001, [{ user: 'a', weight: 2 }, { user: 'b', weight: 1 }]);
  assert.strictEqual(w[0].amount + w[1].amount, 1001);
});
test('overlap is detected, back-to-back is not', () => {
  const i = (title, start, end) => ({ title, day: 1, start, end });
  assert.strictEqual(overlaps([i('a', '10:00', '12:00'), i('b', '11:00', '13:00'), i('c', '13:00', '14:00')]).length, 1);
});
test('every suggestion obeys all limits (24 requests)', () => {
  for (const budget of [200, 400, 600, 2000])
    for (const time of ['09:00', '14:00', '19:00'])
      for (const diet of [['vegetarian'], ['halal']])
        for (const v of suggest({ budget, time, diet, anchorId: 'v1' })) {
          assert.ok(v.price <= budget && diet.every((d) => v.diet.includes(d)) && km(venues[0], v) <= 2);
          assert.ok(mins(v.open) <= mins(time) - 30 && mins(v.close) >= mins(time) + 60);
        }
});
