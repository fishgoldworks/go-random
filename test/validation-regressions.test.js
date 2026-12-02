'use strict';

const { test } = require('node:test');
const vm = require('node:vm');
const { library: R, assert, noRandom, seeded, nearOne, MAX, inRange } = require('./helpers/helpers.js');

// These tests exercise public values and side effects, never internal helpers.
for (const endpoint of ['min', 'max']) {
  for (const conversion of ['primitive', 'valueOf', 'toString']) {
    test(`date validation: ${endpoint} ${conversion} is not called again to format an error`, () => {
      let reads = 0;
      const invalid = {};
      const convert = () => {
        if (++reads > 1) throw new Error('Unexpected diagnostic conversion');
        return conversion === 'toString' ? 'not a date' : NaN;
      };
      if (conversion === 'primitive') invalid[Symbol.toPrimitive] = convert;
      else if (conversion === 'valueOf') invalid.valueOf = convert;
      else {
        invalid.valueOf = () => invalid;
        invalid.toString = convert;
      }
      assert.throws(
        () => (endpoint === 'min' ? R.randDate(invalid, 0, noRandom) : R.randDate(0, invalid, noRandom)),
        TypeError
      );
      assert.equal(reads, 1);
    });
  }
  test(`date validation: ${endpoint} original conversion error propagates unchanged`, () => {
    const original = new Error('The input could not be converted');
    let reads = 0;
    const input = {
      [Symbol.toPrimitive]() {
        reads++;
        throw original;
      }
    };
    assert.throws(
      () => (endpoint === 'min' ? R.randDate(input, 0, noRandom) : R.randDate(0, input, noRandom)),
      (error) => error === original
    );
    assert.equal(reads, 1);
  });
}
test('date validation: the source-bound method uses the same safe diagnostic', () => {
  let reads = 0;
  const invalid = {
    [Symbol.toPrimitive]() {
      reads++;
      return NaN;
    }
  };
  assert.throws(() => R.createRandom(noRandom).randDate(invalid), TypeError);
  assert.equal(reads, 1);
});

const stringCollections = [
  ['primitive', (value) => value],
  ['boxed', (value) => new String(value)],
  ['foreign boxed', (value) => vm.runInNewContext(`new String(${JSON.stringify(value)})`)],
  ['String subclass', (value) => new (class Text extends String {})(value)],
  ['null-prototype boxed', (value) => Object.setPrototypeOf(new String(value), null)]
];
const operations = [
  ['randIndex', (value) => R.randIndex(value, undefined, () => 0)],
  ['randPick', (value) => R.randPick(value, undefined, () => 0)],
  ['randShuffle', (value) => R.randShuffle(value, () => 0)],
  ['randSample', (value) => R.randSample(value, 1, () => 0)],
  ['createPicker', (value) => R.createPicker(value, undefined, () => 0)()],
  ['bound randIndex', (value) => R.createRandom(() => 0).randIndex(value)],
  ['bound randPick', (value) => R.createRandom(() => 0).randPick(value)],
  ['bound randShuffle', (value) => R.createRandom(() => 0).randShuffle(value)],
  ['bound randSample', (value) => R.createRandom(() => 0).randSample(value, 1)],
  ['bound createPicker', (value) => R.createRandom(() => 0).createPicker(value)()]
];
for (const [shape, make] of stringCollections) {
  for (const invalid of ['\uD800', '\uDC00', 'a\uDBFFb', 'a\uDFFFb', '\uD800\uD800']) {
    for (const [operation, call] of operations) {
      test(`string collections: ${operation} rejects ${shape} malformed ${JSON.stringify(invalid)}`, () => {
        assert.throws(() => call(make(invalid)), TypeError);
      });
    }
  }
  test(`string collections: ${shape} keeps Unicode symbols intact`, () => {
    const value = make('😀a');
    assert.equal(
      R.randPick(value, [1, 0], () => 0),
      '😀'
    );
    assert.equal(
      R.randIndex(value, [0, 1], () => 0),
      1
    );
    assert.deepEqual(R.randShuffle(value, () => 0).sort(), ['a', '😀']);
    assert.deepEqual(R.randSample(value, 2, () => 0).sort(), ['a', '😀']);
    assert.equal(R.createPicker(value, [0, 1], () => 0)(), 'a');
  });

  test(`string collections: ${shape} empty values use the existing sentinels`, () => {
    assert.equal(R.randPick(make(''), undefined, noRandom), undefined);
    assert.equal(R.randIndex(make(''), undefined, noRandom), -1);
    assert.deepEqual(R.randShuffle(make(''), noRandom), []);
    assert.deepEqual(R.randSample(make('\uD800'), 0, noRandom), []);
    assert.equal(R.createPicker(make(''), undefined, noRandom)(), undefined);
  });

  test(`string collections: ${shape} rejects named weights`, () => {
    assert.throws(() => R.randPick(make('a'), { 0: 1 }, noRandom), TypeError);
    assert.throws(() => R.randIndex(make('a'), { 0: 1 }, noRandom), TypeError);
    assert.throws(() => R.createPicker(make('a'), { 0: 1 }, noRandom), TypeError);
  });
}

test('string collections: genuine wrappers ignore conversion, tag and iterator overrides', () => {
  const text = new String('😀');
  for (const key of ['valueOf', 'toString', Symbol.toPrimitive, Symbol.toStringTag, Symbol.iterator]) {
    Object.defineProperty(text, key, {
      get() {
        throw new Error('Unexpected override read');
      }
    });
  }
  assert.equal(R.randPick(text, undefined, noRandom), '😀');
  assert.deepEqual(R.randShuffle(text, noRandom), ['😀']);
  assert.equal(R.createPicker(text, undefined, noRandom)(), '😀');
});

