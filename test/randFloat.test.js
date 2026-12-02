'use strict';

const { test } = require('node:test');
const { library: R, assert, seeded, nearOne, noRandom, inRange, label } = require('./helpers/helpers.js');

for (const precision of [undefined, null]) {
  test(`randFloat: ${precision} precision leaves the result unformatted`, () => {
    assert.equal(
      R.randFloat(0, 1, precision, () => 0.123456789),
      0.123456789
    );
  });
}
test('randFloat: zero draw selects the lower bound and half draw selects the midpoint', () => {
  assert.equal(
    R.randFloat(-10, 10, null, () => 0),
    -10
  );
  assert.equal(
    R.randFloat(-10, 10, null, () => 0.5),
    0
  );
});

test('randFloat: reversed bounds use the same interval', () => {
  assert.equal(
    R.randFloat(10, -10, null, () => 0.25),
    -5
  );
});
for (const bound of [-2.3, 2.3]) {
  test(`randFloat: one bound ${bound} means an interval with zero`, () => {
    for (let i = 0; i < 20; i++) inRange(R.randFloat(bound), Math.min(0, bound), Math.max(0, bound));
  });
}
for (const value of [0, -3.5, Number.MAX_VALUE, -Number.MAX_VALUE, Number.MIN_VALUE]) {
  test(`randFloat: equal unquantized bounds ${value} need no source`, () =>
    assert.equal(R.randFloat(value, value, undefined, noRandom), value));
}
for (const unit of [0, 0.25, 0.5, 0.75, nearOne]) {
  test(`randFloat: finite opposite extremes do not overflow at ${unit}`, () => {
    inRange(
      R.randFloat(-Number.MAX_VALUE, Number.MAX_VALUE, null, () => unit),
      -Number.MAX_VALUE,
      Number.MAX_VALUE
    );
  });
}
for (const [min, max] of [
  [0, Number.MIN_VALUE],
  [-Number.MIN_VALUE, Number.MIN_VALUE],
  [1, 1 + Number.EPSILON]
]) {
  test(`randFloat: extremely narrow intervals stay bounded ${min}..${max}`, () => {
    for (const unit of [0, 0.5, nearOne])
      inRange(
        R.randFloat(min, max, null, () => unit),
        min,
        max
      );
  });
}
for (const value of [0.29, -0.29, 0.58, -0.58, 1.1, -1.1]) {
  test(`randFloat: valid quantized singleton ${value} returns a number`, () => {
    assert.equal(R.randFloat(value, value, 2, noRandom), value);
  });
}
for (const [min, max, places] of [
  [0.11, 0.12, 1],
  [0.18, 0.19, 1],
  [-0.19, -0.18, 1],
  [0.125, 0.125, 2],
  [0.1, 0.2, 0]
]) {
  test(`randFloat: rejects an empty ${places}-place grid in ${min}..${max}`, () =>
    assert.throws(() => R.randFloat(min, max, places), RangeError));
}
for (const places of [-1, 1.5, 101, Infinity, -Infinity]) {
  test(`randFloat: rejects invalid precision ${places}, including equal bounds`, () =>
    assert.throws(() => R.randFloat(1, 1, places), RangeError));
}
for (const places of [NaN, 'bad', {}, Symbol('precision')]) {
  test(`randFloat: rejects non-numeric precision ${label(places)}`, () =>
    assert.throws(() => R.randFloat(0, 1, places), TypeError));
}
for (const places of ['2', new Number(2), 2n]) {
  test(`randFloat: numeric coercion applies to precision ${label(places)}`, () =>
    assert.equal(R.randFloat(0.29, 0.29, places), 0.29));
}
test('randFloat: precision zero samples integer ticks', () => {
  const random = seeded(628);
  for (let i = 0; i < 100; i++) inRange(R.randFloat(-4.1, 7.1, 0, random), -4, 7, true);
});

test('randFloat: positive precision returns numeric grid members, not formatted strings', () => {
  const allowed = new Set([0.12, 0.13, 0.14]);
  const found = new Set(),
    random = seeded(12);
  for (let i = 0; i < 200; i++) {
    const result = R.randFloat(0.111, 0.149, 2, random);
    assert(allowed.has(result));
    found.add(result);
  }
  assert.deepEqual(found, allowed);
});

test('randFloat: rejects decimal-scaled endpoints outside the safe domain', () => {
  assert.throws(() => R.randFloat(1e20, 1e21, 2), RangeError);
  assert.throws(() => R.randFloat(-1, 1, 100), RangeError);
});

test('randFloat: high-precision tiny values retain every valid singleton', () => {
  for (let places = 0; places <= 100; places++) {
    for (const tick of [-29, -3, -1, 0, 1, 3, 29]) {
      const value = Number(`${tick}e-${places}`);
      assert.equal(R.randFloat(value, value, places, noRandom), value);
    }
  }
});
