'use strict';
const { test } = require('node:test');
const vm = require('node:vm');
const { library: R, assert, seeded, sequence, nearOne, noRandom } = require('./helpers/helpers.js');

for (const name of ['createPicker', 'randShuffle', 'randShuffleInPlace', 'randSample', 'randChance', 'createRandom']) {
  test(`${name}: public function exists`, () => assert.equal(typeof R[name], 'function'));
}
for (const p of [0, -0, 1])
  test(`chance: deterministic endpoint ${p}`, () => assert.equal(R.randChance(p, noRandom), p === 1));
for (const p of [0.1, 0.5, 0.9]) {
  test(`chance: draw below probability ${p} succeeds`, () =>
    assert.equal(
      R.randChance(p, () => 0),
      true
    ));

  test(`chance: draw at probability ${p} fails`, () =>
    assert.equal(
      R.randChance(p, () => p),
      false
    ));

  test(`chance: high draw at probability ${p} fails`, () =>
    assert.equal(
      R.randChance(p, () => nearOne),
      false
    ));
}
for (const p of [undefined, null, '0.5', true, {}, new Number(0.5), 1n, Symbol('p')]) {
  test(`chance: rejects non-number ${String(p)}`, () => assert.throws(() => R.randChance(p), TypeError));
}
for (const p of [NaN, Infinity, -Infinity, -0.1, 1.01]) {
  test(`chance: rejects out-of-domain ${p}`, () => assert.throws(() => R.randChance(p), RangeError));
}

const collectionCases = [
  ['array', () => [1, 2, 3], [1, 2, 3]],
  ['frozen array', () => Object.freeze([1, 2, 3]), [1, 2, 3]],
  ['foreign array', () => vm.runInNewContext('[1,2,3]'), [1, 2, 3]],
  ['set', () => new Set([1, 2, 3]), [1, 2, 3]],
  ['typed array', () => new Uint8Array([1, 2, 3]), [1, 2, 3]],
  [
    'generator',
    () =>
      (function* () {
        yield 1;
        yield 2;
        yield 3;
      })(),
    [1, 2, 3]
  ],
  ['record', () => ({ a: 1, b: 2, c: 3 }), [1, 2, 3]],
  ['null record', () => Object.assign(Object.create(null), { a: 1, b: 2, c: 3 }), [1, 2, 3]],
  ['array-like', () => ({ 0: 1, 1: 2, 2: 3, length: 3 }), [1, 2, 3]],
  ['unicode string', () => 'a😀b', ['a', '😀', 'b']]
];
for (const [name, make, expected] of collectionCases) {
  for (const operation of ['randShuffle', 'randSample']) {
    test(`${operation}: supports ${name}`, () => {
      const input = make();
      const out = operation === 'randShuffle' ? R[operation](input, seeded(12)) : R[operation](input, 3, seeded(12));
      assert(Array.isArray(out));
      assert.deepEqual([...out].sort(), [...expected].sort());
      if (Array.isArray(input)) {
        assert.notEqual(out, input);
        assert.deepEqual([...input], expected);
      }
    });
  }
  test(`picker: supports ${name}`, () => {
    const pick = R.createPicker(make(), [0, 0, 1], () => 0);
    assert.equal(pick(), expected[2]);
    assert.equal(pick(), expected[2]);
  });
}
for (const input of [null, undefined, false, 23, [], new Set(), {}, '']) {
  test(`shuffle: empty ${String(input)}`, () => assert.deepEqual(R.randShuffle(input, noRandom), []));

  test(`sample: empty ${String(input)}`, () => assert.deepEqual(R.randSample(input, 0, noRandom), []));

  test(`picker: empty ${String(input)}`, () => assert.equal(R.createPicker(input, undefined, noRandom)(), undefined));
}
for (const operation of ['randShuffle', 'randSample']) {
  test(`${operation}: handles duplicate values as different entries`, () => {
    const result =
      operation === 'randShuffle'
        ? R[operation](['a', 'a', 'b'], seeded(1))
        : R[operation](['a', 'a', 'b'], 3, seeded(1));
    assert.deepEqual(result.sort(), ['a', 'a', 'b']);
  });

  test(`${operation}: preserves item identity`, () => {
    const item = {};
    const result = operation === 'randShuffle' ? R[operation]([item], noRandom) : R[operation]([item], 1, noRandom);
    assert.equal(result[0], item);
  });

  test(`${operation}: materializes holes as undefined entries`, () => {
    const a = new Array(3);
    a[1] = 'x';
    const result = operation === 'randShuffle' ? R[operation](a, seeded(1)) : R[operation](a, 3, seeded(1));
    assert.equal(result.filter((x) => x === undefined).length, 2);
    assert.equal(Object.keys(result).length, 3);
    assert.equal(0 in a, false);
    assert.equal(2 in a, false);
  });
}
for (const count of [undefined, null, '1', true, 1n, {}, Symbol('n')]) {
  test(`sample: rejects non-number count ${String(count)}`, () =>
    assert.throws(() => R.randSample([1], count), TypeError));
}
for (const count of [-1, 0.1, NaN, Infinity, -Infinity, 4, Number.MAX_SAFE_INTEGER]) {
  test(`sample: rejects count ${count}`, () => assert.throws(() => R.randSample([1, 2, 3], count), RangeError));
}
test('sample: zero avoids iteration', () => {
  const input = {
    [Symbol.iterator]() {
      throw new Error('must not iterate');
    }
  };
  assert.deepEqual(R.randSample(input, 0, noRandom), []);
});

