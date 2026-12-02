'use strict';

const { test } = require('node:test');
const vm = require('node:vm');
const { library: rand, assert, seeded, noRandom } = require('./helpers/helpers.js');

// Match positions with Object.is, not stringification or a Set of item values:
// NaN, both signs of zero, symbols and repeated object references are real items.
function assertPositions(result, values, count) {
  assert(Array.isArray(result));
  assert.equal(result.length, count);
  const used = new Set();
  for (let i = 0; i < count; i++) {
    assert(Object.prototype.hasOwnProperty.call(result, i), 'Copied outputs must be dense');
    const index = values.findIndex((value, position) => !used.has(position) && Object.is(value, result[i]));
    assert.notEqual(index, -1, 'Every result must consume a distinct input position');
    used.add(index);
  }
}

function specialValues() {
  const item = Object.freeze({ id: 'shared' });
  const symbol = Symbol('shared');
  return [NaN, NaN, -0, 0, undefined, undefined, null, false, 0n, symbol, symbol, item, item];
}

for (const [name, operation] of [
  ['randShuffle', (items, source) => rand.randShuffle(items, source)],
  ['randSample', (items, source) => rand.randSample(items, items.length, source)],
  ['randShuffleInPlace', (items, source) => rand.randShuffleInPlace(items, source)]
]) {
  test(`${name}: retains heterogeneous position multiplicity without coercion or cloning`, () => {
    for (let seed = 0; seed < 12; seed++) {
      const input = specialValues();
      const before = input.slice();
      const result = operation(input, seeded(seed));
      assertPositions(result, before, before.length);
      if (name === 'randShuffleInPlace') assert.equal(result, input);
      else {
        assert.notEqual(result, input);
        assert.deepEqual(input, before);
      }
    }
  });
}

test('sample: every count preserves available multiplicities and returns a fresh dense array', () => {
  const values = specialValues();
  const input = Object.freeze(values.slice());
  for (let count = 0; count <= values.length; count++) {
    for (let seed = 0; seed < 10; seed++) {
      const first = rand.randSample(input, count, seeded(seed));
      const second = rand.randSample(input, count, seeded(seed));
      assertPositions(first, values, count);
      assert.deepEqual(first, second);
      assert.notEqual(first, second);
    }
  }
  assert.deepEqual(input, values);
});

for (const [shape, make] of [
  ['sealed dense array', () => Object.seal([0, 1, 2, 3])],
  ['non-extensible dense array', () => Object.preventExtensions([0, 1, 2, 3])],
  ['array with read-only length', () => Object.defineProperty([0, 1, 2, 3], 'length', { writable: false })]
]) {
  test(`shuffleInPlace: accepts ${shape} when existing positions are writable`, () => {
    const input = make();
    const length = Object.getOwnPropertyDescriptor(input, 'length');
    assert.equal(rand.randShuffleInPlace(input, seeded(10)), input);
    assertPositions(input, [0, 1, 2, 3], 4);
    assert.deepEqual(Object.getOwnPropertyDescriptor(input, 'length'), length);
  });
}

test('shuffleInPlace: preserves a foreign array reference and its prototype', () => {
  const input = vm.runInNewContext('[0, 1, 2, 3]');
  const prototype = Object.getPrototypeOf(input);
  assert.equal(rand.randShuffleInPlace(input, seeded(10)), input);
  assert.equal(Object.getPrototypeOf(input), prototype);
  assertPositions(input, [0, 1, 2, 3], 4);
});

test('shuffleInPlace: indexes array subclasses without consulting iterators or constructors', () => {
  class Items extends Array {
    [Symbol.iterator]() {
      throw new Error('Array iterators are not used');
    }
  }
  const input = new Items(0, 1, 2, 3);
  Object.defineProperty(input, 'constructor', {
    get() {
      throw new Error('No new instance should be constructed');
    }
  });
  assert.equal(rand.randShuffleInPlace(input, seeded(10)), input);
  assert.equal(Object.getPrototypeOf(input), Items.prototype);
  assertPositions(input, [0, 1, 2, 3], 4);
});

test('shuffleInPlace: frozen empty and singleton arrays fail before an unused source runs', () => {
  for (const input of [Object.freeze([]), Object.freeze(['a'])]) {
    assert.throws(() => rand.randShuffleInPlace(input, noRandom), TypeError);
  }
});

for (const [shape, make] of [
  ['read-only position', () => Object.defineProperty(['a', 'b'], '0', { writable: false })],
  ['getter-only position', () => Object.defineProperty(['a', 'b'], '0', { get: () => 'a' })],
  [
    'write-rejecting proxy',
    () =>
      new Proxy(['a', 'b'], {
        set() {
          return false;
        }
      })
  ],
  [
    'non-extensible sparse array',
    () => {
      const input = new Array(2);
      input[1] = 'b';
      return Object.preventExtensions(input);
    }
  ]
]) {
  test(`shuffleInPlace: failed writes to a ${shape} throw instead of returning silent corruption`, () => {
    const input = make();
    assert.equal(Object.isFrozen(input), false, 'The fixture must reach an actual write attempt');
    assert.throws(() => rand.randShuffleInPlace(input, () => 0), TypeError);
    // No rollback or intact-permutation guarantee is asserted after a failed write.
    assert.equal(input.length, 2);
  });
}

test('shuffleInPlace: writable accessor positions remain supported', () => {
  const values = ['a', 'b'];
  const input = new Array(values.length);
  for (let i = 0; i < values.length; i++) {
    Object.defineProperty(input, i, {
      configurable: true,
      enumerable: true,
      get: () => values[i],
      set: (value) => {
        values[i] = value;
      }
    });
  }
  assert.equal(
    rand.randShuffleInPlace(input, () => 0),
    input
  );
  assert.deepEqual(values, ['b', 'a']);
});

