'use strict';
const { test } = require('node:test');
const vm = require('node:vm');
const { library: R, assert, seeded, nearOne } = require('./helpers/helpers.js');

// These tests use only public calls. Boundary expectations are mathematical
// bounds, not copies of the internal random-bit assembly.
for (const bits of [1, 2, 8, 25, 26, 27, 29, 30, 31, 32, 33, 52, 53]) {
  const max = 2 ** bits - 1;
  for (const min of [0, -max]) {
    const upper = min + max;
    test(`integer bucket boundaries: ${bits} bits from ${min}`, () => {
      assert.equal(
        R.randInt(min, upper, () => 0),
        min
      );
      assert.equal(
        R.randInt(min, upper, () => nearOne),
        upper
      );
      const random = seeded(1234 + bits);
      for (let i = 0; i < 150; i++) {
        const result = R.randInt(min, upper, random);
        assert(Number.isSafeInteger(result));
        assert(result >= min && result <= upper);
      }
    });
  }
}
for (const [min, max, expected] of [
  [0.1, 0.2, []],
  [0.1, 2.9, [1, 2]],
  [-2.9, -0.1, [-2, -1]],
  [-1.1, 1.1, [-1, 0, 1]],
  [0, 0, [0]],
  [3, 3, [3]],
  [-0.1, 0.1, [0]],
  [2.9, 0.1, [1, 2]]
]) {
  test(`zero-precision float tick set: ${min}..${max}`, () => {
    if (!expected.length) {
      assert.throws(() => R.randFloat(min, max, 0), RangeError);
      return;
    }
    const values = new Set();
    const random = seeded(97);
    for (let i = 0; i < 250; i++) {
      const result = R.randFloat(min, max, 0, random);
      assert.equal(typeof result, 'number');
      assert(expected.includes(result));
      values.add(result);
    }
    assert.deepEqual(
      [...values].sort((a, b) => a - b),
      expected
    );
  });
}
for (const make of [
  () =>
    Object.assign(new String('a😀'), {
      *[Symbol.iterator]() {
        yield 42;
      }
    }),
  () => vm.runInNewContext('Object.assign(new String("a😀"), {*[Symbol.iterator](){yield 42;}})')
]) {
  test(`boxed text ignores custom iterator: ${make.toString()}`, () => {
    const text = make();
    assert.equal(
      R.randPick(text, null, () => 0),
      'a'
    );
    assert.equal(R.createPicker(text, null, () => 0)(), 'a');
    assert.deepEqual(
      R.randSample(text, 1, () => 0),
      ['a']
    );
    assert.deepEqual(
      R.randShuffle(text, () => 0),
      ['😀', 'a']
    );
  });
}

for (const [min, max] of [
  [-0, -0],
  [-0.1, 0],
  [0, -0.1],
  [-Number.MIN_VALUE, Number.MIN_VALUE],
  [-0.9, 0.9]
]) {
  test(`zero-precision singleton keeps canonical positive zero: ${min}..${max}`, () => {
    const value = R.randFloat(min, max, 0, () => {
      throw new Error('singleton must not draw');
    });
    assert(Object.is(value, 0), 'Quantized zero must remain positive zero, matching decimal parsing');
  });
}