test('sample: every ordered pair is reachable for three entries', () => {
  const outcomes = new Set();
  for (let seed = 0; seed < 200; seed++) outcomes.add(JSON.stringify(R.randSample([0, 1, 2], 2, seeded(seed))));
  assert.equal(outcomes.size, 6);
});

test('shuffle: all permutations of three entries are reachable', () => {
  const outcomes = new Set();
  for (let seed = 0; seed < 200; seed++) outcomes.add(JSON.stringify(R.randShuffle([0, 1, 2], seeded(seed))));
  assert.equal(outcomes.size, 6);
});

test('shuffle: two-item endpoint draws keep or swap', () => {
  assert.deepEqual(
    R.randShuffle(['a', 'b'], () => 0),
    ['b', 'a']
  );

  assert.deepEqual(
    R.randShuffle(['a', 'b'], () => 0.75),
    ['a', 'b']
  );
});

test('shuffleInPlace: same array, correct permutation', () => {
  const a = [1, 2, 3];
  const out = R.randShuffleInPlace(a, () => 0);
  assert.equal(out, a);
  assert.deepEqual(a, [2, 3, 1]);
});

test('shuffleInPlace: empty/singleton avoid drawing', () => {
  const a = [];
  assert.equal(R.randShuffleInPlace(a, noRandom), a);
  assert.deepEqual(R.randShuffleInPlace([1], noRandom), [1]);
});
for (const input of [null, undefined, 'ab', new Set([1]), new Uint8Array([1, 2]), {}, Object.freeze([1, 2])]) {
  test(`shuffleInPlace: rejects non-mutable-array ${String(input)}`, () =>
    assert.throws(() => R.randShuffleInPlace(input, () => 0), TypeError));
}
test('shuffleInPlace: source failure propagates; no rollback contract', () => {
  const error = new Error('source');
  assert.throws(
    () =>
      R.randShuffleInPlace([1, 2], () => {
        throw error;
      }),
    (x) => x === error
  );
});

test('picker: item and weight snapshots are independent from caller arrays', () => {
  const a = { id: 1 },
    b = { id: 2 };
  const items = [a, b],
    weights = [0, 1];
  const pick = R.createPicker(items, weights, () => 0);
  items[1] = { id: 3 };
  items.length = 0;
  weights[0] = 1;
  weights[1] = 0;
  assert.equal(pick(), b);
  b.id = 9;
  assert.equal(pick().id, 9);
});

test('picker: source errors are lazy, constructor does not draw', () => {
  let calls = 0;
  const source = () => {
    calls++;
    throw new Error('draw');
  };
  const pick = R.createPicker([1, 2], undefined, source);
  assert.equal(calls, 0);
  assert.throws(pick, /draw/);
  assert.equal(calls, 1);
});

