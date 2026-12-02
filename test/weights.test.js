'use strict';

const { test } = require('node:test');
const vm = require('node:vm');
const { library: R, assert, noRandom, nearOne, label } = require('./helpers/helpers.js');

for (const name of ['randIndex', 'randPick']) {
  const result = (index) => (name === 'randIndex' ? index : ['a', 'b', 'c'][index]);
  for (const [weights, unit, expected] of [
    [[1, 1, 0], 0, 0],
    [[1, 1, 0], 0.5, 1],
    [[0, 0, 1], 0, 2],
    [[1, 0, 1], 0.5, 2],
    [[1, 1, 0], nearOne, 1],
    [[Infinity, 1, Infinity], 0, 0],
    [[Infinity, 1, Infinity], 0.5, 2],
    [[Number.MAX_VALUE, Infinity, 0], 0, 1],
    [[Number.MIN_VALUE, Number.MIN_VALUE, 0], 0.75, 1],
    [[Number.MAX_VALUE, Number.MAX_VALUE, 0], 0.75, 1]
  ]) {
    test(`${name}: weights ${weights} at draw ${unit} select ${expected}`, () => {
      assert.equal(
        R[name](['a', 'b', 'c'], weights, () => unit),
        result(expected)
      );
    });
  }
  for (const value of [-1, -Infinity, NaN, 0, '1', true, null, undefined, 1n, Symbol('weight'), {}, [], new Date(0)]) {
    test(`${name}: excluded weight ${label(value)} cannot be selected`, () => {
      assert.equal(
        R[name](['a', 'b', 'c'], [value, 1, 0], () => 0),
        result(1)
      );
    });
  }
  test(`${name}: boxed numeric weights are supported across realms`, () => {
    const weights = vm.runInNewContext('[new Number(0), new Number(1), new Number(0)]');
    assert.equal(
      R[name](['a', 'b', 'c'], weights, () => 0),
      result(1)
    );
  });

  test(`${name}: all excluded weights give a sentinel without a random draw`, () => {
    assert.equal(R[name](['a', 'b', 'c'], [0, NaN, -1], noRandom), name === 'randIndex' ? -1 : undefined);
  });
  for (const [items, weights] of [
    [[], [1]],
    [['a'], []],
    [['a'], [1, 2]],
    [['a', 'b'], [1]]
  ]) {
    test(`${name}: rejects ${weights.length} weights for ${items.length} items`, () =>
      assert.throws(() => R[name](items, weights), RangeError));
  }
  for (const value of [0, 'weights', true, new Set([1]), new Map(), new Uint8Array([1]), function () {}, new Date(0)]) {
    test(`${name}: rejects unsupported ratio container ${label(value)}`, () =>
      assert.throws(() => R[name](['a'], value), TypeError));
  }
  for (const collection of [
    ['a'],
    'a',
    new Set(['a']),
    { 0: 'a', length: 1 },
    {
      a: 'a',
      *[Symbol.iterator]() {
        yield 'a';
      }
    }
  ]) {
    test(`${name}: named weights require an ordinary non-array-like, non-iterable record`, () =>
      assert.throws(() => R[name](collection, { a: 1 }), TypeError));
  }
  test(`${name}: named weights accept missing keys as zero`, () => {
    assert.equal(
      R[name]({ a: 'a', b: 'b', c: 'c' }, { b: 1 }, () => 0),
      result(1)
    );
  });

  test(`${name}: extra own enumerable weight keys are rejected`, () => {
    assert.throws(() => R[name]({ a: 'a' }, { a: 1, typo: 1 }), RangeError);
    assert.throws(() => R[name]({}, { typo: 0 }), RangeError);
  });

  test(`${name}: empty named weight sets give a sentinel`, () => {
    assert.equal(R[name]({ a: 'a' }, {}, noRandom), name === 'randIndex' ? -1 : undefined);
  });

  test(`${name}: foreign-realm and null-prototype named weights work`, () => {
    for (const ratios of [Object.assign(Object.create(null), { b: 1 }), vm.runInNewContext('({b: 1})')]) {
      assert.equal(
        R[name]({ a: 'a', b: 'b', c: 'c' }, ratios, () => 0),
        result(1)
      );
    }
  });
}
test('weights: special own record keys never leak Object.prototype weights', () => {
  const values = Object.assign(Object.create(null), { constructor: 'a', toString: 'b' });
  Object.defineProperty(values, '__proto__', { enumerable: true, value: 'c' });
  const ratios = Object.create(null);
  ratios.__proto__ = 1;
  assert.equal(
    R.randPick(values, ratios, () => 0),
    'c'
  );
  assert.equal(R.randPick(values, {}, noRandom), undefined);
});

