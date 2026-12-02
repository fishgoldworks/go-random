'use strict';

const { test } = require('node:test');
const vm = require('node:vm');
const { library: rand, assert, sequence, noRandom } = require('./helpers/helpers.js');

// Public forwarding/state contracts only. Existing alias tests own export shape,
// direct reference identity and constant properties; algorithm suites own mapping.
test('bound floats: nonzero decimal precision is forwarded on a non-singleton interval', () => {
  const bound = rand.createRandom(() => 0.625);
  const { float, randFloat } = bound;
  assert.equal(float(0, 0.3, 1), 0.2);
  assert.equal(randFloat(0.3, 0, 1), 0.2);
  assert.equal(float(0, 0.3, null), 0.1875);
  assert.equal(randFloat(0, 0.3, undefined), 0.1875);
});

test('bound floats: precision conversion and errors are not bypassed on a singleton', () => {
  const bound = rand.createRandom(noRandom);
  for (const name of ['float', 'randFloat']) {
    let conversions = 0;
    const precision = {
      valueOf() {
        conversions++;
        return 2;
      }
    };
    assert.equal(bound[name](0.29, 0.29, precision), 0.29);
    assert.equal(conversions, 1);
    for (const invalid of [-1, 0.5, 101, Infinity]) {
      assert.throws(() => bound[name](0, 0, invalid), RangeError);
    }
    assert.throws(() => bound[name](0, 0, NaN), TypeError);
    assert.throws(() => bound[name](0.11, 0.12, 1), RangeError);
    const failure = new Error('precision conversion failed');
    assert.throws(
      () =>
        bound[name](0, 1, {
          valueOf() {
            throw failure;
          }
        }),
      (error) => error === failure
    );
  }
});

for (const [alias, canonical] of [
  ['index', 'randIndex'],
  ['pick', 'randPick'],
  ['createPicker', 'createPicker']
]) {
  test(`bound ${alias}: positional and named weights select actual item positions`, () => {
    const bound = rand.createRandom(() => 0);
    const first = { label: 'first' };
    const last = { label: 'last' };
    for (const name of new Set([alias, canonical])) {
      for (const [items, weights] of [
        [
          [first, last],
          [0, 1]
        ],
        [{ first, last }, { last: 1 }]
      ]) {
        const selection = bound[name](items, weights);
        const value = alias === 'createPicker' ? selection() : selection;
        assert.equal(value, alias === 'index' ? 1 : last);
      }
      assert.throws(() => bound[name]([first, last], [1]), RangeError);
      assert.throws(() => bound[name]({ first }, { missing: 1 }), RangeError);
      const zero = rand.createRandom(noRandom)[name]([first, last], [0, 0]);
      assert.equal(alias === 'createPicker' ? zero() : zero, alias === 'index' ? -1 : undefined);
    }
  });
}

test('bound numeric overloads: omitted, single, explicit-undefined and null bounds stay distinct', () => {
  const bound = rand.createRandom(() => 0);
  for (const name of ['int', 'randInt', 'float', 'randFloat', 'date', 'randDate']) {
    const method = bound[name];
    function value(args) {
      const result = method(...args);
      return name === 'date' || name === 'randDate' ? result.getTime() : result;
    }
    assert.equal(value([]), 0);
    assert.equal(value([undefined]), 0);
    assert.equal(value([7]), 0);
    assert.equal(value([7, undefined]), 7);
    assert.equal(value([undefined, 7]), 0);
    assert.equal(value([7, null]), 0);
    assert.equal(value([null]), 0);
    assert.equal(value([-7]), -7);
  }
});

// Paired sources and direct calls check forwarding, not an independently designed
// sampler. Boundary and probability expectations live in their own area suites.
const operations = [
  ['int', 'randInt', () => [3, 10]],
  ['float', 'randFloat', () => [0, 0.7, 1]],
  ['bool', 'randBool', () => []],
  ['string', 'randStr', () => [4, ['a', 'bc']]],
  ['date', 'randDate', () => [100, 107]],
  [
    'index',
    'randIndex',
    () => [
      ['first', 'last'],
      [0, 1]
    ]
  ],
  [
    'pick',
    'randPick',
    () => [
      ['first', 'last'],
      [0, 1]
    ]
  ],
  ['chance', 'randChance', () => [0.4]],
  ['shuffle', 'randShuffle', () => [['a', 'b', 'c', 'd']]],
  ['shuffleInPlace', 'randShuffleInPlace', () => [['a', 'b', 'c', 'd']]],
  ['sample', 'randSample', () => [['a', 'b', 'c', 'd'], 3]],
  [
    'createPicker',
    'createPicker',
    () => [
      ['first', 'last'],
      [0, 1]
    ]
  ]
];

for (const [alias, canonical, makeArgs] of operations) {
  test(`bound ${alias}: detached calls preserve direct results, source errors and recovery`, () => {
    const failure = new Error('caller source failed');
    let state = 'valid';
    let draws = 0;
    const bound = rand.createRandom(function () {
      assert.equal(this, undefined);
      assert.equal(arguments.length, 0);
      draws++;
      if (state === 'throw') throw failure;
      if (state === 'invalid') {
        return NaN;
      }
      return 0.375;
    });
    const detached = bound[alias];
    const makeCall = () => {
      const args = makeArgs();
      if (alias === 'createPicker') {
        const pick = detached(...args);
        return () => pick();
      }
      return () => detached(...args);
    };
    const expectedResult = rand[canonical](...makeArgs(), () => 0.375);
    const expected = alias === 'createPicker' ? expectedResult() : expectedResult;
    const run = makeCall();
    assert.deepEqual(run(), expected);
    assert(draws > 0);
    state = 'throw';
    assert.throws(run, (error) => error === failure);
    state = 'invalid';
    assert.throws(run, RangeError);
    state = 'valid';
    // In-place failures are deliberately not required to roll back. A new
    // input checks that the same bound method/source can be used again.
    assert.deepEqual(makeCall()(), expected);
  });
}