test('string collections: String-looking records are not coerced', () => {
  const record = { first: 'ok' };
  Object.defineProperties(record, {
    valueOf: {
      value() {
        throw new Error('Unexpected coercion');
      }
    },
    toString: {
      value() {
        throw new Error('Unexpected coercion');
      }
    },
    [Symbol.toStringTag]: {
      get() {
        throw new Error('Unexpected tag read');
      }
    }
  });
  assert.equal(R.randPick(record, undefined, noRandom), 'ok');
});

test('string collections: arbitrary entry values are not Unicode-validated or unboxed', () => {
  const malformed = '\uD800',
    boxed = new String(malformed);
  assert.equal(R.randPick([malformed], undefined, noRandom), malformed);
  assert.equal(R.randPick(new Set([boxed]), undefined, noRandom), boxed);
  assert.equal(R.createPicker([boxed], undefined, noRandom)(), boxed);
});

for (const bounds of [
  [-MAX, MAX],
  [-MAX, 2 ** 40],
  [-(2 ** 40), MAX]
]) {
  test(`wide integer mapping: low bits vary in every populated sign for ${bounds}`, () => {
    const random = seeded(734);
    const observed = { positive: new Set(), negative: new Set() };
    for (let i = 0; i < 8192; i++) {
      const value = R.randInt(...bounds, random);
      inRange(value, ...bounds, true);
      observed[value < 0 ? 'negative' : 'positive'].add(Math.abs(value) % 256);
    }
    // Only demand coverage for sign regions making up a material part of
    // the requested interval. This is repeatable, not unseeded statistics.
    for (const [name, range] of [
      ['negative', -bounds[0]],
      ['positive', bounds[1]]
    ]) {
      if (range >= (bounds[1] - bounds[0]) / 4) {
        assert(observed[name].size > 128, `${name} outputs lost low-bit diversity`);
        assert([...observed[name]].some((value) => value % 2 === 0));
        assert([...observed[name]].some((value) => value % 2 !== 0));
      }
    }
  });
}
test('wide integer mapping: small source probes reach both signed endpoints and their neighbours', () => {
  // Probe the public sampler with a small corpus, not a duplicate of its
  // sign/bit assembly. Exact sequence/draw counts are not asserted.
  const draws = [
    0,
    Number.EPSILON,
    1 / 2 ** 27,
    0.5 - 1 / 2 ** 27,
    0.5,
    0.5 + 1 / 2 ** 27,
    1 - 3 / 2 ** 27,
    1 - 2 / 2 ** 27,
    1 - 1 / 2 ** 27,
    nearOne
  ];
  const seen = new Set();
  for (const a of draws)
    for (const b of draws) {
      let index = 0;
      const source = () => (index++ % 2 ? b : a);
      try {
        seen.add(R.randInt(-MAX, MAX, source));
      } catch (error) {
        assert(error instanceof RangeError);
      }
    }
  for (const endpoint of [-MAX, -MAX + 1, -1, 0, 1, MAX - 1, MAX]) {
    assert(seen.has(endpoint), `Missing reachable signed boundary ${endpoint}`);
  }
});
for (const [min, max] of [
  [-Number.MAX_VALUE, Number.MAX_VALUE],
  [-Number.MAX_VALUE, Number.MAX_VALUE / 2],
  [-Number.MAX_VALUE / 2, Number.MAX_VALUE]
]) {
  test(`extreme floats: quarter and midpoint draws remain near their convex positions ${min}..${max}`, () => {
    let previous = -Infinity;
    for (const unit of [0, 0.25, 0.5, 0.75, nearOne]) {
      const value = R.randFloat(min, max, undefined, () => unit);
      inRange(value, min, max);
      // Compare in a normalised, finite interval; no overflowing span
      // or copy of the production interpolation calculation is needed.
      const position =
        (value / Number.MAX_VALUE - min / Number.MAX_VALUE) / (max / Number.MAX_VALUE - min / Number.MAX_VALUE);
      assert(Math.abs(position - unit) < 1e-14);
      assert(value >= previous);
      previous = value;
    }
  });
}
for (const precision of [0, 1, 2, 22, 23, 50, 100]) {
  test(`decimal grid: supports both safe scaled endpoints at precision ${precision}`, () => {
    const max = Number(`${precision === 23 ? MAX - 1 : MAX}e-${precision}`),
      min = -max;
    assert.equal(
      R.randFloat(max, max, precision, () => 0),
      max
    );
    assert.equal(
      R.randFloat(min, min, precision, () => 0),
      min
    );
  });
}

test('string collections: an immutable array-like length does not establish a string brand', () => {
  const values = Object.freeze({ 0: 'ok', length: 1 });
  assert.equal(R.randPick(values, undefined, noRandom), 'ok');
  assert.deepEqual(R.randShuffle(values, noRandom), ['ok']);
  assert.equal(R.createPicker(values, undefined, noRandom)(), 'ok');
});

test('string collections: a non-configurable length getter does not outrank iteration', () => {
  const values = {
    *[Symbol.iterator]() {
      yield 'ok';
    }
  };
  Object.defineProperty(values, 'length', {
    get() {
      throw new Error('Length must not be read');
    }
  });
  assert.equal(R.randPick(values, undefined, noRandom), 'ok');
});
