'use strict';

const { test } = require('node:test');
const { library: R, assert, seeded, inRange, MAX } = require('./helpers/helpers.js');

// These checks assert public invariants and enumerate legal outcomes. They do
// not reproduce the implementation's integer mapping or import private helpers.
test('property: random integer intervals preserve bounds, type and integrality', () => {
  const random = seeded(0xc0ffee);
  for (let i = 0; i < 10000; i++) {
    let min, max;
    if (i % 3 === 0) {
      min = -MAX + Math.floor(random() * 1024);
      max = MAX - Math.floor(random() * 1024);
    } else if (i % 3 === 1) {
      min = Math.floor(random() * 2 ** 32) - 2 ** 31;
      max = min + Math.floor(random() * 2 ** 32);
    } else {
      min = -Math.floor(random() * MAX);
      max = Math.floor(random() * MAX);
    }
    inRange(R.randInt(min, max, random), min, max, true);
  }
});

test('property: decimal results belong to an independently enumerated legal grid', () => {
  const random = seeded(179);
  for (let places = 0; places <= 100; places++) {
    for (let i = 0; i < 20; i++) {
      const first = Math.floor(random() * 200) - 100,
        last = first + Math.floor(random() * 8);
      const min = Number(`${first + 0.2}e-${places}`),
        max = Number(`${last + 0.8}e-${places}`);
      const allowed = new Set();
      for (let tick = first - 2; tick <= last + 2; tick++) {
        const value = Number(`${tick}e-${places}`);
        if (value >= min && value <= max) allowed.add(value);
      }
      for (let draw = 0; draw < 4; draw++) {
        if (!allowed.size) assert.throws(() => R.randFloat(min, max, places, seeded(draw + i)), RangeError);
        else assert(allowed.has(R.randFloat(min, max, places, seeded(draw + i))));
      }
    }
  }
});

test('property: unformatted floats remain finite across tiny and huge magnitudes', () => {
  const random = seeded(717);
  for (let i = 0; i < 10000; i++) {
    const a = 10 ** (Math.floor(random() * 633) - 324) * (random() < 0.5 ? -1 : 1);
    const b = 10 ** (Math.floor(random() * 633) - 324) * (random() < 0.5 ? -1 : 1);
    inRange(R.randFloat(a, b, null, random), Math.min(a, b), Math.max(a, b));
  }
});

test('property: token generation preserves requested code-point length and well-formedness', () => {
  for (let i = 0; i < 256; i++) {
    const value = R.randStr(i, ['', 'a😀', '😸', 'e\u0301'], seeded(i));
    assert.equal(Array.from(value).length, i);
    assert.equal(value.isWellFormed(), true);
  }
});

test('property: selection never leaves the population or selects a zero weight', () => {
  const random = seeded(258);
  for (let n = 1; n <= 50; n++) {
    const values = Array.from({ length: n }, (_, i) => ({ index: i }));
    const weights = Array.from({ length: n }, (_, i) => (i % 3 === 1 ? 0 : i + 1));
    for (let i = 0; i < 50; i++) {
      const index = R.randIndex(values, weights, random);
      assert(index >= 0 && index < n && weights[index] > 0);
      const value = R.randPick(values, weights, random);
      assert(values.includes(value) && weights[value.index] > 0);
    }
  }
});
