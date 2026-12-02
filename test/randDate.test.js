'use strict';

const { test } = require('node:test');
const vm = require('node:vm');
const { library: R, assert, seeded, nearOne, noRandom, inRange, label } = require('./helpers/helpers.js');

const LIMIT = 8640000000000000;
for (const value of [
  0,
  null,
  false,
  true,
  123,
  '2000-01-01T00:00:00.000Z',
  new Date(100),
  vm.runInNewContext('new Date(100)')
]) {
  test(`randDate: accepts date-compatible singleton ${label(value)}`, () => {
    const result = R.randDate(value, value, noRandom);
    assert(result instanceof Date);
    assert.equal(result.getTime(), new Date(value).getTime());
    assert.notEqual(result, value);
  });
}
for (const value of [new Date(NaN), NaN, Infinity, -Infinity, 'bad', {}, LIMIT + 1, -LIMIT - 1, Symbol('date'), 1n]) {
  test(`randDate: rejects invalid date ${label(value)}`, () => {
    assert.throws(() => R.randDate(value), TypeError);
    assert.throws(() => R.randDate(0, value), TypeError);
  });
}
test('randDate: default upper bound is the current timestamp', (t) => {
  t.mock.method(Date, 'now', () => 15);
  inRange(R.randDate().getTime(), 0, 15, true);
  inRange(R.randDate(undefined).getTime(), 0, 15, true);
  inRange(R.randDate(undefined, undefined).getTime(), 0, 15, true);
  assert.equal(R.randDate(undefined, undefined, () => nearOne).getTime(), 15);
});
for (const value of [100, -100, '2000-01-01T00:00:00.000Z']) {
  test(`randDate: a single bound ${label(value)} is paired with the epoch`, () => {
    const time = new Date(value).getTime();
    inRange(R.randDate(value).getTime(), Math.min(0, time), Math.max(0, time), true);
  });
}
test('randDate: inclusive endpoints and reversed bounds are supported', () => {
  assert.equal(R.randDate(100, 107, () => 0).getTime(), 100);
  assert.equal(R.randDate(100, 107, () => nearOne).getTime(), 107);
  assert.equal(R.randDate(107, 100, () => 0).getTime(), 100);
});

test('randDate: fractional timestamps follow Date truncation', () => {
  assert.equal(R.randDate(1.9, 1.9, noRandom).getTime(), 1);
});

test('randDate: original Date objects are not mutated', () => {
  const a = new Date(100),
    b = new Date(107);
  const value = R.randDate(a, b, () => 0);
  assert.notEqual(value, a);
  assert.notEqual(value, b);
  assert.equal(a.getTime(), 100);
  assert.equal(b.getTime(), 107);
});
for (const bounds of [
  [-LIMIT, LIMIT],
  [-LIMIT, 0],
  [0, LIMIT],
  [-LIMIT, -LIMIT],
  [LIMIT, LIMIT]
]) {
  test(`randDate: supports the full Date domain ${bounds}`, () => {
    const random = seeded(21);
    for (let i = 0; i < 200; i++) inRange(R.randDate(bounds[0], bounds[1], random).getTime(), ...bounds, true);
  });
}
