'use strict';

const { test } = require('node:test');
const vm = require('node:vm');
const { library: R, assert, noRandom, nearOne } = require('./helpers/helpers.js');

// The items are their own positions, so the same public expectations apply to
// index selection, value selection and a reusable picker. No private imports.
const consumers = [
  ['randIndex', (items, weights, source) => () => R.randIndex(items, weights, source)],
  ['randPick', (items, weights, source) => () => R.randPick(items, weights, source)],
  ['createPicker', (items, weights, source) => R.createPicker(items, weights, source)]
];

for (const [name, makeSelector] of consumers) {
  test(`weighted contracts: ${name} distinguishes null-prototype callables from named weight records`, () => {
    const items = { a: 0, b: 1 };
    const callable = Object.setPrototypeOf(function () {
      throw new Error('A weight container must not be called');
    }, null);
    callable.b = 1;
    let draws = 0;
    const source = () => {
      draws++;
      return 0;
    };
    assert.throws(() => makeSelector(items, callable, source)(), TypeError);
    assert.equal(draws, 0);

    for (const weights of [{ b: 1 }, Object.assign(Object.create(null), { b: 1 })]) {
      assert.equal(makeSelector(items, weights, source)(), 1);
    }
  });

  test(`weighted contracts: ${name} preserves dyadic masses across finite scales`, () => {
    // Small integer ratios give an independent exact probability specification.
    // Midpoints avoid specifying a particular floating-point rounding at edges.
    // Power-of-two scaling spans the smallest subnormal through large normals.
    for (let a = 0; a <= 4; a++) {
      for (let b = 0; b <= 4; b++) {
        for (let c = 0; c <= 4; c++) {
          const ratios = [a, b, c];
          const total = a + b + c;
          if (![1, 2, 4, 8].includes(total)) continue;
          for (const exponent of [-1074, -1022, -1, 0, 512, 1020]) {
            const weights = ratios.map((value) => value * 2 ** exponent);
            let unit = 0;
            const select = makeSelector([0, 1, 2], weights, () => unit);
            const counts = [0, 0, 0];
            for (let position = 0; position < 32; position++) {
              unit = (position + 0.5) / 32;
              const index = select();
              assert([0, 1, 2].includes(index), 'Selected an existing item');
              counts[index]++;
            }
            assert.deepEqual(
              counts,
              ratios.map((weight) => (32 * weight) / total)
            );
          }
        }
      }
    }
  });

  test(`weighted contracts: ${name} aligns named weights independently of their insertion order`, () => {
    const items = Object.assign(Object.create(null), { z: 2, 10: 1, 2: 0 });
    const weights = Object.create(null);
    weights.z = 1;
    weights[10] = 2;
    Object.defineProperty(weights, '2', { value: 1 });
    Object.defineProperty(weights, 'unused', { get: noRandom });
    weights[Symbol('ignored')] = 100;
    let unit = 0;
    const select = makeSelector(items, weights, () => unit);
    for (const [draw, expected] of [
      [0, 0],
      [0.25, 1],
      [0.5, 1],
      [0.75, 2],
      [nearOne, 2]
    ]) {
      unit = draw;
      assert.equal(select(), expected);
    }
    assert.deepEqual(Object.keys(items), ['2', '10', 'z']);
  });

  test(`weighted contracts: ${name} uses genuine boxed values without conversion hooks`, () => {
    const makers = [
      () => new Number(1),
      () => new (class Weight extends Number {})(1),
      () => Object.setPrototypeOf(new Number(1), null),
      () => vm.runInNewContext('new Number(1)')
    ];
    for (const make of makers) {
      const boxed = make();
      for (const key of ['valueOf', 'toString', Symbol.toPrimitive, Symbol.toStringTag]) {
        Object.defineProperty(boxed, key, { get: noRandom });
      }
      const select = makeSelector([0, 1], [0, boxed], () => 0);
      assert.equal(select(), 1);
    }
  });

  test(`weighted contracts: ${name} never inspects arbitrary weight conversion hooks`, () => {
    let inspections = 0;
    const unexpected = () => {
      inspections++;
      return () => 100;
    };
    const arbitrary = Object.defineProperties(
      {},
      {
        valueOf: { get: unexpected },
        toString: { get: unexpected },
        [Symbol.toPrimitive]: { get: unexpected },
        [Symbol.toStringTag]: { get: unexpected }
      }
    );
    const fakeNumber = Object.create(Number.prototype);
    Object.defineProperty(fakeNumber, 'valueOf', { get: unexpected });
    const wrappedNumber = new Proxy(new Number(100), { get: unexpected });
    for (const excluded of [arbitrary, fakeNumber, wrappedNumber]) {
      assert.equal(makeSelector([0, 1], [excluded, 1], () => 0)(), 1);
    }
    assert.equal(inspections, 0);
  });

  test(`weighted contracts: ${name} gives equal mass only to positive infinite weights`, () => {
    const weights = [Number.MAX_VALUE, new Number(Infinity), 0, Infinity, new Number(-Infinity), Infinity];
    let unit = 0;
    const select = makeSelector([0, 1, 2, 3, 4, 5], weights, () => unit);
    const counts = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 96; i++) {
      unit = (i + 0.5) / 96;
      const value = select();
      assert([1, 3, 5].includes(value));
      counts[value]++;
    }
    assert.deepEqual(counts, [0, 32, 0, 32, 0, 32]);
  });

  test(`weighted contracts: ${name} excludes zero weights despite extreme relative magnitudes`, () => {
    // Underflow/cumulative loss is allowed, not required. Do not prescribe the
    // treatment of a tiny positive edge bucket; a zero bucket is never eligible.
    for (const [weights, eligible] of [
      [
        [Number.MIN_VALUE, Number.MAX_VALUE, 0],
        [0, 1]
      ],
      [
        [0, 1, 2 ** -54],
        [1, 2]
      ]
    ]) {
      let unit = 0;
      const select = makeSelector([0, 1, 2], weights, () => unit);
      for (const draw of [0.25, 0.5, 0.75]) {
        unit = draw;
        assert.equal(select(), 1);
      }
      for (const draw of [0, nearOne]) {
        unit = draw;
        assert(eligible.includes(select()));
      }
    }
  });

  test(`weighted contracts: ${name} rejects extra named keys without reading their getters`, () => {
    const weights = { a: 1 };
    Object.defineProperty(weights, 'typo', { enumerable: true, get: noRandom });
    assert.throws(() => makeSelector({ a: 0 }, weights, noRandom)(), RangeError);
  });
}