for (const hook of ['get', 'set']) {
  test(`shuffleInPlace: propagates the original ${hook} exception and stops accessing entries`, () => {
    const failure = new Error(`${hook} failed`);
    let attempts = 0;
    const input = ['a', 'b'];
    Object.defineProperty(input, '0', {
      configurable: true,
      get() {
        if (hook === 'get') {
          attempts++;
          throw failure;
        }
        return 'a';
      },
      set() {
        attempts++;
        throw failure;
      }
    });
    assert.throws(
      () => rand.randShuffleInPlace(input, () => 0),
      (error) => error === failure
    );
    assert.equal(attempts, 1);
  });
}

test('shuffleInPlace: rejected proxy writes stop after previously successful writes', () => {
  const values = ['a', 'b', 'c', 'd'];
  let writes = 0;
  const input = new Proxy(values, {
    set(target, key, value) {
      if (++writes === 2) {
        return false;
      }
      return Reflect.set(target, key, value);
    }
  });
  assert.throws(() => rand.randShuffleInPlace(input, () => 0), TypeError);
  assert.equal(writes, 2, 'No subsequent writes or rollback attempts follow the failed write');
  assert.equal(values.length, 4);
});

for (const [name, operation] of [
  ['randShuffle', (items, source) => rand.randShuffle(items, source)],
  ['randSample', (items, source) => rand.randSample(items, 3, source)],
  ['randShuffleInPlace', (items, source) => rand.randShuffleInPlace(items, source)]
]) {
  test(`${name}: stops on a later source failure without writing after that failure`, () => {
    // Learn a valid public draw trace first; do not fix draw counts or swap order.
    const draws = [];
    const source = seeded(21);
    operation([0, 1, 2, 3, 4, 5], () => {
      const value = source();
      draws.push(value);
      return value;
    });
    assert(draws.length > 0);
    for (let position = 0; position < draws.length; position++) {
      const input = [0, 1, 2, 3, 4, 5];
      const failure = new Error('caller source failed');
      let calls = 0;
      let atFailure;
      assert.throws(
        () =>
          operation(input, () => {
            if (calls++ < position) {
              return draws[calls - 1];
            }
            atFailure = input.slice();
            throw failure;
          }),
        (error) => error === failure
      );
      assert.equal(calls, position + 1);
      assert.deepEqual(input, atFailure);
      if (name !== 'randShuffleInPlace') assert.deepEqual(input, [0, 1, 2, 3, 4, 5]);
    }
  });
}

for (const [name, operation] of [
  ['randShuffle', (items, source) => rand.randShuffle(items, source)],
  ['randSample', (items, source) => rand.randSample(items, 2, source)]
]) {
  test(`${name}: leaves caller property descriptors unchanged after success or source failure`, () => {
    const input = [0, 1, 2, 3];
    const marker = Symbol('metadata');
    Object.defineProperty(input, marker, { value: { keep: true } });
    Object.defineProperty(input, 'label', { value: 'untouched', enumerable: true });
    const descriptors = Object.getOwnPropertyDescriptors(input);
    const guarded = new Proxy(input, {
      set: noRandom,
      deleteProperty: noRandom,
      defineProperty: noRandom
    });
    const result = operation(guarded, seeded(3));
    assertPositions(result, [0, 1, 2, 3], name === 'randSample' ? 2 : 4);
    assert.equal(Object.getOwnPropertySymbols(result).length, 0);
    assert.equal(Object.hasOwn(result, 'label'), false);
    const failure = new Error('source');
    assert.throws(
      () =>
        operation(guarded, () => {
          throw failure;
        }),
      (error) => error === failure
    );
    assert.deepEqual(Object.getOwnPropertyDescriptors(input), descriptors);
  });

  test(`${name}: materialises generators before sampling and propagates traversal errors`, () => {
    const failure = new Error('iterator failure');
    let finished = false;
    function* failing() {
      try {
        yield 'a';
        yield 'b';
        throw failure;
      } finally {
        finished = true;
      }
    }
    assert.throws(
      () => operation(failing(), noRandom),
      (error) => error === failure
    );
    assert.equal(finished, true);
    finished = false;
    function* valid() {
      try {
        yield 'a';
        yield 'b';
        yield 'c';
      } finally {
        finished = true;
      }
    }
    const result = operation(valid(), () => {
      assert.equal(finished, true);
      return 0;
    });
    assertPositions(result, ['a', 'b', 'c'], name === 'randSample' ? 2 : 3);
  });
}

test('sample: excessive counts on arrays fail before indexed values or the source are read', () => {
  const input = new Proxy(['a', 'b'], {
    get(target, key) {
      if (key === 'length') {
        return target.length;
      }
      throw new Error('A rejected sample must not inspect indexed entries');
    }
  });
  assert.throws(() => rand.randSample(input, 3, noRandom), RangeError);
});

test('sample: excessive counts still exhaust finite iterables before size rejection', () => {
  let finished = false;
  function* values() {
    try {
      yield 'a';
      yield 'b';
    } finally {
      finished = true;
    }
  }
  const input = values();
  assert.throws(() => rand.randSample(input, 3, noRandom), RangeError);
  assert.equal(finished, true);
  assert.deepEqual(input.next(), { value: undefined, done: true });
});

test('sample: either sign of zero returns fresh empty arrays without touching a revoked collection', () => {
  const { proxy, revoke } = Proxy.revocable(['a'], {});
  revoke();
  const positive = rand.randSample(proxy, 0, noRandom);
  const negative = rand.randSample(proxy, -0, noRandom);
  assert.deepEqual(positive, []);
  assert.deepEqual(negative, []);
  assert.notEqual(positive, negative);
});