test('source capture: all bound calls and child pickers avoid later global lookup', (t) => {
  const descriptor = Object.getOwnPropertyDescriptor(Math, 'random');
  t.after(() => Object.defineProperty(Math, 'random', descriptor));
  let reads = 0;
  let draws = 0;
  Object.defineProperty(Math, 'random', {
    configurable: true,
    get() {
      assert.equal(++reads, 1, 'Default callback must be captured once');
      return () => {
        draws++;
        return 0.375;
      };
    }
  });
  const bound = rand.createRandom();
  assert.equal(reads, 1);
  assert.equal(draws, 0);
  Object.defineProperty(Math, 'random', {
    configurable: true,
    get() {
      throw new Error('Unexpected later global lookup');
    }
  });
  for (const [alias, , makeArgs] of operations) {
    const value = bound[alias](...makeArgs());
    if (alias === 'createPicker') value();
  }
  assert(draws > 0);
});

test('source capture: an explicit callback avoids even a throwing global getter', (t) => {
  const descriptor = Object.getOwnPropertyDescriptor(Math, 'random');
  t.after(() => Object.defineProperty(Math, 'random', descriptor));
  Object.defineProperty(Math, 'random', {
    configurable: true,
    get() {
      throw new Error('Unexpected global lookup');
    }
  });
  const bound = rand.createRandom(() => 0.375);
  for (const [alias, canonical, makeArgs] of operations) {
    const value = bound[alias](...makeArgs());
    const direct = rand[canonical](...makeArgs(), () => 0.375);
    assert.deepEqual(alias === 'createPicker' ? value() : value, alias === 'createPicker' ? direct() : direct);
  }
  for (const invalid of [null, false, 1, {}]) assert.throws(() => rand.createRandom(invalid), TypeError);
});

test('source state: separate factories given the same callback intentionally share its state', () => {
  const source = sequence([0.25, 0.75, 0.125, 0.875, 0.5]);
  const first = rand.createRandom(source);
  const second = rand.createRandom(source);
  const pick = first.createPicker(['first', 'second'], [1, 1]);
  assert.equal(first.bool(), false);
  assert.equal(second.randBool(), true);
  assert.equal(pick(), 'first');
  assert.equal(first.randFloat(0, 1), 0.875);
  assert.equal(second.float(0, 1), 0.5);
});

test('source state: reentrant construction does not replace an outer captured callback', () => {
  let nested;
  let draws = 0;
  const outer = rand.createRandom(() => {
    draws++;
    nested = rand.createRandom(() => 0.75);
    assert.equal(nested.bool(), true);
    return 0.25;
  });
  const picker = outer.createPicker(['first', 'second'], [1, 1]);
  assert.equal(draws, 0);
  assert.equal(outer.bool(), false);
  assert.equal(picker(), 'first');
  assert.equal(outer.randBool(), false);
  assert.equal(nested.bool(), true);
  assert.equal(draws, 3);
});

test('bound picker: detached factory and picker retain weights, snapshot identity and captured source', () => {
  const item = { name: 'selected' };
  const other = { name: 'other' };
  const bound = rand.createRandom(() => 0);
  const { createPicker } = bound;
  const items = [other, item];
  const weights = [0, 1];
  const pick = createPicker(items, weights);
  items.splice(0, 2);
  weights.reverse();
  assert.equal(pick.call(null), item);
  item.name = 'updated';
  assert.equal(pick().name, 'updated');
});

for (const [label, makeSource] of [
  ['null-prototype callable', () => Object.setPrototypeOf(() => 0.25, null)],
  ['foreign callback', () => vm.runInNewContext('() => 0.25')],
  [
    'callable proxy',
    () =>
      new Proxy(() => 0.25, {
        get() {
          throw new Error('Unexpected callback property read');
        }
      })
  ]
]) {
  test(`source binding: ${label} is called without metadata inspection`, () => {
    const source = makeSource();
    const bound = rand.createRandom(source);
    assert.equal(bound.float(0, 1), 0.25);
    assert.equal(bound.createPicker(['first', 'second'], [1, 1])(), 'first');
    assert.equal(rand.float(0, 1, null, source), 0.25);
  });
}

test('bound methods: deterministic operations preserve source state for a later draw', () => {
  let draws = 0;
  const bound = rand.createRandom(() => {
    draws++;
    return 0.25;
  });
  assert.equal(bound.int(2, 2), 2);
  assert.equal(bound.float(2, 2, 0), 2);
  assert.equal(bound.date(2, 2).getTime(), 2);
  assert.equal(bound.string(0), '');
  assert.equal(bound.index([]), -1);
  assert.equal(bound.pick([]), undefined);
  assert.deepEqual(bound.shuffle([]), []);
  const empty = [];
  assert.equal(bound.shuffleInPlace(empty), empty);
  assert.deepEqual(bound.sample(null, 0), []);
  assert.equal(bound.chance(0), false);
  assert.equal(bound.chance(1), true);
  assert.equal(bound.createPicker(['only'])(), 'only');
  assert.equal(bound.createPicker([], [])(), undefined);
  assert.equal(draws, 0);
  assert.equal(bound.float(0, 1), 0.25);
  assert.equal(draws, 1);
});
