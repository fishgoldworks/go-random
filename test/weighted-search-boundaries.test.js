'use strict';
const { test } = require('node:test');
const { library: R, assert, nearOne } = require('./helpers/helpers.js');

// Large zero plateaus cross multiple binary-search partitions; expectations
// come from the four equal eligible positions, not the search implementation.
for (const [name, create] of [
  ['randIndex', (items, weights, source) => () => R.randIndex(items, weights, source)],
  ['randPick', (items, weights, source) => () => R.randPick(items, weights, source)],
  ['createPicker', (items, weights, source) => R.createPicker(items, weights, source)]
]) {
  test('weighted search: ' + name + ' crosses large excluded plateaus and exact bucket boundaries', () => {
    for (const size of [1025, 65537]) {
      const items = Array.from({ length: size }, (_, index) => index);
      const positions = [1, Math.floor(size / 4), Math.floor(size / 2) + 1, size - 2];
      for (const positive of [1, Infinity]) {
        const weights = new Array(size).fill(0);
        for (const position of positions) weights[position] = positive;
        let draw = 0;
        const choose = create(items, weights, () => draw);
        for (const [unit, expected] of [
          [0, positions[0]],
          [0.25 - Number.EPSILON, positions[0]],
          [0.25, positions[1]],
          [0.5 - Number.EPSILON, positions[1]],
          [0.5, positions[2]],
          [0.75 - Number.EPSILON, positions[2]],
          [0.75, positions[3]],
          [nearOne, positions[3]]
        ]) {
          draw = unit;
          assert.equal(choose(), expected);
        }
      }
    }
  });
}