for (const [kind, makeWeights] of [
  ['unweighted', () => undefined],
  ['positional', () => [1, 1]],
  ['named', () => ({ a: 1, b: 1 })]
]) {
  test(`picker lifecycle: ${kind} containers can be revoked after construction`, () => {
    let reads = 0;
    const items = kind === 'named' ? { a: 0, b: 1 } : [0, 1];
    const itemProxy = Proxy.revocable(items, {
      get(target, key) {
        reads++;
        return Reflect.get(target, key);
      }
    });
    const weights = makeWeights();
    const weightProxy =
      weights === undefined
        ? null
        : Proxy.revocable(weights, {
            get(target, key) {
              reads++;
              return Reflect.get(target, key);
            }
          });
    let unit = 0;
    const pick = R.createPicker(itemProxy.proxy, weightProxy ? weightProxy.proxy : undefined, () => unit);
    const constructionReads = reads;
    assert(constructionReads > 0);
    itemProxy.revoke();
    if (weightProxy) weightProxy.revoke();
    for (const [draw, expected] of [
      [0, 0],
      [0.75, 1],
      [0, 0],
      [0.75, 1]
    ]) {
      unit = draw;
      assert.equal(pick(), expected);
    }
    assert.equal(reads, constructionReads, 'Draws must not consult original containers');
  });
}

