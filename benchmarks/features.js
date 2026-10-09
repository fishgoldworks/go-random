'use strict';
const R = require('../index.js');
const seeded = require('./seeded.js');
const items = Array.from({ length: 1000 }, (_, i) => i),
  weights = items.map((i) => (i % 11) + 1);
const cases = [
  [
    'randInt direct 0..100',
    200000,
    () => {
      const source = seeded(5);
      return () => R.randInt(0, 100, source);
    }
  ],
  [
    'int namespace alias 0..100',
    200000,
    () => {
      const source = seeded(5);
      return () => R.int(0, 100, source);
    }
  ],
  [
    'createRandom: randInt bound 0..100 (setup excluded)',
    200000,
    () => {
      const rand = R.createRandom(seeded(5));
      return () => rand.randInt(0, 100);
    }
  ],
  [
    'createRandom: int bound alias 0..100 (setup excluded)',
    200000,
    () => {
      const rand = R.createRandom(seeded(5));
      return () => rand.int(0, 100);
    }
  ],
  [
    'createRandom: setup bound API (shared pre-existing source)',
    10000,
    () => {
      const source = seeded(5);
      let rand;
      const operation = () => {
        rand = R.createRandom(source);
        return 1;
      };
      operation.afterBatch = () => rand.int(0, 100);
      return operation;
    }
  ],
  [
    'randPick: rebuild 1000 weights per draw',
    20000,
    () => {
      const s = seeded(5);
      return () => R.randPick(items, weights, s);
    }
  ],
  [
    'createPicker: draw from 1000-weight snapshot (setup excluded)',
    20000,
    () => R.createPicker(items, weights, seeded(5))
  ],
  [
    'createPicker: setup 1000-item weighted snapshot',
    2000,
    () => {
      const source = seeded(5);
      let picker;
      const operation = () => {
        picker = R.createPicker(items, weights, source);
        return 1;
      };
      // Observe the last snapshot after timing, without adding a draw to setup.
      operation.afterBatch = () => picker();
      return operation;
    }
  ],
  [
    'randShuffle 1000 entries then slice 10',
    3000,
    () => {
      const s = seeded(5);
      return () => R.randShuffle(items, s).slice(0, 10)[0];
    }
  ],
  [
    'randSample 10 from 1000',
    3000,
    () => {
      const s = seeded(5);
      return () => R.randSample(items, 10, s)[0];
    }
  ],
  [
    'randShuffle 1000 (copying)',
    3000,
    () => {
      const s = seeded(5);
      return () => R.randShuffle(items, s)[0];
    }
  ],
  [
    'randShuffleInPlace 1000 (reused mutable array)',
    3000,
    () => {
      const s = seeded(5),
        a = [...items];
      return () => R.randShuffleInPlace(a, s)[0];
    }
  ]
];
module.exports = cases;
