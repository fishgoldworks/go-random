'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const number = require('../src/utils/expectValidNumber');
const { library: R } = require('./helpers/helpers.js');
test('number validation uses the default diagnostic name without changing coercion', () => {
  assert.equal(number('3'), 3);
  assert.throws(() => number(NaN), { name: 'TypeError', message: 'Expected value to be a valid number' });
});

test('public picker: empty or zero-weight snapshots do not request random input', () => {
  const unavailable = () => {
    throw new Error('No randomness is needed');
  };
  assert.equal(R.createPicker([], [], unavailable)(), undefined);
  assert.equal(R.createPicker(['a', 'b'], [0, 0], unavailable)(), undefined);
});
