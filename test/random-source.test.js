'use strict';

const { test } = require('node:test');
const { library: R, assert, seeded, label } = require('./helpers/helpers.js');

const calls = {
  randBool: (random) => R.randBool(random),
  randInt: (random) => R.randInt(0, 15, random),
  randFloat: (random) => R.randFloat(0, 1, undefined, random),
  'randFloat with precision': (random) => R.randFloat(0, 0.3, 1, random),
  randDate: (random) => R.randDate(0, 15, random),
  randIndex: (random) => R.randIndex(['a', 'b'], undefined, random),
  'weighted randIndex': (random) => R.randIndex(['a', 'b'], [1, 1], random),
  randPick: (random) => R.randPick(['a', 'b'], undefined, random),
  'weighted randPick': (random) => R.randPick(['a', 'b'], [1, 1], random),
  randStr: (random) => R.randStr(4, 'ab', random)
};

for (const [name, run] of Object.entries(calls)) {
  for (const bad of [null, false, 0, 'random', {}, []]) {
    test(`${name}: rejects non-function source ${label(bad)} when a draw is needed`, () => {
      assert.throws(() => run(bad), TypeError);
    });
  }
  for (const bad of [undefined, null, '0.5', true, {}, new Number(0.5), 1n]) {
    test(`${name}: rejects non-numeric source output ${label(bad)}`, () => {
      assert.throws(() => run(() => bad), TypeError);
    });
  }
  for (const bad of [NaN, -Infinity, Infinity, -0.01, 1, 1.01]) {
    test(`${name}: rejects out-of-domain source output ${label(bad)}`, () => {
      assert.throws(() => run(() => bad), RangeError);
    });
  }
  test(`${name}: accepts zero and a negative-zero source result`, () => {
    assert.doesNotThrow(() => run(() => 0));
    assert.doesNotThrow(() => run(() => -0));
  });

  test(`${name}: propagates a caller's source exception`, () => {
    const error = new Error('source failed');
    assert.throws(
      () =>
        run(() => {
          throw error;
        }),
      (value) => value === error
    );
  });

  test(`${name}: equal seeded sources produce equal result sequences`, () => {
    const a = seeded(1487),
      b = seeded(1487);

    const first = Array.from({ length: 20 }, () => run(a));
    const second = Array.from({ length: 20 }, () => run(b));

    assert.deepEqual(first, second);
  });

  test(`${name}: defaults to Math.random and does not cache a global replacement`, (t) => {
    let draws = 0;
    t.mock.method(Math, 'random', () => {
      draws++;
      return 0;
    });
    assert.doesNotThrow(() => run(undefined));
    assert(draws > 0);
  });

  test(`${name}: an explicit source is independent of the global source`, (t) => {
    t.mock.method(Math, 'random', () => {
      throw new Error('Unexpected global source');
    });
    assert.doesNotThrow(() => run(() => 0));
  });
}
