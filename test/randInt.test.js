'use strict';

const { test } = require('node:test');
const { library: R, assert, MAX, nearOne, noRandom, seeded, sequence, inRange } = require('./helpers/helpers.js');

for (const [min, max, expected] of [
  [3, 3, 3],
  [-3, -3, -3],
  [0, 0, 0],
  [0.1, 1.2, 1],
  [-1.2, -0.1, -1],
  [MAX, MAX, MAX],
  [-MAX, -MAX, -MAX]
]) {
  test(`randInt: deterministic interval ${min}..${max}`, () => assert.equal(R.randInt(min, max, noRandom), expected));
}

test('randInt: preserves negative zero when it is the first bound', () => {
  assert(Object.is(R.randInt(-0, 0, noRandom), -0));
});

test('randInt: preserves positive zero when it is the first bound', () => {
  assert(Object.is(R.randInt(0, -0, noRandom), 0));
});

for (const [min, max] of [
  [0.1, 0.2],
  [-0.2, -0.1],
  [3.1, 3.9],
  [0.5, 0.5]
]) {
  test(`randInt: rejects empty inward-rounded interval ${min}..${max}`, () => {
    assert.throws(() => R.randInt(min, max, noRandom), RangeError);
    assert.throws(() => R.randInt(max, min, noRandom), RangeError);
  });
}
for (const bounds of [
  [MAX + 1, MAX + 1],
  [0, MAX + 1],
  [-MAX - 1, 0],
  [-Number.MAX_VALUE, Number.MAX_VALUE]
]) {
  test(`randInt: rejects unsafe integer endpoints ${bounds}`, () =>
    assert.throws(() => R.randInt(...bounds), RangeError));
}
for (const bound of [-8, 8, -0.9, 0.9]) {
  test(`randInt: one bound ${bound} means an interval with zero`, () => {
    for (let i = 0; i < 20; i++)
      inRange(R.randInt(bound), Math.ceil(Math.min(0, bound)), Math.floor(Math.max(0, bound)), true);
  });
}
for (const count of [2, 4, 8, 16, 32, 64]) {
  test(`randInt: all ${count} outcomes are reachable with controlled inputs`, () => {
    const found = new Set();
    for (let i = 0; i < count; i++) found.add(R.randInt(0, count - 1, () => (i + 0.5) / count));
    assert.deepEqual(
      [...found],
      Array.from({ length: count }, (_, i) => i)
    );
  });
}
test('randInt: inclusive small-range endpoints are reachable', () => {
  assert.equal(
    R.randInt(-4, 3, () => 0),
    -4
  );
  assert.equal(
    R.randInt(-4, 3, () => nearOne),
    3
  );
});

test('randInt: reversed bounds use the same interval', () => {
  const left = seeded(734),
    right = seeded(734);
  for (let i = 0; i < 100; i++) assert.equal(R.randInt(40, -12, left), R.randInt(-12, 40, right));
});

test('randInt: the full default domain contains reachable odd and even results', () => {
  const random = seeded(734),
    parity = new Set();
  for (let i = 0; i < 1000; i++) parity.add(R.randInt(undefined, undefined, random) % 2);
  assert.deepEqual([...parity].sort(), [0, 1]);
});

test('randInt: the maximum safe integer is reachable', () =>
  assert.equal(
    R.randInt(0, MAX, () => nearOne),
    MAX
  ));

test('randInt: rejects a stuck valid source instead of looping forever', () => {
  assert.throws(() => R.randInt(0, 2, () => nearOne), RangeError);
});

test('randInt: resumes after initially unsuitable draws', () => {
  inRange(R.randInt(0, 2, sequence([nearOne, nearOne, 0])), 0, 2, true);
});

test('randInt: accepts a candidate after 127 consecutive rejections', () => {
  const random = sequence(Array(127).fill(nearOne));
  assert.equal(R.randInt(0, 2, random), 0);
});

test('randInt: rejects after 128 consecutive unsuitable candidates', () => {
  const random = sequence(Array(128).fill(nearOne));
  assert.throws(() => R.randInt(0, 2, random), RangeError);
});

test('randInt: wide signed domains also reject a source stuck outside the interval', () => {
  assert.throws(() => R.randInt(-MAX, 1, () => 0.49999999), RangeError);
});
for (const bounds of [
  [-4, 7],
  [0, 2],
  [0, 2 ** 26 - 1],
  [0, 2 ** 26],
  [0, 2 ** 32 - 1],
  [0, 2 ** 32],
  [0, MAX],
  [-MAX, 0],
  [-MAX, MAX],
  [-MAX, -MAX + 31],
  [MAX - 31, MAX],
  [-MAX + 15, 17]
]) {
  test(`randInt: safe bounded values throughout ${bounds}`, () => {
    const random = seeded(734);
    for (let i = 0; i < 500; i++) inRange(R.randInt(bounds[0], bounds[1], random), ...bounds, true);
  });
}