test('picker: one-shot iterator and getters read only at creation', () => {
  let reads = 0;
  const a = [
    {
      get value() {
        reads++;
        return 1;
      }
    }
  ];
  const input = (function* () {
    yield a[0].value;
    yield 2;
  })();
  const pick = R.createPicker(input, [1, 0], () => 0);
  assert.equal(reads, 1);
  assert.equal(pick(), 1);
  assert.equal(pick(), 1);
  assert.equal(reads, 1);
});

test('picker: named weights snapshot aligns with values', () => {
  const items = { a: 'A', b: 'B' },
    weights = { b: 2 };
  const pick = R.createPicker(items, weights, () => 0);
  delete items.b;
  weights.a = 100;
  weights.b = 0;
  assert.equal(pick(), 'B');
});

test('picker: empty and all-excluded weights return undefined without drawing', () => {
  assert.equal(R.createPicker([], [], noRandom)(), undefined);
  assert.equal(R.createPicker([1, 2], [0, -1], noRandom)(), undefined);
});

test('picker: positive infinities dominate finite weights', () => {
  assert.equal(R.createPicker(['a', 'b'], [3, Infinity], () => 0)(), 'b');
});
for (const weights of [[1], [1, 2, 3]]) {
  test(`picker: mismatched weights ${weights.length} rejected at creation`, () =>
    assert.throws(() => R.createPicker([1, 2], weights), RangeError));
}
test('picker: extra named weights rejected', () => assert.throws(() => R.createPicker({ a: 1 }, { b: 1 }), RangeError));

test('picker: weighted boundaries exclude zero buckets', () => {
  const pick = R.createPicker(['zero', 'a', 'b', 'zero2'], [0, 1, 1, 0], sequence([0, 0.5, nearOne]));
  assert.equal(pick(), 'a');
  assert.equal(pick(), 'b');
  assert.equal(pick(), 'b');
});

test('picker: unweighted singleton skips draw', () => assert.equal(R.createPicker(['a'], undefined, noRandom)(), 'a'));

test('picker: large weights do not expand function arguments', () => {
  const items = Array.from({ length: 200000 }, (_, i) => i);
  const weights = new Array(items.length).fill(0);
  weights[199999] = 1;
  assert.equal(R.createPicker(items, weights, () => 0)(), 199999);
});

test('factory: retains every method without global mutable configuration', () => {
  const a = R.createRandom(() => 0),
    b = R.createRandom(() => 0.75);
  assert.equal(a.randBool(), false);
  assert.equal(b.randBool(), true);
  assert.equal(a.randInt(8), 0);
  assert.equal(b.randInt(0, 7), 6);
  assert.equal(a.randFloat(8), 0);
  assert.equal(b.randFloat(0, 8), 6);
  assert.equal(a.randDate(8).getTime(), 0);
  assert.equal(a.randStr(3, 'ab'), 'aaa');
  assert.equal(a.randChance(0.2), true);
  assert.equal(a.randIndex([1, 2]), 0);
  assert.equal(a.randPick([1, 2]), 1);
  assert.equal(a.createPicker([1, 2])(), 1);
  assert.deepEqual(a.randShuffle([1, 2]), [2, 1]);
  assert.deepEqual(a.randSample([1, 2], 1), [1]);
  const input = [1, 2];
  assert.equal(a.randShuffleInPlace(input), input);
  assert.deepEqual(input, [2, 1]);
});
for (const source of [null, false, 1, 'source', {}]) {
  test(`factory: rejects source ${String(source)} at construction`, () =>
    assert.throws(() => R.createRandom(source), TypeError));
}
test('factory: calls remain safe when methods are detached', () => {
  const { randInt, randSample } = R.createRandom(() => 0);
  assert.equal(randInt(3), 0);
  assert.deepEqual(randSample([1, 2], 1), [1]);
});

test('factory: source exceptions propagate from bound methods', () => {
  const error = new Error('boom');
  const random = R.createRandom(() => {
    throw error;
  });
  assert.throws(
    () => random.randBool(),
    (value) => value === error
  );
});