for (const weighted of [false, true]) {
  test(`picker lifecycle: ${weighted ? 'weighted' : 'unweighted'} source capture survives default-source changes`, () => {
    const original = Math.random;
    let firstCalls = 0;
    let secondCalls = 0;
    try {
      Math.random = () => {
        firstCalls++;
        return 0;
      };
      const first = R.createPicker(['a', 'b'], weighted ? [1, 1] : undefined);
      Math.random = () => {
        secondCalls++;
        return 0.75;
      };
      const second = R.createPicker(['a', 'b'], weighted ? [1, 1] : undefined);
      assert.equal(firstCalls + secondCalls, 0);
      assert.equal(first(), 'a');
      assert.equal(second(), 'b');
      assert.equal(first(), 'a');
      assert.equal(R.randPick(['a', 'b'], weighted ? [1, 1] : undefined), 'b');
      assert(firstCalls > 0 && secondCalls > 0);
    } finally {
      Math.random = original;
    }
  });

  test(`picker lifecycle: ${weighted ? 'weighted' : 'unweighted'} draw failures do not poison reuse`, () => {
    let result = 0;
    const thrown = new Error('caller source failure');
    const source = () => {
      if (result === thrown) throw thrown;
      return result;
    };
    const pick = R.createPicker(['a', 'b'], weighted ? [1, 1] : undefined, source);
    assert.equal(pick(), 'a');
    for (const [invalid, errorType] of [
      ['0.5', TypeError],
      [NaN, RangeError],
      [1, RangeError]
    ]) {
      result = invalid;
      assert.throws(pick, errorType);
      result = 0.75;
      assert.equal(pick(), 'b');
    }
    result = thrown;
    assert.throws(pick, (error) => error === thrown);
    result = 0;
    assert.equal(pick(), 'a');
  });
}

for (const kind of ['array', 'record']) {
  test(`picker lifecycle: ${kind} weight accessors run once at setup and never during draws`, () => {
    let reads = 0;
    let draws = 0;
    const weights = kind === 'array' ? [0, 0] : {};
    Object.defineProperty(weights, kind === 'array' ? '1' : 'b', {
      enumerable: true,
      configurable: true,
      get() {
        reads++;
        return new Number(1);
      }
    });
    const pick = R.createPicker(kind === 'array' ? ['a', 'b'] : { a: 'a', b: 'b' }, weights, () => {
      draws++;
      assert.equal(reads, 1);
      return 0;
    });
    assert.equal(reads, 1);
    assert.equal(draws, 0);
    Object.defineProperty(weights, kind === 'array' ? '1' : 'b', { get: noRandom });
    assert.equal(pick(), 'b');
    assert.equal(pick(), 'b');
    assert.equal(reads, 1);
    assert(draws > 0);
  });
}

test('picker lifecycle: failed construction does not invalidate a previously created picker', () => {
  const pick = R.createPicker(['stable'], [1], () => 0);
  for (const [items, weights, errorType] of [
    [['a'], [1, 2], RangeError],
    [{ a: 'a' }, { extra: 1 }, RangeError],
    [['a'], { a: 1 }, TypeError],
    [['a'], new Set([1]), TypeError]
  ]) {
    assert.throws(() => R.createPicker(items, weights, noRandom), errorType);
    assert.equal(pick(), 'stable');
  }
  const failure = new Error('weight getter failed');
  const weights = [1];
  Object.defineProperty(weights, '0', {
    get() {
      throw failure;
    }
  });
  assert.throws(
    () => R.createPicker(['a'], weights, noRandom),
    (error) => error === failure
  );
  assert.equal(pick(), 'stable');
});

test('picker lifecycle: independent source-bound pickers keep their snapshots when interleaved', () => {
  const leftItem = { name: 'left' };
  const rightItem = { name: 'right' };
  const items = [leftItem, rightItem];
  const weights = [1, 1];
  const left = R.createRandom(() => 0).createPicker(items, weights);
  const right = R.createRandom(() => 0.75).createPicker(items, weights);
  items.length = 0;
  weights.length = 0;
  assert.equal(left(), leftItem);
  assert.equal(right(), rightItem);
  rightItem.name = 'updated';
  assert.equal(left(), leftItem);
  assert.equal(right(), rightItem);
  assert.equal(right().name, 'updated');
});

test('picker lifecycle: reentrant source calls cannot overwrite the outer weighted search', () => {
  let nested = false;
  let nestedResult;
  const pick = R.createPicker(['a', 'b'], [1, 1], () => {
    if (nested) {
      return 0.75;
    }
    nested = true;
    try {
      nestedResult = pick();
    } finally {
      nested = false;
    }
    return 0;
  });
  assert.equal(pick(), 'a');
  assert.equal(nestedResult, 'b');
  assert.equal(pick(), 'a');
});
