const test = require('node:test');
const assert = require('node:assert');
const { suggest } = require('./concierge');

test('only valid venues, best first', () => {
  const ids = suggest({ budget: 600, diet: ['vegetarian'], time: '17:00', anchorId: 'v1' }).map((v) => v.id);
  assert.deepStrictEqual(ids, ['v2', 'v6']);
});