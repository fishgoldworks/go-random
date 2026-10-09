'use strict';

const { test } = require('node:test');
const { library: R, assert, nearOne } = require('./helpers/helpers.js');

for (const [unit, expected] of [
  [0, false],
  [0.25, false],
  [0.5 - Number.EPSILON, false],
  [0.5, true],
  [0.75, true],
  [nearOne, true]
]) {
  test(`randBool(${unit}) returns the boolean ${expected}`, () => {
    assert.equal(
      R.randBool(() => unit),
      expected
    );
  });
}
test('randBool has a balanced deterministic partition', () => {
  let trueCount = 0;
  for (let i = 0; i < 1024; i++) trueCount += Number(R.randBool(() => (i + 0.5) / 1024));
  assert.equal(trueCount, 512);
});