test('weights: only own named properties supply a weight', (t) => {
  t.mock.method(Object.prototype, 'toString', () => 'unused');
  assert.equal(
    R.randPick({ toString: 'a', b: 'b' }, { b: 1 }, () => 0),
    'b'
  );
});

test('weights: a non-enumerable own weight may correspond to an enumerable item key', () => {
  const ratios = {};
  Object.defineProperty(ratios, 'a', { value: 1 });
  assert.equal(
    R.randPick({ a: 'a' }, ratios, () => 0),
    'a'
  );
});

test('weights: non-enumerable extra names and symbols are ignored', () => {
  const ratios = { a: 1, [Symbol('extra')]: 1 };
  Object.defineProperty(ratios, 'extra', { value: 1 });
  assert.equal(
    R.randPick({ a: 'a' }, ratios, () => 0),
    'a'
  );
});

test('weights: each accessor weight is read once, before drawing', () => {
  let reads = 0;
  const weights = [0, 1];
  Object.defineProperty(weights, 1, {
    get() {
      if (++reads > 1) throw new Error('Weight read twice');
      return 1;
    }
  });
  assert.equal(
    R.randPick(['a', 'b'], weights, () => {
      assert.equal(reads, 1);
      return 0;
    }),
    'b'
  );
});

test('weights: a source cannot change already-snapshotted weights', () => {
  const weights = [1, 0];
  assert.equal(
    R.randPick(['a', 'b'], weights, () => {
      weights[0] = 0;
      weights[1] = 1;
      return 0.75;
    }),
    'a'
  );
});

test('weights: arbitrary object conversion hooks are not executed', () => {
  const value = {
    valueOf() {
      throw new Error('Do not coerce arbitrary weights');
    }
  };
  assert.equal(
    R.randPick(['a', 'b'], [value, 1], () => 0),
    'b'
  );
});

test('weights: throwing weight accessors propagate their error', () => {
  const error = new Error('weight failed');
  const weights = [1];
  Object.defineProperty(weights, 0, {
    get() {
      throw error;
    }
  });
  assert.throws(
    () => R.randPick(['a'], weights),
    (value) => value === error
  );
});

test('weights: large arrays avoid function argument limits', () => {
  const count = 200000;
  const items = new Array(count),
    weights = new Array(count).fill(1);
  assert.equal(
    R.randIndex(items, weights, () => 0.5),
    count / 2
  );
});

test('weights: deterministic bucket sizes correspond to the requested ratios', () => {
  const counts = [0, 0, 0];
  for (let i = 0; i < 6000; i++) counts[R.randIndex(['a', 'b', 'c'], [1, 2, 3], () => (i + 0.5) / 6000)]++;
  assert.deepEqual(counts, [1000, 2000, 3000]);
});

test('weights: rounding a draw to the total never selects a zero-weight tail', () => {
  assert.equal(
    R.randIndex(['a', 'b', 'c'], [1, 2 ** -53, 0], () => nearOne),
    0
  );
});

test('weights: invalid containers are rejected for ordinary records as well as sequences', () => {
  for (const ratios of [42, 'bad', true, Symbol('weights'), new Date(0)]) {
    assert.throws(() => R.randPick({ a: 'a' }, ratios), TypeError);
    assert.throws(() => R.randIndex({ a: 'a' }, ratios), TypeError);
  }
});
