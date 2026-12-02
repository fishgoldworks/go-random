'use strict';

const { test } = require('node:test');
const { library: R, assert, label, MAX, inRange } = require('./helpers/helpers.js');

for (const name of ['randInt', 'randFloat']) {
  for (const bound of [NaN, 'not a number', {}, Symbol('number')]) {
    for (const position of ['minimum', 'maximum']) {
      test(`${name}: rejects ${label(bound)} as ${position}`, () => {
        assert.throws(() => (position === 'minimum' ? R[name](bound, 2) : R[name](0, bound)), TypeError);
      });
    }
  }
  for (const bound of [Infinity, -Infinity, 'Infinity', '-Infinity']) {
    test(`${name}: rejects non-finite bound ${label(bound)}`, () => {
      assert.throws(() => R[name](bound), RangeError);
      assert.throws(() => R[name](0, bound), RangeError);
    });
  }
  for (const input of [null, false, '', '  ', [], new Number(0), 0n]) {
    test(`${name}: retains numeric coercion of zero-like ${label(input)}`, () => {
      assert.equal(R[name](input), 0);
    });
  }
  for (const input of [
    '3',
    new Number(3),
    3n,
    {
      valueOf() {
        return 3;
      }
    }
  ]) {
    test(`${name}: coerces equal numeric bounds ${label(input)}`, () => {
      assert.equal(R[name](input, input), 3);
    });
  }
  test(`${name}: propagates conversion errors unchanged`, () => {
    const error = new Error('conversion failed');
    const bound = {
      valueOf() {
        throw error;
      }
    };
    assert.throws(
      () => R[name](bound, 2),
      (value) => value === error
    );
  });

  test(`${name}: no arguments and explicit undefined bounds use defaults`, () => {
    const max = name === 'randInt' ? MAX : Number.MAX_VALUE;
    inRange(R[name](), 0, max, name === 'randInt');
    inRange(R[name](undefined), 0, max, name === 'randInt');
    inRange(R[name](undefined, undefined), 0, max, name === 'randInt');
  });

  test(`${name}: true is coerced to one`, () => {
    inRange(R[name](true), 0, 1, name === 'randInt');
  });
}