test('factory: source is captured on construction', () => {
  const before = Math.random;
  try {
    Math.random = () => 0;
    const random = R.createRandom();
    Math.random = () => 0.75;
    assert.equal(random.randBool(), false);
  } finally {
    Math.random = before;
  }
});

test('factory: numeric zero/one/two-argument defaults match direct calls', () => {
  const random = R.createRandom(() => 0);
  assert.equal(random.randInt(), 0);
  assert.equal(random.randInt(undefined), 0);
  assert.equal(random.randInt(-7), -7);
  assert.equal(random.randInt(3, 3), 3);
  assert.equal(random.randFloat(), 0);
  assert.equal(random.randFloat(-7), -7);
  assert.equal(random.randFloat(0.29, 0.29, 2), 0.29);
  assert.equal(random.randDate(-7).getTime(), -7);
});

const drawingCalls = [
  ['chance', (random) => R.randChance(0.5, random)],
  ['shuffle', (random) => R.randShuffle([1, 2], random)],
  ['sample', (random) => R.randSample([1, 2], 1, random)],
  ['in-place shuffle', (random) => R.randShuffleInPlace([1, 2], random)],
  ['picker unweighted', (random) => R.createPicker([1, 2], undefined, random)()],
  ['picker weighted', (random) => R.createPicker([1, 2], [1, 1], random)()]
];
for (const [name, call] of drawingCalls) {
  for (const value of [NaN, Infinity, -0.01, 1])
    test(`${name}: invalid draw ${value}`, () => assert.throws(() => call(() => value), RangeError));
  for (const value of [undefined, null, '0.5', false, {}])
    test(`${name}: nonnumeric draw ${String(value)}`, () => assert.throws(() => call(() => value), TypeError));
  test(`${name}: propagates source errors`, () => {
    const error = new Error('boom');
    assert.throws(
      () =>
        call(() => {
          throw error;
        }),
      (x) => x === error
    );
  });

  test(`${name}: deterministic repeatability`, () => {
    const a = seeded(19),
      b = seeded(19);
    for (let i = 0; i < 30; i++) assert.deepEqual(call(a), call(b));
  });
}
test('sample/shuffle: generated membership, size, uniqueness and immutability', () => {
  const random = seeded(5);
  for (let n = 1; n <= 40; n++)
    for (let k = 0; k <= n; k++) {
      const items = Array.from({ length: n }, (_, i) => i);
      const out = R.randSample(items, k, random);
      assert.equal(out.length, k);
      assert.equal(new Set(out).size, k);
      for (const value of out) assert(items.includes(value));
      const shuffled = R.randShuffle(items, random);
      assert.equal(shuffled.length, n);
      assert.equal(new Set(shuffled).size, n);
      assert.deepEqual(
        items,
        Array.from({ length: n }, (_, i) => i)
      );
    }
});

// Additional contract gaps identified by mutation testing, not private helpers.
for (const count of [-1, 0.1, NaN, Infinity])
  test(`sample: invalid count ${count} fails before touching the collection`, () => {
    const collection = {
      get length() {
        throw new Error('collection was inspected');
      }
    };
    assert.throws(() => R.randSample(collection, count), RangeError);
  });
for (const weight of [-1, '1', {}, false])
  test(`weights: singleton invalid weight ${String(weight)} cannot be selected`, () => {
    assert.equal(R.randPick(['a'], [weight], noRandom), undefined);
    assert.equal(R.createPicker(['a'], [weight], noRandom)(), undefined);
  });
test('weights: undefined is an ordinary extra key, not an out-of-bounds sentinel', () => {
  assert.throws(() => R.randPick({ a: 'A' }, { undefined: 1 }), RangeError);
  assert.throws(() => R.createPicker({ a: 'A' }, { undefined: 1 }), RangeError);
});
for (const character of ['\uD800\uDC00', '\uDBFF\uDFFF'])
  test(`unicode: complete extreme scalar U+${character.codePointAt(0).toString(16)}`, () => {
    assert.equal(R.randStr(2, character), character + character);
    assert.equal(R.randPick(character), character);
    assert.deepEqual(R.randShuffle(character), [character]);
  });
